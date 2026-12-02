begin;

-- Files belong to the paper. A projection replaces only the slot descriptor
-- with the exact descriptor from the revision that is about to use the file.
create table exams_private.exam_shared_media_files (
  content_set_id text not null references public.exam_content_sets(id),
  slot_id text not null,
  audience text not null,
  purpose text not null,
  account_id text not null,
  account_generation uuid not null,
  directory_id uuid not null references public.baidu_sync_directories(id),
  file jsonb not null,
  actor_id uuid not null references auth.users(id),
  primary key (content_set_id, slot_id, audience, purpose)
);
create index exam_shared_media_file_lookup on exams_private.exam_shared_media_files(account_id, (file->>'file_id'));
alter table exams_private.exam_shared_media_files enable row level security;
revoke all on exams_private.exam_shared_media_files from public, anon, authenticated, service_role;
grant select, insert, update, delete on exams_private.exam_shared_media_files to service_role;

alter table public.exam_media_binding_revisions add column shared_fingerprint text;
create unique index exam_shared_media_projection on public.exam_media_binding_revisions(content_revision_id, shared_fingerprint)
  where shared_fingerprint is not null;

-- Seed from the most recently saved snapshot of each compatible slot. Leave
-- authored pointers and attempt snapshots intact for the rollout.
insert into exams_private.exam_shared_media_files
  (content_set_id, slot_id, audience, purpose, account_id, account_generation, directory_id, file, actor_id)
