-- Only the owner may create, read or remove their saved questions.
create table public.chinese_question_favorites (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 book text not null check (book in ('g1b','g2a','g2b')),
 question_key text not null check (length(question_key) between 1 and 480),
 category text not null check (length(category) between 1 and 48),
 title text not null check (length(title) between 1 and 320),
 payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=65536
   and payload ? 'type' and payload->>'type' in ('choice','write','word','review','special','workbook')),
 created_at timestamptz not null default now(),
 primary key (user_id,book,question_key)
);
create index chinese_favorites_recent on public.chinese_question_favorites(user_id,created_at desc);
alter table public.chinese_question_favorites enable row level security;
revoke all on public.chinese_question_favorites from public,anon,authenticated;
grant select,delete on public.chinese_question_favorites to authenticated;
grant insert(user_id,book,question_key,category,title,payload) on public.chinese_question_favorites to authenticated;
create policy own_chinese_favorites_read on public.chinese_question_favorites for select to authenticated
 using (user_id=(select auth.uid()));
create policy own_chinese_favorites_save on public.chinese_question_favorites for insert to authenticated
 with check (user_id=(select auth.uid()));
create policy own_chinese_favorites_remove on public.chinese_question_favorites for delete to authenticated
 using (user_id=(select auth.uid()));

-- No lesson, self-test or workbook progress is changed by favorite drills.
-- Special dictation and parent-graded writing still use their own grading triggers.
create function public.credit_chinese_favorite(p_owner uuid,p_book text,p_key text,p_operation uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare
 f jsonb;
 typ text;
 q text;
 pay int;
begin
 if p_owner is null or p_owner is distinct from auth.uid() then raise exception 'Owner mismatch'; end if;
 select payload into strict f from public.chinese_question_favorites
   where user_id=p_owner and book=p_book and question_key=p_key;
 typ:=f->>'type';
 q:=p_book||':'||p_key;
 case typ
 when 'choice' then
   if p_key like 'recognize:%' then q:=p_book||':recognize:'||split_part(p_key,':',2); end if;
   pay:=1;
 when 'write','word' then pay:=2;
 when 'workbook' then
   if p_key !~ '^workbook:g[1-6][ab]-cn-[a-z0-9-]+:[0-9]+$' then return 0; end if;
   q:=case when f->>'kind' ~ '^word:.{1,16}$' then p_book||':'||(f->>'kind') else p_key end;
   pay:=case f->>'kind' when 'choice' then 1 when 'sentence' then 3 else 2 end;
 when 'review' then
   if p_book<>'g2a' or p_key not like 'review:%' or f#>'{item,story}' is not null then return 0; end if;
   q:='g2a:review:'||regexp_replace(substr(p_key,8),'^ex-','');
   pay:=case f->>'kind' when 'choice' then 1 when 'ink' then 2 when 'spelling' then 2
     when 'sentence' then 3 when 'poem' then 5 when 'recite' then 3 end;
   if f->>'kind'='poem' then q:='g2a:poem:'||regexp_replace(substr(p_key,8),'^poem-','');
   elsif length(f->>'target')<=440 and f->>'target' ~ '^(write|word|radical|stroke-order|accumulation):.+$'
     then q:='g2a:'||(f->>'target'); end if;
 else return 0;
 end case;
 if pay is null then return 0; end if;
 return spirit_private.chinese_credit(p_owner,md5('favorite:'||p_operation)::uuid,jsonb_build_object(q,pay));
end $$;
revoke all on function public.credit_chinese_favorite(uuid,text,text,uuid) from public,anon;
grant execute on function public.credit_chinese_favorite(uuid,text,text,uuid) to authenticated;
