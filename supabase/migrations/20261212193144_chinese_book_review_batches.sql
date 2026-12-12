-- Keep existing decisions and allow exact dictation exclusions alongside revision holds.
alter table public.chinese_unit_reviews
  drop constraint chinese_unit_reviews_decision_check,
  add constraint chinese_unit_reviews_decision_check check (
    decision in ('approved', 'revise')
    or (decision = 'archived' and item_key ~ '^text:[^:]+:.+$')
  );

create or replace function public.chinese_review_holds()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_object_agg(book, keys), '{}'::jsonb)
  from (
    select book, jsonb_agg(
      case when decision = 'archived' then 'dictation:' || substr(item_key, 6)
           else item_key end order by item_key
    ) as keys
    from public.chinese_unit_reviews where decision in ('revise', 'archived')
    group by book
  ) grouped
$$;
revoke all on function public.chinese_review_holds() from public, anon;
grant execute on function public.chinese_review_holds() to authenticated, service_role;

-- The API authenticates the administrator and recomputes every requested content hash.
-- A single fresh version identifies this submission. Each row retains its own version guard.
create function public.save_chinese_unit_reviews(
  p_book text, p_reviewer uuid, p_decision text, p_note text, p_items jsonb
) returns jsonb language plpgsql security invoker set search_path = ''
as $$
declare
  batch_version uuid := gen_random_uuid();
  reviewed timestamptz := now();
  requested integer := jsonb_array_length(p_items);
  written integer;
begin
  if requested is null or requested not between 1 and 20000
     or (p_decision = 'revise' and (requested <> 1 or coalesce(btrim(p_note), '') = '')) then
    raise exception 'Invalid review batch' using errcode = '22023';
  end if;

  with entries as (
    select * from jsonb_to_recordset(p_items)
      as r(unit smallint, item_key text, content_hash text, version uuid)
  ), updated as (
    update public.chinese_unit_reviews as old
    set content_hash = e.content_hash, decision = p_decision,
        note = case when p_decision = 'archived' and p_note = '' then old.note else p_note end,
        reviewer = p_reviewer, reviewed_at = reviewed, version = batch_version
    from entries as e
    where old.book = p_book and old.unit = e.unit and old.item_key = e.item_key
      and old.version = e.version
      and (requested = 1 or p_decision <> 'approved' or old.decision = 'approved')
    returning 1
  ), inserted as (
    insert into public.chinese_unit_reviews
      (book, unit, item_key, content_hash, decision, note, reviewer, reviewed_at, version)
    select p_book, unit, item_key, content_hash, p_decision, p_note, p_reviewer, reviewed, batch_version
    from entries where version is null order by unit, item_key
    on conflict (book, unit, item_key) do nothing
    returning 1
  )
  select (select count(*) from updated) + (select count(*) from inserted) into written;

  if written <> requested then
    raise exception 'Review changed' using errcode = 'PT409';
  end if;
  return jsonb_build_object('version', batch_version, 'reviewed_at', reviewed);
end;
$$;
revoke all on function public.save_chinese_unit_reviews(text,uuid,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.save_chinese_unit_reviews(text,uuid,text,text,jsonb) to service_role;
