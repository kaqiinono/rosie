create table public.chinese_special_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  book text not null check (book in ('g1b', 'g2a', 'g2b')),
  question jsonb not null check (jsonb_typeof(question) = 'object' and question ? 'key'),
  question_key text generated always as (question ->> 'key') stored not null,
  in_round boolean not null default true,
  cells jsonb check (jsonb_typeof(cells) = 'array'),
  pending boolean generated always as (coalesce(cells @> '[{"outcome":"pending"}]'::jsonb, false)) stored,
  revision integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

create unique index chinese_special_current_key on public.chinese_special_attempts (user_id, book, question_key)
  where in_round;
create index chinese_special_history_idx on public.chinese_special_attempts (user_id, book, created_at desc);
create index chinese_special_reviews on public.chinese_special_attempts (user_id, book, created_at) where pending;
alter table public.chinese_special_attempts enable row level security;
revoke all on table public.chinese_special_attempts from public, anon, authenticated;
grant select, insert, update on table public.chinese_special_attempts to service_role;

-- Loading the shelf needs only per-cell outcomes, never pages of raw pen traces.
create view public.chinese_special_history with (security_invoker = true) as
  select a.user_id, a.id, a.book, a.question, a.created_at, (
    select jsonb_agg(jsonb_build_object('outcome', c ->> 'outcome', 'strokes', '[]'::jsonb,
      'recognized', null) order by position)
    from jsonb_array_elements(a.cells) with ordinality as item(c, position)
  ) as cells
  from public.chinese_special_attempts a;
revoke all on table public.chinese_special_history from public, anon, authenticated;
grant select on table public.chinese_special_history to service_role;

-- Reserve a specific blank before showing it, including when two devices start together.
create function public.start_chinese_special_practice(
  p_user uuid, p_id uuid, p_book text, p_candidates jsonb, p_restart boolean
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_attempt public.chinese_special_attempts%rowtype;
  v_question jsonb;
  v_previous text;
begin
  perform pg_advisory_xact_lock(hashtextextended('chinese-special:' || p_user::text, 0));
  select * into v_attempt from public.chinese_special_attempts where user_id = p_user and id = p_id;
  if found then return to_jsonb(v_attempt); end if;

  select q into v_question from jsonb_array_elements(p_candidates) q
  where not exists (
    select 1 from public.chinese_special_attempts a
    where a.user_id = p_user and a.book = p_book and a.in_round and a.question_key = q ->> 'key'
  ) order by random() limit 1;

  if v_question is null then
    if not p_restart then return null; end if;
    select a.question_key into v_previous from public.chinese_special_attempts a
    where a.user_id = p_user and a.book = p_book and a.in_round
      and a.question_key in (select q ->> 'key' from jsonb_array_elements(p_candidates) q)
    order by a.created_at desc, a.id limit 1;
    update public.chinese_special_attempts a set in_round = false
    where a.user_id = p_user and a.book = p_book and a.in_round
      and a.question_key in (select q ->> 'key' from jsonb_array_elements(p_candidates) q);
    select q into v_question from jsonb_array_elements(p_candidates) q
    order by (q ->> 'key' = v_previous), random() limit 1;
  end if;
  if v_question is null then return null; end if;

  insert into public.chinese_special_attempts (user_id, id, book, question)
    values (p_user, p_id, p_book, v_question) returning * into v_attempt;
  return to_jsonb(v_attempt);
end;
$$;
revoke all on function public.start_chinese_special_practice(uuid, uuid, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.start_chinese_special_practice(uuid, uuid, text, jsonb, boolean) to service_role;
