-- Only settled XP movements can create evolution receipts. Replays are read-only.
create table spirit_private.companion_settings (
 user_id uuid primary key references auth.users on delete cascade,
 prefs jsonb not null, updated_at timestamptz not null default now()
);
create table spirit_private.celebration_receipts (
 user_id uuid not null references auth.users on delete cascade, event_key text not null,
 pet text not null, payload jsonb not null, created_at timestamptz not null default clock_timestamp(),
 shown_at timestamptz, primary key(user_id,event_key)
);
create index pending_celebrations on spirit_private.celebration_receipts(user_id,created_at) where shown_at is null;
alter table spirit_private.companion_settings enable row level security;
alter table spirit_private.celebration_receipts enable row level security;
revoke all on spirit_private.companion_settings,spirit_private.celebration_receipts from public,anon,authenticated;

create function spirit_private.preferences(o uuid) returns jsonb language sql stable set search_path='' as $$
 select coalesce((select prefs from spirit_private.companion_settings where user_id=o),
 '{"mode":"quiet","follow":false,"actions":true,"speech":true,"streaks":true,"evolution":true,"daily":true,"reduce":false}'::jsonb)
$$;

create function spirit_private.record_evolution() returns trigger language plpgsql set search_path='' as $$
declare
 x int;
 y int;
 why text;
 details jsonb;
begin
 if tg_table_name='reward_transactions' then
   x:=new.xp_before; y:=new.xp_after; why:='feed';
   details:=jsonb_build_object('star',new.star,'moon',new.moon,'sun',new.sun,'cloud',new.cloud);
 else
   x:=new.before_xp; y:=new.after_xp; why:=new.reason;
   details:=jsonb_build_object('tomato',new.tomatoes,'subject',new.subject);
 end if;
 if y/100<=x/100 then return new; end if;
 details:=details||jsonb_build_object('id',new.id,'pet',new.pet,'before',x,'after',y,'reason',why);
 update spirit_private.memories set extra=extra||jsonb_build_object('evolution',details)
 where user_id=new.user_id and event_key in (
   select 'level:'||new.pet||':'||n from generate_series(x/100+2,y/100+1) n
 );
 insert into spirit_private.celebration_receipts(user_id,event_key,pet,payload,shown_at)
 values(new.user_id,'level:'||new.id,new.pet,details,
   case when not (spirit_private.preferences(new.user_id)->>'evolution')::boolean then now() end)
 on conflict do nothing;
 return new;
end $$;
create trigger feed_evolution after insert on public.reward_transactions for each row
 when (new.kind='feed' and new.xp_after/100>new.xp_before/100)
 execute function spirit_private.record_evolution();
create trigger activity_evolution after insert on spirit_private.growth_events for each row
 when (new.after_xp/100>new.before_xp/100)
 execute function spirit_private.record_evolution();

create or replace function public.spirit_pet_state(p_owner uuid) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare
 today date:=(now() at time zone 'Asia/Shanghai')::date;
 balance int;
