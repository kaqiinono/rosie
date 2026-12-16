-- The pending session also contains a serialized assignment inside its JSON.
create or replace function vocabulary_private.rebind_plan_word(p_old public.word_entries, p_new public.word_entries)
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
  progress jsonb;
  signature text;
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
    progress := replace(plan.progress_data::text, to_jsonb(source_key)::text, to_jsonb(target_key)::text)::jsonb;
    signature := progress #>> '{__rosie_session,dailyAssignment}';
    if signature is not null then
      signature := replace(signature, to_jsonb(source_key)::text, to_jsonb(target_key)::text);
      signature := replace(signature, to_jsonb(p_old.id)::text, to_jsonb(p_new.id)::text);
      progress := jsonb_set(progress, '{__rosie_session,dailyAssignment}', to_jsonb(signature));
    end if;
    update public.weekly_plans set plan_data = payload, progress_data = progress,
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

-- Repair only the saved assignment matching the two corrected course keys.
do $$
declare
  old_key text;
  new_key text;
begin
  foreach old_key in array array['Unit 3 (PS G2)::Lesson 1::rope jumping', 'Unit 4 (PS G2)::Lesson 1::rope jumping']
  loop
    new_key := replace(old_key, 'rope jumping', 'jump rope');
    update public.weekly_plans set progress_data = jsonb_set(progress_data, '{__rosie_session,dailyAssignment}',
      to_jsonb(replace(progress_data #>> '{__rosie_session,dailyAssignment}', to_jsonb(old_key)::text, to_jsonb(new_key)::text))),
      updated_at = now() at time zone 'UTC'
    where plan_data->'wordKinds' ? new_key
      and strpos(progress_data #>> '{__rosie_session,dailyAssignment}', to_jsonb(old_key)::text) > 0;
  end loop;
end;
$$;
