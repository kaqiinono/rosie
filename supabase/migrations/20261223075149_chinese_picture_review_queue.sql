-- Keep picture-writing practice independent of the regular 50-question round.
-- Stable result keys, ownership and optimistic concurrency stay on the existing row.
alter table public.chinese_final_review
  add column picture_queue jsonb not null default '[]'
  check (jsonb_typeof(picture_queue) = 'array'
    and jsonb_array_length(picture_queue) <= 50
    and octet_length(picture_queue::text) <= 16384);

-- Preserve the order on both sides if a legacy round contains illustrated prompts.
with entries as (
  select user_id, book, id, ord,
    (id #>> '{}') ~ '^(ex-)?(picture-story$|four-pictures-)' as picture
  from public.chinese_final_review
  cross join lateral jsonb_array_elements(queue) with ordinality e(id, ord)
), split as (
  select user_id, book,
    jsonb_agg(id order by ord) filter (where picture) as pictures,
    jsonb_agg(id order by ord) filter (where picture is not true) as others
  from entries group by user_id, book
)
update public.chinese_final_review r
set picture_queue = split.pictures, queue = coalesce(split.others, '[]'::jsonb),
    revision = r.revision + 1
from split
where r.user_id = split.user_id and r.book = split.book and split.pictures is not null;

create function public.save_chinese_picture_review(p_revision integer, p_result jsonb, p_queue jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  next_revision integer;
begin
  if owner_id is null or jsonb_typeof(p_result) is distinct from 'object'
      or jsonb_typeof(p_queue) is distinct from 'array'
      or exists (select from jsonb_each_text(p_result) r
        where r.key !~ '^(picture-story$|four-pictures-)' or r.value is null or r.value not in ('self','weak','correct'))
      or exists (select from jsonb_array_elements_text(p_queue) e(id)
        where e.id is null or e.id !~ '^(ex-)?(picture-story$|four-pictures-)') then
    raise exception 'invalid picture review';
  end if;
  if p_revision = 0 then
    insert into public.chinese_final_review (user_id, book) values (owner_id, 'g2a')
      on conflict (user_id, book) do nothing;
  end if;
  update public.chinese_final_review
  set results = results || p_result, picture_queue = p_queue, revision = revision + 1, updated_at = now()
  where user_id = owner_id and book = 'g2a' and revision = p_revision
  returning revision into next_revision;
  return next_revision;
end;
$$;
revoke all on function public.save_chinese_picture_review(integer,jsonb,jsonb) from public, anon;
grant execute on function public.save_chinese_picture_review(integer,jsonb,jsonb) to authenticated;
