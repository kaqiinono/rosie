-- Keep published references and skill evidence on the original position.
-- Only the editable plans follow a spelling correction.
create function vocabulary_private.rebind_plan_word(p_old public.word_entries, p_new public.word_entries)
returns void language plpgsql set search_path = '' as $$
declare
  old_key text := p_old.unit || '::' || p_old.lesson || '::' || p_old.word;
  new_key text := p_new.unit || '::' || p_new.lesson || '::' || p_new.word;
  old_token text := to_jsonb(old_key)::text;
  old_scoped text := 'entry:' || p_old.id || '::' || old_key;
  ambiguous boolean;
  plan record;
  source_key text;
  target_key text;
  payload jsonb;
begin
  if old_key = new_key then return; end if;
  select exists (select 1 from public.word_entries where archived_at is null
    and unit = p_old.unit and lesson = p_old.lesson and word = p_old.word) into ambiguous;

  -- A plan can distinguish identical words in different stages by position ID.
  for plan in select id, plan_data, progress_data from public.weekly_plans
    where strpos(plan_data::text, old_token) > 0
       or strpos(plan_data::text, to_jsonb(old_scoped)::text) > 0
    for update
  loop
    if plan.plan_data->'dailyWordEntryIds'->>old_scoped = p_old.id::text then
      source_key := old_scoped;
      target_key := 'entry:' || p_new.id || '::' || new_key;
    elsif coalesce(plan.plan_data->'dailyWordEntryIds'->>old_key = p_old.id::text, not ambiguous) then
      source_key := old_key;
      target_key := new_key;
    else
      continue;
    end if;
    if not exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(plan.plan_data) = 'array'
        then plan.plan_data else plan.plan_data->'days' end) d
      where (d->'newWordKeys') ? source_key
    ) then continue; end if;
    if strpos(plan.plan_data::text, to_jsonb(target_key)::text) > 0 then
      raise exception 'Vocabulary plan already contains the target word' using errcode = 'PT409';
    end if;

    -- Replace entire JSON string tokens, including object keys in wordKinds.
    -- Do not rewrite wordEntryId or targetId in historical answer evidence.
    payload := replace(plan.plan_data::text, to_jsonb(source_key)::text, to_jsonb(target_key)::text)::jsonb;
    if payload->'dailyWordEntryIds'->>target_key = p_old.id::text then
      payload := jsonb_set(payload, array['dailyWordEntryIds', target_key], to_jsonb(p_new.id));
    end if;
    update public.weekly_plans set plan_data = payload,
      progress_data = replace(plan.progress_data::text, to_jsonb(source_key)::text, to_jsonb(target_key)::text)::jsonb,
      updated_at = now() at time zone 'UTC'
    where id = plan.id;
  end loop;

  if not ambiguous then
    -- Never merge two sets of results or overwrite a plan's existing target.
    update public.adaptive_plan_word_progress p set archived_at = now()
    where p.word_key = old_key and p.archived_at is null and exists (
      select 1 from public.adaptive_plan_word_progress other
      where other.plan_id = p.plan_id and other.word_key = new_key
    );
    update public.adaptive_plan_word_progress set word_key = new_key
    where word_key = old_key and archived_at is null;
  end if;
end;
$$;
revoke all on function vocabulary_private.rebind_plan_word(public.word_entries, public.word_entries)
  from public, anon, authenticated, service_role;

-- Route single-row admin edits separately from imports. Keep the identity
-- trigger intact so a raw update cannot relabel existing evidence or senses.
create function vocabulary_private.edit_position(p_row jsonb)
returns uuid[] language plpgsql security definer set search_path = '' as $$
declare
  previous public.word_entries;
  edited public.word_entries;
  saved_ids uuid[];
  target_identity text;
begin
  perform vocabulary_private.require_catalog_admin();
  perform pg_advisory_xact_lock(hashtextextended('rosie.vocabulary.catalog', 0));
  select * into previous from public.word_entries
    where id = (p_row->>'id')::uuid and archived_at is null for update;
  if not found or previous.catalog_revision is distinct from (p_row->>'expected_revision')::bigint then
    raise exception 'Vocabulary position changed. Refresh and retry.' using errcode = '40001';
  end if;

  select normalized_key into strict target_identity from vocabulary_private.identity(p_row->>'word');
  if not exists (select 1 from public.vocabulary_headwords
      where id = previous.headword_id and normalized_key = target_identity) then
    edited := jsonb_populate_record(previous, p_row);
    if exists (select 1 from public.word_entries w join public.vocabulary_headwords h on h.id = w.headword_id
      where w.archived_at is null and coalesce(w.stage, '') = coalesce(edited.stage, '')
        and w.unit = edited.unit and w.lesson = edited.lesson and h.normalized_key = target_identity
      for update of w) then
      raise exception 'Vocabulary position already exists' using errcode = '23505';
    end if;
    perform vocabulary_private.write_positions('archive', jsonb_build_array(jsonb_build_object('id', previous.id)));
    -- Saving by course key also permits restoring a previously corrected spelling.
    p_row := to_jsonb(edited) - 'id';
  end if;
  saved_ids := vocabulary_private.write_positions('save', jsonb_build_array(p_row));
  select * into strict edited from public.word_entries where id = saved_ids[1];
  perform vocabulary_private.rebind_plan_word(previous, edited);
  return saved_ids;
end;
$$;
revoke all on function vocabulary_private.edit_position(jsonb) from public, anon, authenticated, service_role;
grant execute on function vocabulary_private.edit_position(jsonb) to authenticated, service_role;

create or replace function public.write_vocabulary_positions(p_action text, p_rows jsonb)
returns uuid[] language plpgsql set search_path = '' as $$
begin
  if p_action = 'save' and jsonb_array_length(p_rows) = 1
    and (p_rows->0) ?& array['id', 'word', 'expected_revision'] then
    return vocabulary_private.edit_position(p_rows->0);
  end if;
  return vocabulary_private.write_positions(p_action, p_rows);
end;
$$;

-- Correct the two Beijing G2 dictation lessons without changing archived material.
do $$
declare
  previous public.word_entries;
  corrected public.word_entries;
begin
  perform pg_advisory_xact_lock(hashtextextended('rosie.vocabulary.catalog', 0));
  for previous in select * from public.word_entries where stage = 'PS-G2-BJ-DICT'
    and unit in ('Unit 3 (PS G2)', 'Unit 4 (PS G2)') and lesson = 'Lesson 1'
    and word = 'rope jumping' and archived_at is null for update
  loop
    if previous.catalog_revision <> 3 then
      raise exception 'The G2 dictation entry changed. Review before correcting it.';
    end if;
    update public.word_entries set archived_at = now() where id = previous.id;
    insert into public.word_entries (
      creator, stage, unit, lesson, word, explanation, chinese_def, ipa, example, syllables,
      keywords, vocab_type, part_of_speech, word_forms
    ) values (
      previous.creator, previous.stage, previous.unit, previous.lesson, 'jump rope',
      'to jump over a rope as you swing it under your feet', '跳绳', '/dʒʌmp ˈrəʊp/',
      'I jump rope every morning.', '["jump", "rope"]', '[["jump over a rope", "kw-red"]]',
      previous.vocab_type, array['phrase'], previous.word_forms ||
      '{"thirdPerson":["jumps rope"],"presentParticiple":["jumping rope"],"past":["jumped rope"],"pastParticiple":["jumped rope"]}'::jsonb
    ) returning * into corrected;
    perform vocabulary_private.rebind_plan_word(previous, corrected);
  end loop;
end;
$$;