begin
 perform spirit_private.sync(p_owner);
 balance:=spirit_private.tomatoes(p_owner);
 return jsonb_build_object(
  'day',today,'tomatoes',balance,'preferences',spirit_private.preferences(p_owner),
  'pending',coalesce((select jsonb_agg(payload order by created_at) from spirit_private.celebration_receipts
    where user_id=p_owner and shown_at is null),'[]'::jsonb),
  'celebrated',exists(select from spirit_private.celebration_receipts where user_id=p_owner and event_key='day:'||today),
  'guardian',(select pet from spirit_private.profiles where user_id=p_owner and guardian),
  'taught',(select count(*) from spirit_private.teaching where user_id=p_owner and finished_at is not null),
  'companion',(select pet from spirit_private.profiles where user_id=p_owner and companion),
  'unlocked',(select array_agg(distinct id order by id) from (
     select unnest(spirit_private.unlocked(p_owner)) as id
     union all select 'jiuweihu' where balance>0
     union all select pet from spirit_private.profiles where user_id=p_owner) known),
  'pets',coalesce((select jsonb_object_agg(pet,jsonb_build_object(
    'outfit',outfit,'nick',nick,'xp',xp,'stage',stage,'adoptedAt',adopted_at,'bells',bells))
    from spirit_private.profiles where user_id=p_owner),'{}'),
  'daily',(select jsonb_build_object('id',id,'subject',subject,'position',position,'total',jsonb_array_length(deck),
    'score',score,'finished',finished,'gain',gain) from spirit_private.daily_challenges
    where user_id=p_owner and day=today and mode='challenge' and locked),
  'unfinished',(select id from spirit_private.daily_challenges where user_id=p_owner and not finished
    and mode<>'challenge' and locked order by created_at desc limit 1),
  'mistakes',coalesce((select jsonb_agg(jsonb_build_object('subject',subject,'key',target,
   'wrong',first_wrong,'corrected',corrected,'mastered',mastered,'title',coalesce(question->>'prompt',case
    when subject='english' then (select w.word from vocabulary_private.practice_receipts ev
       join public.word_entries w on w.id=ev.word_entry_id
       where ev.user_id=p_owner and ev.skill||':'||ev.target_id=mistake_progress.target limit 1)
    when subject='chinese' then (select c.char from public.chinese_char_entries c where c.char_key||'::pinyin'=mistake_progress.target limit 1)
    end),
   'due',mastered is null and corrected is not null and coalesce(last_exposed<today,true) and (corrected at time zone 'Asia/Shanghai')::date<today)
   order by first_wrong desc) from spirit_private.mistake_progress where user_id=p_owner),'[]'),
  'history',coalesce((select jsonb_agg(jsonb_build_object('id',id,'pet',pet,'at',created_at,'reason',reason,
     'subject',subject,'tomatoes',tomatoes,'gain',xp_after-xp_before,'before',xp_before,'after',xp_after,
     'star',star,'moon',moon,'sun',sun,'cloud',cloud) order by created_at desc,id) from (
     select id,pet,created_at,'feed' as reason,null::text as subject,0 as tomatoes,xp_before,xp_after,star,moon,sun,cloud
     from public.reward_transactions where user_id=p_owner and kind='feed'
     union all select id,pet,created_at,reason,subject,tomatoes,before_xp,after_xp,0,0,0,0
     from spirit_private.growth_events where user_id=p_owner and after_xp>before_xp
     order by created_at desc,id limit 50
  ) entries),'[]')
 );
end $$;

create function public.spirit_celebration(p_owner uuid,p_request jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 d date:=(now() at time zone 'Asia/Shanghai')::date;
 prefs_data jsonb;
 action_name text:=p_request->>'kind';
 token text;
 animal text;
 snapshot jsonb;
 field_name text;
begin
 perform spirit_private.lock_account(p_owner,p_owner);
 prefs_data:=spirit_private.preferences(p_owner);
 if action_name='settings' then
   prefs_data:=p_request->'prefs';
   if coalesce(prefs_data->>'mode','') not in ('lively','quiet','off') then raise exception 'invalid_mode'; end if;
   foreach field_name in array array['follow','actions','speech','streaks','evolution','daily','reduce'] loop
     if jsonb_typeof(prefs_data->field_name) is distinct from 'boolean' then raise exception 'invalid_settings'; end if;
   end loop;
   insert into spirit_private.companion_settings(user_id,prefs) values(p_owner,prefs_data)
    on conflict(user_id) do update set prefs=excluded.prefs,updated_at=now();
   if not (prefs_data->>'evolution')::boolean then
     update spirit_private.celebration_receipts set shown_at=now() where user_id=p_owner and shown_at is null;
   end if;
   return jsonb_build_object('saved',true);
 elsif action_name='claim' then
   token:='level:'||(p_request->>'id')::uuid;
   update spirit_private.celebration_receipts set shown_at=clock_timestamp()
    where user_id=p_owner and event_key=token and shown_at is null and (prefs_data->>'evolution')::boolean
    returning payload into snapshot;
   return jsonb_build_object('show',found,'event',snapshot);
 elsif action_name='daily' then
   if d::text is distinct from p_request->>'day' or not (prefs_data->>'daily')::boolean
    or prefs_data->>'mode'='off' then return '{"show":false}'; end if;
   select pet into animal from spirit_private.profiles where user_id=p_owner and companion;
   if animal is null then return '{"show":false}'; end if;
   token:='day:'||d;
   snapshot:=jsonb_build_object('plan',p_request->'plan');
   -- The plan summary is a keepsake only. No grades, rewards or XP are written here.
   insert into spirit_private.celebration_receipts(user_id,event_key,pet,payload,shown_at)
    values(p_owner,token,animal,snapshot,clock_timestamp()) on conflict do nothing;
   if not found then return '{"show":false}'; end if;
   perform spirit_private.remember(p_owner,animal,token,'badge','今日学习计划完成','',snapshot);
   return '{"show":true}';
 end if;
 raise exception 'unknown_action';
end $$;
revoke all on function spirit_private.preferences(uuid),spirit_private.record_evolution(),
 public.spirit_celebration(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.spirit_celebration(uuid,jsonb) to service_role;
