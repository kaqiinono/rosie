create table public.chinese_parent_reviews (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  source text not null check (source in ('picture','reading','workbook')),
  question_key text not null check (length(question_key) between 1 and 140),
  work_id uuid,
  previous_id uuid,
  answer text not null check (length(answer) <= 1600),
  evidence jsonb not null check (jsonb_typeof(evidence) = 'object' and octet_length(evidence::text) <= 4000000),
  outcome text not null default 'pending' check (outcome in ('pending','excellent','pass','revise')),
  corrected text check (length(corrected) <= 1600),
  note text check (length(note) <= 800),
  created_at timestamptz not null default now(),
  graded_at timestamptz,
  primary key (user_id,id),
  foreign key (user_id,previous_id) references public.chinese_parent_reviews(user_id,id),
  foreign key (user_id,work_id) references public.chinese_picture_works(user_id,id),
  unique (user_id,previous_id),
  check ((outcome='pending') = (graded_at is null))
);
create index chinese_parent_reviews_queue on public.chinese_parent_reviews(user_id,source,outcome,created_at desc);
create index chinese_parent_reviews_work on public.chinese_parent_reviews(user_id,work_id) where work_id is not null;
alter table public.chinese_parent_reviews enable row level security;
revoke all on public.chinese_parent_reviews from public,anon,authenticated,service_role;
grant select,insert on public.chinese_parent_reviews to service_role;
grant update (outcome,corrected,note,graded_at) on public.chinese_parent_reviews to service_role;

-- Only settle the exact submission still attached to this page. Never overwrite newer handwriting.
create function public.sync_chinese_reading_review() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  page_id text := split_part(new.question_key, ':', 1);
  pos integer := split_part(new.question_key, ':', 2)::integer;
  expected uuid := case when tg_op='INSERT' then new.previous_id else new.id end;
  current_page public.workbook_progress%rowtype;
  review jsonb;
  summary_row jsonb;
  pending jsonb;
  wrong jsonb;
  passed boolean := new.outcome in ('excellent','pass');
begin
  if expected is null then return new; end if;
  select * into current_page from public.workbook_progress
    where user_id=new.user_id and page_key=page_id for update;
  if not found or current_page.attempt #>> array['reviews',pos::text,'manualId'] is distinct from expected::text
    then return new; end if;
  summary_row := current_page.summary;
  pending := coalesce(summary_row->'pending','[]'::jsonb);
  wrong := coalesce(summary_row->'wrong','[]'::jsonb);
  if new.outcome='pending' then
    if wrong @> jsonb_build_array(pos) then
      summary_row := jsonb_set(summary_row,'{assessed}',to_jsonb(greatest(0,(summary_row->>'assessed')::int - 1)));
    end if;
    select coalesce(jsonb_agg(n),'[]'::jsonb) into wrong from jsonb_array_elements(wrong) t(n) where n<>to_jsonb(pos);
    if not pending @> jsonb_build_array(pos) then pending := pending || jsonb_build_array(pos); end if;
  elsif pending @> jsonb_build_array(pos) then
    select coalesce(jsonb_agg(n),'[]'::jsonb) into pending from jsonb_array_elements(pending) t(n) where n<>to_jsonb(pos);
    summary_row := jsonb_set(summary_row,'{assessed}',to_jsonb((summary_row->>'assessed')::int + 1));
    if passed then
      summary_row := jsonb_set(summary_row,'{correct}',to_jsonb((summary_row->>'correct')::int + 1));
    elsif not wrong @> jsonb_build_array(pos) then wrong := wrong || jsonb_build_array(pos); end if;
  end if;
  review := jsonb_build_object('manualId',new.id,'result',case when passed then '正确' when new.outcome='revise' then '错误' else '待复核' end,
    'reason',case when passed then '家长已通过' when new.outcome='revise' then '请订正后再提交' else '待家长批改' end);
  update public.workbook_progress
    set attempt=jsonb_set(attempt,array['reviews',pos::text],review),
        summary=summary_row || jsonb_build_object('pending',pending,'wrong',wrong),
        revision=revision+1, updated_at=now()
    where user_id=new.user_id and page_key=page_id;
  return new;
end;
$$;
revoke all on function public.sync_chinese_reading_review() from public,anon,authenticated;
create trigger chinese_reading_review_result after insert or update of outcome on public.chinese_parent_reviews
  for each row when (new.source='workbook') execute function public.sync_chinese_reading_review();