select distinct on (r.content_set_id, f->>'slot_id', f#>>'{slot,audience}', f#>>'{slot,purpose}')
  r.content_set_id, f->>'slot_id', f#>>'{slot,audience}', f#>>'{slot,purpose}', b.account_id, b.account_generation,
  coalesce((f->>'directory_id')::uuid, b.directory_id), f, b.created_by
from public.exam_content_revisions r
join public.exam_media_binding_revisions b on b.id::text = r.content->>'mediaBindingRevisionId' and b.content_revision_id = r.id
cross join lateral jsonb_array_elements(b.files) f
where f->>'slot_id' is not null and f#>>'{slot,audience}' is not null and f#>>'{slot,purpose}' is not null
  and not exists (select 1 from public.exam_image_crop_jobs j
    where j.destination->>'accountId' = b.account_id and j.uploaded_file->>'id' = f->>'file_id'
      and j.cleanup_state in ('deleting', 'deleted'))
order by r.content_set_id, f->>'slot_id', f#>>'{slot,audience}', f#>>'{slot,purpose}',
  b.created_at desc, r.revision desc, b.id;

create function public.resolve_exam_shared_media(p_id text, p_expected_version uuid)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_revision public.exam_content_revisions%rowtype;
  v_solutions jsonb;
  v_files jsonb;
  v_account text;
  v_generation uuid;
  v_directory uuid;
  v_root text;
  v_actor uuid;
  v_fingerprint text;
  v_binding uuid;
begin
  select * into v_revision from public.exam_content_revisions where id = p_id;
  if not found then raise exception 'exam_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended('exam-publication:' || v_revision.content_set_id, 0));
  select * into v_revision from public.exam_content_revisions where id = p_id;
  if not found then raise exception 'exam_not_found'; end if;
  if v_revision.version is distinct from p_expected_version then raise exception 'exam_conflict'; end if;
  select content into strict v_solutions from exams_private.exam_solutions where content_revision_id = p_id;
  select account_id, account_generation into v_account, v_generation
    from public.baidu_oauth_credentials where id = 'primary';
  with authored as (
    select slot from jsonb_array_elements((v_revision.content->'mediaSlots') || (v_solutions->'mediaSlots')) slot
  ), relevant as (
    select f.*, a.slot, d.path as root_path
    from exams_private.exam_shared_media_files f
    join authored a on a.slot->>'id' = f.slot_id and a.slot->>'audience' = f.audience and a.slot->>'purpose' = f.purpose
    join public.baidu_sync_directories d on d.id = f.directory_id and d.account_id = f.account_id
    where f.content_set_id = v_revision.content_set_id and f.account_id = v_account and f.account_generation = v_generation
      and starts_with(f.file->>'path', case when d.path = '/' then '/' else d.path || '/' end)
  ), scoped as (
    select r.* from relevant r
    where not exists (
      select 1 from exams_private.exam_shared_media_files sibling
      where sibling.content_set_id = r.content_set_id and sibling.account_id = r.account_id
        and sibling.account_generation = r.account_generation and sibling.file->>'file_id' = r.file->>'file_id'
        and (sibling.audience <> r.audience or not exists (
          select 1 from relevant other where other.slot_id = sibling.slot_id
            and other.audience = sibling.audience and other.purpose = sibling.purpose
        ))
    )
  )
  select jsonb_agg(file || jsonb_build_object('slot', slot, 'directory_id', directory_id) order by slot_id),
    (array_agg(directory_id order by slot_id))[1], (array_agg(root_path order by slot_id))[1],
    (array_agg(actor_id order by slot_id))[1]
  into v_files, v_directory, v_root, v_actor from scoped;
  if v_files is null then return null; end if;

  v_fingerprint := md5(jsonb_build_array(v_account, v_generation, v_files)::text);
  select id into v_binding from public.exam_media_binding_revisions
    where content_revision_id = p_id and shared_fingerprint = v_fingerprint;
  if found then return v_binding; end if;

  insert into public.exam_media_binding_revisions
    (content_revision_id, account_id, account_generation, directory_id, main_path, files, created_by,
      version_after, request_id, request_hash, shared_fingerprint)
  values (p_id, v_account, v_generation, v_directory, v_root, v_files, v_actor,
    v_revision.version, gen_random_uuid(), v_fingerprint, v_fingerprint)
  returning id into v_binding;
  insert into exams_private.exam_media_binding_directories(binding_id, directory_id)
    select distinct v_binding, (f->>'directory_id')::uuid from jsonb_array_elements(v_files) f;
  return v_binding;
end $$;

create function public.read_exam_shared_media_receipt(p_request_id uuid, p_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_receipt exams_private.exam_live_save_receipts%rowtype;
begin
  select * into v_receipt from exams_private.exam_live_save_receipts where request_id = p_request_id;
  if not found then return null; end if;
  if v_receipt.request_hash <> p_hash then raise exception 'exam_conflict'; end if;
  return v_receipt.receipt;
end $$;

create function public.save_exam_shared_media(
  p_id text, p_expected_version uuid, p_expected_binding uuid, p_request_id uuid, p_actor uuid, p_hash text,
  p_account text, p_generation uuid, p_files jsonb, p_removed jsonb, p_lease uuid default null
)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_revision public.exam_content_revisions%rowtype;
  v_slots jsonb;
  v_slot jsonb;
  v_file jsonb;
  v_removed text;
  v_root text;
  v_cleanup_state text;
  v_job public.exam_image_crop_jobs%rowtype;
  v_receipt jsonb;
  v_next_binding uuid;
begin
  if p_actor is null or p_request_id is null or p_hash is null or p_hash !~ '^[0-9a-f]{64}$'
    or jsonb_typeof(p_files) is distinct from 'array' or jsonb_typeof(p_removed) is distinct from 'array'
    or jsonb_array_length(p_files) + jsonb_array_length(p_removed) = 0
  then raise exception 'exam_invalid_request'; end if;

  select * into v_revision from public.exam_content_revisions where id = p_id;
  if not found then raise exception 'exam_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended('exam-publication:' || v_revision.content_set_id, 0));
  v_receipt := public.read_exam_shared_media_receipt(p_request_id, p_hash);
  if v_receipt is not null then return v_receipt; end if;
  select * into v_revision from public.exam_content_revisions where id = p_id for update;
  if not found then raise exception 'exam_not_found'; end if;
  if v_revision.status not in ('draft', 'published') then raise exception 'exam_not_editable'; end if;
  if v_revision.version is distinct from p_expected_version or
    public.resolve_exam_shared_media(p_id, p_expected_version) is distinct from p_expected_binding
  then raise exception 'exam_conflict'; end if;
  perform 1 from public.baidu_oauth_credentials where id = 'primary' and account_id = p_account
    and account_generation = p_generation for share;
  if not found then raise exception 'baidu_account_changed'; end if;

  if p_lease is not null then
    select * into v_job from public.exam_image_crop_jobs where request_id = p_request_id for update;
    if not found or v_job.actor_id <> p_actor or v_job.content_revision_id <> p_id or v_job.receipt is not null
      or v_job.lease_id is distinct from p_lease or v_job.lease_until <= clock_timestamp()
      or v_job.command->>'expectedVersion' is distinct from p_expected_version::text
      or v_job.command->>'expectedBindingRevisionId' is distinct from p_expected_binding::text
      or v_job.destination->>'accountId' is distinct from p_account
      or v_job.destination->>'generation' is distinct from p_generation::text
      or jsonb_array_length(p_files) <> 1 or jsonb_array_length(p_removed) <> 0
      or p_files #>> '{0,slot_id}' is distinct from v_job.slot_id
      or p_files #>> '{0,file_id}' is distinct from v_job.uploaded_file->>'id'
      or p_files #>> '{0,path}' is distinct from v_job.uploaded_file->>'path'
      or not starts_with(p_files #>> '{0,path}', (v_job.destination->>'mainPath') || '/')
    then raise exception 'exam_conflict'; end if;
    perform 1 from public.exam_image_task_states where content_revision_id = p_id and slot_id = v_job.slot_id and retired for share;
    if found then raise exception 'exam_image_task_removed'; end if;
  end if;

  select (v_revision.content->'mediaSlots') || (content->'mediaSlots') into strict v_slots
    from exams_private.exam_solutions where content_revision_id = p_id;
  for v_removed in select value from jsonb_array_elements_text(p_removed) loop
    select slot into v_slot from jsonb_array_elements(v_slots) slot where slot->>'id' = v_removed;
    if not found then raise exception 'exam_invalid_media_binding'; end if;
    delete from exams_private.exam_shared_media_files where content_set_id = v_revision.content_set_id
      and slot_id = v_removed and audience = v_slot->>'audience' and purpose = v_slot->>'purpose';
  end loop;
  for v_file in select value from jsonb_array_elements(p_files) loop
    select slot into v_slot from jsonb_array_elements(v_slots) slot where slot->>'id' = v_file->>'slot_id';
    if not found or v_file->'slot' is distinct from v_slot or v_file->'reviewed' is distinct from 'true'::jsonb
      or coalesce(v_file->>'file_id', '') !~ '^[1-9][0-9]{0,19}$'
      or coalesce((v_file->>'size')::bigint, 0) <= 0
      or (v_file->>'md5' is null and v_file->>'modified_at' is null)
      or (v_slot->>'purpose' = 'exam_listening' and coalesce((v_file->>'duration_ms')::bigint, 0) not between 1 and 86400000)
    then raise exception 'exam_invalid_media_binding'; end if;
    select path into v_root from public.baidu_sync_directories
      where id = (v_file->>'directory_id')::uuid and account_id = p_account for share;
    if not found or not coalesce(starts_with(v_file->>'path', case when v_root = '/' then '/' else v_root || '/' end), false)
    then raise exception 'exam_invalid_media_binding'; end if;
    if exists (
      select 1 from exams_private.exam_shared_media_files f where f.content_set_id = v_revision.content_set_id
        and f.account_id = p_account and f.account_generation = p_generation and f.file->>'file_id' = v_file->>'file_id'
        and f.audience <> v_slot->>'audience'
    ) then raise exception 'exam_media_scope_conflict'; end if;
    -- Claim a reference before a former or newly uploaded crop can enter cleanup.
    for v_cleanup_state in select j.cleanup_state from public.exam_image_crop_jobs j
      where j.destination->>'accountId' = p_account and j.uploaded_file->>'id' = v_file->>'file_id'
      order by j.request_id for share
    loop
      if v_cleanup_state in ('deleting', 'deleted') then raise exception 'exam_image_file_deleted'; end if;
    end loop;
    insert into exams_private.exam_shared_media_files
      (content_set_id, slot_id, audience, purpose, account_id, account_generation, directory_id, file, actor_id)
    values (v_revision.content_set_id, v_slot->>'id', v_slot->>'audience', v_slot->>'purpose', p_account, p_generation,
      (v_file->>'directory_id')::uuid, v_file, p_actor)
    on conflict (content_set_id, slot_id, audience, purpose) do update
      set account_id = excluded.account_id, account_generation = excluded.account_generation,
        directory_id = excluded.directory_id, file = excluded.file, actor_id = excluded.actor_id;
  end loop;

  v_next_binding := public.resolve_exam_shared_media(p_id, p_expected_version);
  v_receipt := jsonb_build_object('revisionId', p_id, 'version', v_revision.version, 'bindingRevisionId', v_next_binding);
  insert into exams_private.exam_live_save_receipts values (p_request_id, p_hash, v_receipt);
  if p_lease is not null then
    update public.exam_image_crop_jobs set receipt = v_receipt, lease_id = null, lease_until = null,
      updated_at = clock_timestamp() where request_id = p_request_id;
  end if;
  return v_receipt;
exception when unique_violation then raise exception 'exam_conflict';
end $$;

revoke all on function public.resolve_exam_shared_media(text, uuid),
  public.read_exam_shared_media_receipt(uuid, text),
  public.save_exam_shared_media(text, uuid, uuid, uuid, uuid, text, text, uuid, jsonb, jsonb, uuid)
from public, anon, authenticated;
grant execute on function public.resolve_exam_shared_media(text, uuid),
  public.read_exam_shared_media_receipt(uuid, text),
  public.save_exam_shared_media(text, uuid, uuid, uuid, uuid, text, text, uuid, jsonb, jsonb, uuid)
to service_role;


create or replace function public.claim_exam_crop_cleanup(p_request uuid) returns text
language plpgsql security invoker set search_path = '' as $$
declare v_job public.exam_image_crop_jobs%rowtype;
begin
  select * into v_job from public.exam_image_crop_jobs where request_id=p_request for update;
  if not found then raise exception 'exam_not_found'; end if;
  if v_job.cleanup_state='deleted' then return 'deleted'; end if;
  if v_job.lease_until > pg_catalog.clock_timestamp() or v_job.uploaded_file is null then return 'pending'; end if;
  if exists (
    select 1 from exams_private.exam_shared_media_files f
    where f.account_id = v_job.destination->>'accountId' and f.file->>'file_id' = v_job.uploaded_file->>'id'
  ) or exists (
    select 1 from public.exam_media_binding_revisions b
    where b.account_id=v_job.destination->>'accountId'
      and exists (select 1 from pg_catalog.jsonb_array_elements(b.files) f where f->>'file_id'=v_job.uploaded_file->>'id')
      and (exists (select 1 from public.exam_content_revisions r where r.content->>'mediaBindingRevisionId'=b.id::text)
        or exists (select 1 from public.exam_attempts a where a.media_binding_revision_id=b.id))
  ) then
    update public.exam_image_crop_jobs set cleanup_state='retained' where request_id=p_request;
    return 'retained';
  end if;
  update public.exam_image_crop_jobs set cleanup_state='deleting' where request_id=p_request;
  return 'deleting';
end $$;

create or replace function public.create_exam_attempt(p_user uuid,p_request_id uuid,p_content_revision_id text,p_state jsonb,p_command_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_revision public.exam_content_revisions%rowtype; v_request exams_private.exam_attempt_requests%rowtype;
  v_id uuid := pg_catalog.gen_random_uuid(); v_binding uuid; v_state jsonb; v_group jsonb;
  v_groups jsonb; v_sections jsonb := '{}'::jsonb; v_section text; v_current text;
  v_now timestamptz; v_hash text; v_prior jsonb; v_receipt jsonb; v_ids text[];
  v_content_set_id text; v_expected_binding text; v_shared boolean := p_state ? 'expectedMediaBindingRevisionId';
begin
  if p_user is null or p_request_id is null or p_command_hash is null or p_command_hash !~ '^[0-9a-f]{64}$'
    or p_content_revision_id is null then raise exception 'exam_invalid_request'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('exam-attempt-owner:' || p_user::text,0));
  v_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.jsonb_build_object(
    'user',p_user,'actor',p_user,'revision',p_content_revision_id,'operation','create','expectedVersion',null,'commandHash',p_command_hash)::text,'UTF8')),'hex');
  select * into v_request from exams_private.exam_attempt_requests where request_id = p_request_id;
  if found then
    if v_request.user_id <> p_user or v_request.request_hash <> v_hash then raise exception 'exam_conflict'; end if;
    return v_request.receipt;
  end if;
  if v_shared then
    v_expected_binding := p_state->>'expectedMediaBindingRevisionId';
    p_state := p_state - 'expectedMediaBindingRevisionId';
    select content_set_id into v_content_set_id from public.exam_content_revisions where id = p_content_revision_id;
    if not found then raise exception 'exam_content_unavailable'; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('exam-publication:' || v_content_set_id, 0));
  end if;
  select * into v_revision from public.exam_content_revisions where id = p_content_revision_id for share;
  if not found or v_revision.status <> 'published' then raise exception 'exam_content_unavailable'; end if;
  if not exams_private.exam_attempt_state_valid(p_state,v_revision.content) then raise exception 'exam_invalid_attempt'; end if;
  if p_state ->> 'mode' = 'practice' then
    if v_revision.set_snapshot ->> 'purpose' <> 'training' or pg_catalog.jsonb_array_length(p_state -> 'groupIds') <> 1 then raise exception 'exam_invalid_mode'; end if;
    v_groups := p_state -> 'groupIds';
    select g into v_group from pg_catalog.jsonb_array_elements(v_revision.content -> 'groups') g where g ->> 'id' = v_groups ->> 0;
    v_current := v_group ->> 'sectionId';
  else
    if v_revision.set_snapshot ->> 'kind' = 'training_unit' then raise exception 'exam_invalid_mode'; end if;
    select coalesce(pg_catalog.jsonb_agg(g -> 'id' order by ord),'[]'::jsonb) into v_groups
      from pg_catalog.jsonb_array_elements(v_revision.content -> 'groups') with ordinality a(g,ord) where g ->> 'role' = 'exam';
    if v_groups <> p_state -> 'groupIds' or pg_catalog.jsonb_array_length(v_groups) = 0 then raise exception 'exam_invalid_attempt'; end if;
  end if;
  select array_agg(value) into v_ids from pg_catalog.jsonb_array_elements_text(v_groups);
  if v_shared then
    v_binding := public.resolve_exam_shared_media(v_revision.id, v_revision.version);
    if v_binding::text is distinct from v_expected_binding then raise exception 'exam_conflict'; end if;
  elsif v_revision.content ->> 'mediaBindingRevisionId' is not null then
    select id into v_binding from public.exam_media_binding_revisions
      where id::text = v_revision.content ->> 'mediaBindingRevisionId' and content_revision_id = v_revision.id;
    if not found then raise exception 'exam_content_unavailable'; end if;
  end if;
  v_now := pg_catalog.clock_timestamp();
  for v_section in select distinct g ->> 'sectionId' from pg_catalog.jsonb_array_elements(v_revision.content -> 'groups') g where g ->> 'id' = any(v_ids) loop
    v_sections := v_sections || pg_catalog.jsonb_build_object(v_section,pg_catalog.jsonb_build_object(
      'status',case when v_section = v_current then 'active' else 'not_started' end,
      'startedAt',case when v_section = v_current then v_now else null end,'deadlineAt',null,'submittedAt',null,
      'interruptedAt',null,'technicalInterruption',false,'timedOut',false));
  end loop;
  v_state := pg_catalog.jsonb_build_object('schemaVersion',1,'mode',p_state ->> 'mode','groupIds',v_groups,
    'currentSectionId',v_current,'currentGroupId',case when v_current is not null then v_groups ->> 0 else null end,
    'sections',v_sections,'answers','{}'::jsonb,'results','{}'::jsonb,'helpQuestionIds','[]'::jsonb,
    'priorExposureFamilies','[]'::jsonb,'groupActiveMs','{}'::jsonb,'lastActivityAt',case when v_current is not null then v_now else null end,
    'playbackPositionMs',0,'scriptGrant',null);
  insert into public.exam_attempts(id,user_id,content_revision_id,media_binding_revision_id,state,created_at,updated_at)
    values (v_id,p_user,p_content_revision_id,v_binding,v_state,v_now,v_now);
  if v_current is not null then
    v_prior := exams_private.record_exam_exposure(p_user,v_id,v_revision.content,v_ids);
    update public.exam_attempts set state = pg_catalog.jsonb_set(state,'{priorExposureFamilies}',v_prior) where id = v_id;
  end if;
  v_receipt := public.read_exam_attempt(p_user,v_id);
  insert into exams_private.exam_attempt_requests(request_id,user_id,actor_id,attempt_id,operation,command_hash,request_hash,receipt)
    values (p_request_id,p_user,p_user,v_id,'create',p_command_hash,v_hash,v_receipt);
  return v_receipt;
