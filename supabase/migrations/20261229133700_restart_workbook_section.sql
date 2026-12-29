create table public.workbook_rounds (
  user_id uuid not null references auth.users(id) on delete cascade,
  page_key text not null,
  revision integer not null,
  attempt jsonb not null,
  summary jsonb not null,
  updated_at timestamptz not null,
  archived_at timestamptz not null default now(),
  primary key (user_id,page_key,revision)
);
alter table public.workbook_rounds enable row level security;
revoke all on public.workbook_rounds from public,anon,authenticated;
grant select on public.workbook_rounds to authenticated;
create policy read_own_rounds on public.workbook_rounds for select to authenticated
  using (user_id = (select auth.uid()));

create function public.restart_workbook_section(p_owner uuid, p_pages jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.workbook_progress%rowtype;
  n integer := 0;
  next_attempt jsonb;
begin
  if auth.uid() is null or p_owner is distinct from auth.uid()
    or p_pages is null or jsonb_array_length(p_pages) < 1 then
    raise exception 'invalid workbook request';
  end if;

  for r in
    select w.* from public.workbook_progress w
    join jsonb_to_recordset(p_pages) as p(page_key text, revision integer)
      on w.page_key=p.page_key and w.revision=p.revision
    where w.user_id=p_owner and w.summary->>'done'='true'
      and w.page_key not like 'g2a-cn-accumulation-%'
      and not exists (
        select 1 from public.workbook_moderation m
        where m.page_key=replace(w.page_key,'g2a-math-text-','g2a-math-') and m.status='hold'
      )
    order by w.page_key for update of w
  loop
    insert into public.workbook_rounds(user_id,page_key,revision,attempt,summary,updated_at)
      values (p_owner,r.page_key,r.revision,r.attempt,r.summary,r.updated_at);
    next_attempt := jsonb_build_object('answers','{}'::jsonb,'checked','{}'::jsonb,'reviews','{}'::jsonb,
      'index',0,'active',0,'priorSummary',coalesce(r.attempt->'priorSummary',r.summary));
    if r.attempt ? 'dailyScope' then
      next_attempt := next_attempt || jsonb_build_object('dailyScope',r.attempt->'dailyScope');
    end if;
    if r.attempt ? 'mathReview' then
      next_attempt := next_attempt || jsonb_build_object('mathReview',jsonb_strip_nulls(jsonb_build_object(
        'wrong','[]'::jsonb,'history',r.attempt#>'{mathReview,history}',
        'legacy',r.attempt#>'{mathReview,legacy}','ids',r.attempt#>'{mathReview,ids}')));
    end if;
    update public.workbook_progress set revision=r.revision+1,attempt=next_attempt,
      summary=jsonb_build_object('count',r.summary->'count','complete',0,'correct',0,'assessed',0,
        'wrong','[]'::jsonb,'pending','[]'::jsonb,'done',false),
      updated_at=case when r.page_key=p_pages->0->>'page_key' then now() else now()-interval '1 millisecond' end
      where user_id=p_owner and page_key=r.page_key;
    n := n+1;
  end loop;
  if n <> jsonb_array_length(p_pages) then
    raise exception 'workbook revision conflict' using errcode='40001';
  end if;
end $$;
revoke all on function public.restart_workbook_section(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.restart_workbook_section(uuid,jsonb) to authenticated;
