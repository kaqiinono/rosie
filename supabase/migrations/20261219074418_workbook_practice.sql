create table public.workbook_progress (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 page_key text not null check (page_key ~ '^[a-z0-9-]{1,90}$'),
 revision integer not null default 1,
 attempt jsonb not null check (jsonb_typeof(attempt)='object' and octet_length(attempt::text)<=8000000),
 summary jsonb not null check (jsonb_typeof(summary)='object' and octet_length(summary::text)<=32000),
 updated_at timestamptz not null default now(),
 primary key (user_id,page_key)
);
create table public.workbook_plan (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 page_key text not null check (page_key ~ '^[a-z0-9-]{1,90}$'),
 planned_on date not null,
 primary key (user_id,page_key)
);
create table public.workbook_moderation (
 page_key text primary key check (page_key ~ '^[a-z0-9-]{1,90}$'),
 status text not null check(status in ('published','reviewed','hold')),
 note text not null default '' check (length(note)<=500),
 updated_at timestamptz not null default now()
);
alter table public.workbook_progress enable row level security;
alter table public.workbook_plan enable row level security;
alter table public.workbook_moderation enable row level security;
revoke all on public.workbook_progress,public.workbook_plan,public.workbook_moderation from public,anon,authenticated;
grant select,insert,update on public.workbook_progress,public.workbook_moderation to authenticated;
grant select,insert,update,delete on public.workbook_plan to authenticated;
grant select on public.workbook_moderation to service_role;
create policy own_progress on public.workbook_progress for all to authenticated
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy own_plan on public.workbook_plan for all to authenticated
 using (user_id=(select auth.uid())) with check (user_id=(select auth.uid()));
create policy readable on public.workbook_moderation for select to authenticated using (true);
create policy manage on public.workbook_moderation for all to authenticated
 using ((select auth.jwt())->'app_metadata'->>'role'='admin')
 with check ((select auth.jwt())->'app_metadata'->>'role'='admin');
create function public.save_workbook_page(p_page text, p_revision integer, p_attempt jsonb, p_summary jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare v integer;
begin
 if p_revision=0 then
  insert into public.workbook_progress(page_key,attempt,summary) values(p_page,p_attempt,p_summary)
   on conflict do nothing returning revision into v;
 else
  update public.workbook_progress set revision=revision+1,attempt=p_attempt,summary=p_summary,updated_at=now()
   where user_id=auth.uid() and page_key=p_page and revision=p_revision returning revision into v;
 end if;
 return coalesce(v,0);
end $$;
revoke all on function public.save_workbook_page(text,integer,jsonb,jsonb) from public,anon;
grant execute on function public.save_workbook_page(text,integer,jsonb,jsonb) to authenticated;
