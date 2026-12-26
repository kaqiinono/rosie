-- A single active round per account/day. Completed rounds stay available for history.
create unique index spirit_one_open_challenge on spirit_private.daily_challenges(user_id,day)
  where mode='challenge' and locked and not finished;
drop index spirit_private.daily_reward;

-- NULL distinguishes pre-migration receipts. No historical scores or rewards are rewritten.
alter table spirit_private.challenge_answers
  add column challenge_gain numeric(12,2),
  add column challenge_credit text check (challenge_credit in ('paid','wrong','help','duplicate','limit'));

-- Called under the account and round locks, immediately after inserting an answer.
-- Use the same subject conversion and cumulative daily rounding as ordinary learning.
create function spirit_private.credit_challenge_item(r spirit_private.daily_challenges)
returns numeric language plpgsql set search_path='' as $function$
declare
  a spirit_private.challenge_answers;
  q jsonb:=r.deck->r.position;
  identity_key text:=coalesce(q->>'identity',q->>'key');
  receipt text;
  reason text;
  streak int;
  units numeric;
  earned numeric:=0;
begin
  select * into strict a from spirit_private.challenge_answers
    where session_id=r.id and slot=r.position for update;
  if a.challenge_credit is not null then return a.challenge_gain; end if;
  if r.mode<>'challenge' or r.day<>(now() at time zone 'Asia/Shanghai')::date
      or q->>'subject' is distinct from r.subject or nullif(identity_key,'') is null then
    raise exception 'invalid_deck';
  end if;
  receipt:='challenge:'||r.day||':'||r.subject||':'||encode(sha256(convert_to(identity_key,'UTF8')),'hex');
  if not a.ok then reason:='wrong';
  elsif a.helped then reason:='help';
  elsif exists(select from spirit_private.growth_events where user_id=r.user_id and event_key=receipt)
    or exists(
      select from spirit_private.daily_challenges d join spirit_private.challenge_answers old on old.session_id=d.id
      where d.user_id=r.user_id and d.day=r.day and d.subject=r.subject and d.mode='challenge'
        and d.finished and old.challenge_credit is null and old.ok and not old.helped
        and d.deck->old.slot->>'key'=q->>'key'
    ) then reason:='duplicate';
  else
    units:=(q->>'rewardUnits')::numeric;
    if r.subject='calc' then
      select r.position-1-coalesce(max(slot),-1) into streak from spirit_private.challenge_answers
        where session_id=r.id and slot<r.position and (not ok or helped);
      units:=coalesce((q->'streakUnits'->>streak)::numeric,units);
    end if;
    -- Old in-flight decks did not store the source tariff.
    units:=coalesce(units,case when r.subject='calc' and q->>'key' ~ '^(frac:|mul|div)' then 2
      when r.subject in ('english','chinese') and q->>'kind'='word' then 2 else 1 end);
    if units<=0 or units>20 then raise exception 'invalid_deck'; end if;
    perform set_config('rosie.challenge_round','challenge:'||r.id,true);
    earned:=spirit_private.learn(r.user_id,'pixiu','challenge',receipt,r.subject,
      spirit_private.practice_base(r.subject,units));
    perform set_config('rosie.challenge_round','',true);
    reason:=case when earned>0 then 'paid' else 'limit' end;
  end if;
  update spirit_private.challenge_answers set challenge_gain=earned,challenge_credit=reason
    where session_id=r.id and slot=r.position;
  return earned;
end $function$;
revoke all on function spirit_private.credit_challenge_item(spirit_private.daily_challenges) from public,anon,authenticated;

-- Restrict edits to the multi-round and settlement branches of the installed RPCs.
-- Fail closed if another migration changed one of these blocks.
do $migration$
declare
  activity text:=pg_get_functiondef('public.spirit_activity(uuid,jsonb)'::regprocedure);
  state_fn text:=pg_get_functiondef('public.spirit_pet_state(uuid)'::regprocedure);
  growth text:=pg_get_functiondef('spirit_private.learn(uuid,text,text,text,text,numeric)'::regprocedure);
  part text;
begin
  part:=$old$batch text:=case when why='practice' and sub='english' then nullif(current_setting('rosie.english_round',true),'') end;$old$;
  if strpos(growth,part)=0 then raise exception 'Missing growth batch'; end if;
  execute replace(growth,part,$new$batch text:=case
   when why='practice' and sub='english' then nullif(current_setting('rosie.english_round',true),'')
   when why='challenge' and animal='pixiu' then nullif(current_setting('rosie.challenge_round',true),'') end;$new$);

  part:=$old$where user_id=p_owner and day=today and mode='challenge' and locked),$old$;
  if strpos(state_fn,part)=0 then raise exception 'Missing daily summary'; end if;
  execute replace(state_fn,part,$new$where user_id=p_owner and day=today and mode='challenge' and locked
      order by finished,(select max(a.answered_at) from spirit_private.challenge_answers a
        where a.session_id=spirit_private.daily_challenges.id) desc,created_at desc limit 1),$new$);

  part:=$old$select * into r from spirit_private.daily_challenges where user_id=p_owner and day=today and mode='challenge' and locked;
     if found and not r.finished then sid:=r.id;
     elsif found then mode_name:='practice'; end if;$old$;
  if strpos(activity,part)=0 then raise exception 'Missing challenge resume'; end if;
  activity:=replace(activity,part,$new$select id into sid from spirit_private.daily_challenges
       where user_id=p_owner and day=today and mode='challenge' and locked and not finished;$new$);

  part:=$old$mode='challenge' and subject=sub;$old$;
  if strpos(activity,part)=0 then raise exception 'Missing draft lookup'; end if;
  activity:=replace(activity,part,$new$mode='challenge' and subject=sub and not locked and not finished
       order by created_at desc limit 1;$new$);
  part:=$old$mode='challenge' and locked and id<>sid$old$;
  if strpos(activity,part)=0 then raise exception 'Missing lock guard'; end if;
  activity:=replace(activity,part,$new$mode='challenge' and locked and not finished and id<>sid$new$);

  part:=$old$     r.position:=r.position+1;$old$;
  if strpos(activity,part)=0 then raise exception 'Missing answer cursor'; end if;
  activity:=replace(activity,part,$new$     if r.mode='challenge' then
       perform spirit_private.settle_answers(sid,true);
       earned:=spirit_private.credit_challenge_item(r);
     end if;
     r.position:=r.position+1;$new$);
  part:=$old$     elsif r.finished then
       perform spirit_private.settle_answers(sid,true);
       earned:=spirit_private.learn(p_owner,'pixiu','challenge','day:'||today,r.subject,10);
$old$;
  if strpos(activity,part)=0 then raise exception 'Missing old completion bonus'; end if;
  activity:=replace(activity,part,'');
  part:=$old$jsonb_build_object('ok',a.ok,'helped',a.helped)$old$;
  if strpos(activity,part)=0 then raise exception 'Missing result projection'; end if;
  activity:=replace(activity,part,$new$jsonb_strip_nulls(jsonb_build_object('ok',a.ok,'helped',a.helped,
      'gain',a.challenge_gain,'credit',a.challenge_credit))$new$);
  execute activity;
end $migration$;
