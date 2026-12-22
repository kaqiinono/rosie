-- Self-review is independent of assessed handwriting, rewards and homework.
create table public.chinese_final_review (
  user_id uuid not null references auth.users(id) on delete cascade,
  book text not null check (book = 'g2a'),
  results jsonb not null default '{}' check (jsonb_typeof(results) = 'object' and octet_length(results::text) <= 524288),
  queue jsonb not null default '[]' check (jsonb_typeof(queue) = 'array' and jsonb_array_length(queue) <= 50 and octet_length(queue::text) <= 16384),
  revision integer not null default 0 check (revision >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, book)
);
alter table public.chinese_final_review enable row level security;
revoke all on public.chinese_final_review from public, anon, authenticated;
grant select, insert, update on public.chinese_final_review to authenticated;
create policy own_review on public.chinese_final_review for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Only send the result of the current card. A stale tab must reload before saving.
create function public.save_chinese_final_review(p_revision integer, p_result jsonb, p_queue jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  next_revision integer;
begin
  if owner_id is null or jsonb_typeof(p_result) is distinct from 'object'
      or exists (select from jsonb_each_text(p_result) r
        where r.value is null or r.value not in ('correct','self','weak')) then
    raise exception 'invalid review result';
  end if;
  if p_revision = 0 then
    insert into public.chinese_final_review (user_id, book) values (owner_id, 'g2a')
      on conflict (user_id, book) do nothing;
  end if;
  update public.chinese_final_review
  set results = results || p_result, queue = p_queue, revision = revision + 1, updated_at = now()
  where user_id = owner_id and book = 'g2a' and revision = p_revision
  returning revision into next_revision;
  return next_revision;
end;
$$;
revoke all on function public.save_chinese_final_review(integer,jsonb,jsonb) from public, anon;
grant execute on function public.save_chinese_final_review(integer,jsonb,jsonb) to authenticated;
