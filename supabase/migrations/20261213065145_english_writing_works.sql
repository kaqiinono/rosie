-- One private manuscript per attempt. Keep the assigned prompt, outlines and revision
-- checkpoints together, so a later catalog change cannot rewrite a child's work.
create table public.english_writing_works (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  revision integer not null default 1 check (revision > 0),
  finished boolean not null default false,
  content jsonb not null,
  task_key text generated always as (content #>> '{task,id}') stored not null,
  mode text generated always as (content #>> '{task,mode}') stored not null,
  genre text generated always as (content #>> '{task,genre}') stored,
  title text generated always as (coalesce(nullif(btrim(content ->> 'title'), ''), content #>> '{task,title}')) stored not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  constraint english_writing_kind check (
    mode in ('lesson','transfer','baseline','daily','free','diary','picture','houhai')
    and genre in ('description','narrative','explanation','persuasion','response','creative','research')
  ),
  constraint english_writing_content check (
    (octet_length(content::text) <= 524288
    and char_length(title) between 1 and 200
    and char_length(task_key) between 1 and 200
    and content ->> 'stage' in ('plan','draft','revise','edit','publish')
    and jsonb_typeof(content -> 'body') = 'string'
    and jsonb_typeof(content -> 'support') = 'array'
    and jsonb_typeof(content -> 'traits') = 'array'
    and jsonb_typeof(content -> 'notes') = 'array'
    and jsonb_typeof(content -> 'checked') = 'array'
    and jsonb_typeof(content #> '{task,plan}') = 'array'
    and jsonb_typeof(content #> '{task,revise}') = 'array'
    and jsonb_typeof(content #> '{task,words}') = 'array'
    and (not finished or (content ->> 'stage' = 'publish' and content ->> 'body' ~ '[^[:space:]]'))
    ) is true
  )
);

create index english_writing_shelf on public.english_writing_works (user_id, updated_at desc, id);
alter table public.english_writing_works enable row level security;
revoke all on public.english_writing_works from public, anon, authenticated;
grant select on public.english_writing_works to authenticated;
create policy english_writing_owner_read on public.english_writing_works
  for select to authenticated using (user_id = (select auth.uid()));

-- Passing the expected owner also fences queued writes across an account switch.
-- Return -1 for a stale draft. Retrying an acknowledged write with a lost response
-- is safe, including when that write finished the manuscript.
create function public.save_english_writing_work(
  p_owner uuid, p_id uuid, p_revision integer, p_content jsonb, p_finished boolean
) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  current_work public.english_writing_works%rowtype;
begin
  if auth.uid() is null or auth.uid() is distinct from p_owner then
    raise exception 'writing_owner_mismatch' using errcode = '42501';
  end if;
  if p_revision = 0 then
    insert into public.english_writing_works (user_id, id, content, finished)
      values (p_owner, p_id, p_content, p_finished)
      on conflict (user_id, id) do nothing;
    if found then return 1; end if;
  end if;

  select * into current_work from public.english_writing_works
    where user_id = p_owner and id = p_id for update;
  if not found then return -1; end if;
  if current_work.content = p_content and current_work.finished = p_finished then
    return current_work.revision;
  end if;
  if current_work.finished or current_work.revision is distinct from p_revision
     or current_work.content -> 'task' is distinct from p_content -> 'task' then
    return -1;
  end if;
  update public.english_writing_works
    set content = p_content, revision = revision + 1, finished = p_finished, updated_at = clock_timestamp()
    where user_id = p_owner and id = p_id;
  return current_work.revision + 1;
end;
$$;
revoke all on function public.save_english_writing_work(uuid,uuid,integer,jsonb,boolean)
  from public, anon, authenticated;
grant execute on function public.save_english_writing_work(uuid,uuid,integer,jsonb,boolean)
  to authenticated;