exception when unique_violation then raise exception 'exam_conflict';
end $$;

create or replace function public.create_exam_transfer_attempt(p_user uuid,p_request_id uuid,p_content_revision_id text,p_state jsonb,p_command_hash text,p_batch_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_batch public.exam_word_review_batches%rowtype;
  v_revision public.exam_content_revisions%rowtype;
  v_request exams_private.exam_attempt_requests%rowtype;
  v_group jsonb;
  v_receipt jsonb;
  v_id uuid;
begin
  if p_user is null or p_batch_id is null or p_request_id is null or p_command_hash is null
    or p_command_hash !~ '^[0-9a-f]{64}$' then raise exception 'exam_invalid_request'; end if;
  -- Same lock as attempt creation/exposure: no new exposure can race this unseen check.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('exam-attempt-owner:' || p_user::text,0));
  select * into v_request from exams_private.exam_attempt_requests where request_id=p_request_id;
  if found then
    if v_request.user_id <> p_user or v_request.command_hash <> p_command_hash
      or not exists (select 1 from public.exam_word_review_transfers t where t.user_id=p_user and t.batch_id=p_batch_id and t.attempt_id=v_request.attempt_id)
      then raise exception 'exam_conflict'; end if;
    return v_request.receipt;
  end if;
  select * into v_batch from public.exam_word_review_batches where id=p_batch_id and user_id=p_user and status='completed' for share;
  if not found then raise exception 'exam_not_found'; end if;
  if p_state ? 'expectedMediaBindingRevisionId' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('exam-publication:' || content_set_id, 0))
      from public.exam_content_revisions where id = p_content_revision_id;
  end if;
  select * into v_revision from public.exam_content_revisions where id=p_content_revision_id for share;
  if not found or v_revision.status <> 'published' or v_revision.set_snapshot ->> 'purpose' <> 'training' then raise exception 'exam_content_unavailable'; end if;
  if p_state ->> 'mode' is distinct from 'practice' or pg_catalog.jsonb_typeof(p_state -> 'groupIds') is distinct from 'array' then raise exception 'exam_invalid_request'; end if;
  if pg_catalog.jsonb_array_length(p_state -> 'groupIds') <> 1 then raise exception 'exam_invalid_request'; end if;
  select g into v_group from pg_catalog.jsonb_array_elements(v_revision.content -> 'groups') g where g ->> 'id'=p_state #>> '{groupIds,0}';
  if not found or pg_catalog.jsonb_array_length(v_group -> 'materialIds')=0 then raise exception 'exam_content_unavailable'; end if;
  if (select count(*) from public.exam_content_reviews review where review.content_revision_id=v_revision.id
    and review.content_version=v_revision.version and review.scope in ('exam','explanations') and review.decision='approved') <> 2 then raise exception 'exam_content_unavailable'; end if;
  perform 1 from public.word_entries word where word.id in (select item.word_entry_id from public.exam_word_review_items item where item.batch_id=p_batch_id and item.user_id=p_user) for share;
  if not exists (
    select 1 from pg_catalog.jsonb_array_elements(v_revision.content -> 'vocabularyLinks') link
      join public.word_entries word on word.id::text=pg_catalog.lower(link ->> 'wordEntryId')
      join public.exam_word_review_items item on item.batch_id=p_batch_id and item.user_id=p_user and item.word_entry_id::text=pg_catalog.lower(link ->> 'wordEntryId')
    where link ->> 'role'='key' and link #>> '{review,status}' is distinct from 'blocked'
      and word.stage=link #>> '{sourceSnapshot,stage}' and word.unit=link #>> '{sourceSnapshot,unit}'
      and word.lesson=link #>> '{sourceSnapshot,lesson}' and word.word=link #>> '{sourceSnapshot,word}'
      and link #>> '{sourceSnapshot,stage}'=item.word_snapshot ->> 'stage'
      and link #>> '{sourceSnapshot,unit}'=item.word_snapshot ->> 'unit'
      and link #>> '{sourceSnapshot,lesson}'=item.word_snapshot ->> 'lesson'
      and link #>> '{sourceSnapshot,word}'=item.word_snapshot ->> 'word'
      and exists (select 1 from pg_catalog.jsonb_array_elements(v_group -> 'questions') q where (link -> 'questionIds') ? (q ->> 'id'))
  ) then raise exception 'exam_content_unavailable'; end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(v_revision.content -> 'materials') m
    join public.exam_material_exposures e on e.user_id=p_user and e.family_id=m ->> 'familyId'
    where (v_group -> 'materialIds') ? (m ->> 'id')) then raise exception 'exam_content_unavailable'; end if;
  v_receipt := public.create_exam_attempt(p_user,p_request_id,p_content_revision_id,p_state,p_command_hash);
  v_id := (v_receipt #>> '{attempt,id}')::uuid;
  insert into public.exam_word_review_transfers(batch_id,user_id,attempt_id) values(p_batch_id,p_user,v_id) on conflict(batch_id,attempt_id) do nothing;
  return v_receipt;
end $$;

create or replace function public.authorize_exam_media(
  p_user uuid,p_attempt_id uuid,p_slot_id text,p_audience text,p_session_id text default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_attempt public.exam_attempts%rowtype; v_content jsonb; v_solutions jsonb; v_files jsonb;
  v_slots jsonb; v_slot jsonb; v_file jsonb; v_sibling jsonb; v_actual jsonb; v_now timestamptz;
begin
  if p_user is null or p_attempt_id is null or p_slot_id is null
    or p_audience is null or p_audience not in ('student','review','parent') then raise exception 'exam_forbidden'; end if;
  -- Lock against a simultaneous Part change or submission for this grant decision.
  select * into v_attempt from public.exam_attempts where id = p_attempt_id and user_id = p_user for share;
  if not found then raise exception 'exam_not_found'; end if;
  select r.content,s.content into v_content,v_solutions from public.exam_content_revisions r
    join exams_private.exam_solutions s on s.content_revision_id = r.id where r.id = v_attempt.content_revision_id;
  select files into v_files from public.exam_media_binding_revisions where id = v_attempt.media_binding_revision_id
    and content_revision_id = v_attempt.content_revision_id;
  if not found then raise exception 'exam_playback_unavailable'; end if;
  v_slots := (v_content -> 'mediaSlots') || (v_solutions -> 'mediaSlots');
  select slot into v_slot from pg_catalog.jsonb_array_elements(v_slots) slot where slot ->> 'id' = p_slot_id;
  if not found or v_slot ->> 'audience' is distinct from p_audience then raise exception 'exam_forbidden'; end if;
  select f into v_file from pg_catalog.jsonb_array_elements(v_files) f where f ->> 'slot_id' = p_slot_id;
  if not found or v_file -> 'reviewed' is distinct from 'true'::jsonb or v_file -> 'slot' is distinct from v_slot
    or v_file ->> 'file_id' is null then raise exception 'exam_playback_unavailable'; end if;
  v_now := pg_catalog.clock_timestamp();
  -- A byte-range request can retrieve any part of a file. Segment metadata is
  -- never an access boundary: every sibling binding must be safe in its entirety.
  for v_sibling in select f from pg_catalog.jsonb_array_elements(v_files) f
    where f ->> 'file_id' = v_file ->> 'file_id' loop
    select slot into v_actual from pg_catalog.jsonb_array_elements(v_slots) slot where slot ->> 'id' = v_sibling ->> 'slot_id';
    if not found or v_actual ->> 'audience' is distinct from p_audience
      or v_sibling -> 'slot' is distinct from v_actual or v_sibling -> 'reviewed' is distinct from 'true'::jsonb
      or not exams_private.exam_media_slot_in_scope(v_content,v_solutions,v_attempt.state,v_actual,p_session_id,v_now)
      then raise exception 'exam_forbidden'; end if;
  end loop;
  return pg_catalog.jsonb_build_object('contentRevisionId',v_attempt.content_revision_id,
    'mediaBindingRevisionId',v_attempt.media_binding_revision_id,'slotId',p_slot_id,'audience',p_audience,'wholeFileAllowed',true);
end $$;

create function public.publish_exam_shared_revision(
  p_id text, p_expected_version uuid, p_expected_binding uuid, p_request_id uuid, p_actor uuid, p_ready boolean
)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_revision public.exam_content_revisions%rowtype;
  v_event public.exam_publication_events%rowtype;
  v_binding uuid;
  v_solutions jsonb;
  v_published text;
  v_receipt jsonb;
  v_hash text := md5(jsonb_build_array('publish-shared', p_id, p_expected_version, p_actor)::text);
begin
  if p_actor is null or p_expected_version is null or p_request_id is null then raise exception 'exam_invalid_request'; end if;
  select * into v_revision from public.exam_content_revisions where id = p_id;
  if not found then raise exception 'exam_not_found'; end if;
  perform pg_advisory_xact_lock(hashtextextended('exam-publication:' || v_revision.content_set_id, 0));
  select * into v_event from public.exam_publication_events where request_id = p_request_id;
  if found then
    if v_event.request_hash <> v_hash then raise exception 'exam_conflict'; end if;
    return v_event.receipt;
  end if;
  select * into v_revision from public.exam_content_revisions where id = p_id for update;
  if not found then raise exception 'exam_not_found'; end if;
  if v_revision.version is distinct from p_expected_version then raise exception 'exam_conflict'; end if;
  if v_revision.status <> 'draft' then raise exception 'exam_not_editable'; end if;

  v_binding := public.resolve_exam_shared_media(p_id, p_expected_version);
  if v_binding is distinct from p_expected_binding then raise exception 'exam_conflict'; end if;
  select content into v_solutions from exams_private.exam_solutions where content_revision_id = p_id;
  if not found or p_ready is distinct from true or not exams_private.exam_media_publication_ready(
    jsonb_set(v_revision.content, '{mediaBindingRevisionId}', coalesce(to_jsonb(v_binding), 'null'::jsonb)), v_solutions
  ) then raise exception 'exam_publication_blocked'; end if;

  select id into v_published from public.exam_content_revisions
    where content_set_id = v_revision.content_set_id and status = 'published';
  perform exams_private.switch_exam_publication(v_published, p_id, p_actor);
  select * into v_revision from public.exam_content_revisions where id = p_id;
  v_receipt := jsonb_build_object('id', p_id, 'version', v_revision.version,
    'status', v_revision.status, 'updatedAt', v_revision.updated_at);
  insert into public.exam_publication_events(request_id, content_revision_id, content_version, actor_id, action, request_hash, receipt)
    values (p_request_id, p_id, p_expected_version, p_actor, 'publish', v_hash, v_receipt);
  return v_receipt;
exception when unique_violation then raise exception 'exam_conflict';
end $$;

revoke all on function public.publish_exam_shared_revision(text, uuid, uuid, uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.publish_exam_shared_revision(text, uuid, uuid, uuid, uuid, boolean) to service_role;

create or replace function public.review_exam_image_task(
  p_revision text, p_slot text, p_actor uuid, p_status text, p_file jsonb, p_expected_review uuid
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_revision public.exam_content_revisions%rowtype;
  v_review public.exam_image_task_reviews%rowtype;
  v_file jsonb;
  v_binding_id uuid;
begin
  if p_status is null or p_status not in ('pending','approved','flagged')
    or pg_catalog.jsonb_typeof(p_file) is distinct from 'object' or p_actor is null
  then raise exception 'exam_invalid_request'; end if;
  if p_file ? 'directory_id' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('exam-publication:' || content_set_id, 0))
      from public.exam_content_revisions where id = p_revision;
  end if;
  select * into v_revision from public.exam_content_revisions where id=p_revision for update;
  if not found then raise exception 'exam_not_found'; end if;
  if v_revision.status not in ('draft', 'published') then raise exception 'exam_not_editable'; end if;
  if exists(select 1 from public.exam_image_task_states
    where content_revision_id=p_revision and slot_id=p_slot and retired)
  then raise exception 'exam_image_task_removed'; end if;
  if p_file ? 'directory_id' then
    v_binding_id := public.resolve_exam_shared_media(p_revision, v_revision.version);
  else
    v_binding_id := (v_revision.content->>'mediaBindingRevisionId')::uuid;
  end if;
  select f into v_file from public.exam_media_binding_revisions b,
    lateral pg_catalog.jsonb_array_elements(b.files) f
    where b.id=v_binding_id
      and b.content_revision_id=p_revision and f->>'slot_id'=p_slot
      and f#>>'{slot,purpose}'='question_image'
      and exists(select 1 from pg_catalog.jsonb_array_elements(v_revision.content->'mediaSlots') s
        where s=f->'slot');
  if v_file is null or v_file is distinct from p_file then raise exception 'exam_image_review_changed'; end if;
  select * into v_review from public.exam_image_task_reviews
    where content_revision_id=p_revision and slot_id=p_slot for update;
  -- Repeating a lost response is harmless and does not create another approval.
  if found and v_review.file_snapshot=p_file and v_review.status=p_status and v_review.actor_id=p_actor then
    return pg_catalog.jsonb_build_object('status',v_review.status,'version',v_review.version);
  end if;
  if v_review.version is distinct from p_expected_review then raise exception 'exam_image_review_changed'; end if;
  insert into public.exam_image_task_reviews(content_revision_id,slot_id,status,file_snapshot,actor_id)
    values(p_revision,p_slot,p_status,p_file,p_actor)
    on conflict(content_revision_id,slot_id) do update set status=excluded.status,
      file_snapshot=excluded.file_snapshot,actor_id=excluded.actor_id,
      version=pg_catalog.gen_random_uuid(),updated_at=pg_catalog.clock_timestamp()
    returning * into v_review;
  return pg_catalog.jsonb_build_object('status',v_review.status,'version',v_review.version);
end $$;

notify pgrst, 'reload schema';

commit;
