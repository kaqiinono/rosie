-- Historical income, including Chinese moons, and voucher snapshots stay in place.
create schema spirit_private;
revoke all on schema spirit_private from public, anon, authenticated;
alter table public.star_sessions
  drop constraint star_sessions_source_check,
  add constraint star_sessions_source_check check (source in ('calc','english','math','chinese')),
  add column entry_kind text not null default 'legacy'
    check (entry_kind in ('legacy','practice','grant','gift'));
alter table public.voucher_templates add column price_cloud integer not null default 0 check (price_cloud >= 0);
alter table public.calc_vouchers
  alter column coins_spent type integer,
  add column price_cloud integer not null default 0 check (price_cloud >= 0);

-- Restrict clients to their own reads and single-use voucher stamping. All signed
-- adjustments go through the same debits below. PIN grants use the server client.
revoke all on public.star_sessions, public.calc_vouchers, public.chinese_practice_receipts
  from public, anon, authenticated;
grant select on public.star_sessions, public.calc_vouchers, public.chinese_practice_receipts to authenticated;
grant update (used_at) on public.calc_vouchers to authenticated;
create policy voucher_stamp_once on public.calc_vouchers as restrictive for update to authenticated
  using (used_at is null) with check (used_at is not null);
alter function public.record_calc_session_reward(jsonb, integer) security definer;

-- Preserve referenced receipts across compaction. Existing calc writers already
-- carry their session id. Old negative rows are never reclassified as income.
create function spirit_private.classify_calc() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.ref_id is not null and new.source = 'calc' and new.entry_kind = 'legacy' then
    if new.coins_earned < 1 then raise exception 'invalid_calc_credit'; end if;
    new.entry_kind := 'practice';
  end if;
  return new;
end
$$;
create trigger classify_calc before insert on public.star_sessions
  for each row execute function spirit_private.classify_calc();

create table public.reward_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  operation_id uuid not null,
  kind text not null check (kind in ('spend','voucher','feed')),
  star integer not null check (star >= 0),
  moon integer not null check (moon >= 0),
  sun integer not null check (sun >= 0),
  cloud integer not null check (cloud >= 0),
  voucher_id uuid references public.calc_vouchers(id) on delete cascade,
  pet text,
  xp_before integer,
  xp_after integer,
  created_at timestamptz not null default clock_timestamp(),
  unique(user_id,operation_id),
  check ((kind='voucher') = (voucher_id is not null)),
  check (kind <> 'feed' or (pet is not null and xp_before is not null and xp_after is not null
    and xp_before >= 0 and xp_after > xp_before and xp_after <= 700))
);
create index reward_transactions_owner_time on public.reward_transactions(user_id,created_at desc);
alter table public.reward_transactions enable row level security;
revoke all on public.reward_transactions from public, anon, authenticated;
grant select on public.reward_transactions to authenticated;
create policy reward_read_own on public.reward_transactions for select to authenticated
  using (user_id=(select auth.uid()));

-- Paid vouchers count once, using the original frozen price, including pre-cutover rows.
create function spirit_private.wallet(owner_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'earned', coalesce((select jsonb_object_agg(source, total) from (
      select source, sum(coins_earned) total from public.star_sessions
        where user_id=owner_id group by source
    ) e), '{}'::jsonb),
    'spent', (select jsonb_build_object(
      'yellow',coalesce(sum(s),0), 'red',coalesce(sum(m),0),
      'blue',coalesce(sum(u),0), 'cloud',coalesce(sum(c),0)
    ) from (
      select price_yellow s, price_red m, price_blue u, price_cloud c
        from public.calc_vouchers where user_id=owner_id and free is not true
      union all
      select star,moon,sun,cloud from public.reward_transactions
        where user_id=owner_id and kind in ('spend','feed')
    ) costs)
  )
$$;

create or replace function public.star_wallet_balances() returns jsonb
language sql stable security definer set search_path = '' as $$
  select spirit_private.wallet(auth.uid()) || jsonb_build_object(
    'calcCoinsByDate', coalesce((select jsonb_agg(jsonb_build_array(d.date,d.total)) from (
      select date,sum(coins_earned) total from public.star_sessions
      where user_id=(select auth.uid()) and source='calc' and coins_earned>0
        and entry_kind in ('legacy','practice') group by date
    ) d),'[]'::jsonb),
    'coinsBySessionId', coalesce((select jsonb_agg(jsonb_build_array(ref_id,coins_earned))
      from public.star_sessions where user_id=(select auth.uid()) and source='calc'
        and ref_id is not null),'[]'::jsonb)
  )
$$;
revoke all on function public.star_wallet_balances() from public, anon;
grant execute on function public.star_wallet_balances() to authenticated;

-- One lock per account. Take it BEFORE looking up the operation or reading funds.
create function spirit_private.lock_account(owner_id uuid, op uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if owner_id is null or op is null then raise exception 'missing_identity'; end if;
  perform pg_advisory_xact_lock(hashtextextended('spirit:'||owner_id::text,0));
end
$$;
create function spirit_private.require_funds(owner_id uuid, s int, m int, u int, c int) returns void
language plpgsql set search_path = '' as $$
declare
  w jsonb := spirit_private.wallet(owner_id);
  e jsonb := w->'earned';
  d jsonb := w->'spent';
begin
  if s is null or m is null or u is null or c is null or least(s,m,u,c)<0 then
    raise exception 'invalid_cost';
  end if;
  if (s>0 and s>coalesce((e->>'calc')::bigint,0)-(d->>'yellow')::bigint)
    or (m>0 and m>coalesce((e->>'english')::bigint,0)-(d->>'red')::bigint)
    or (u>0 and u>coalesce((e->>'math')::bigint,0)-(d->>'blue')::bigint)
    or (c>0 and c>coalesce((e->>'chinese')::bigint,0)-(d->>'cloud')::bigint) then
    raise sqlstate 'PT409' using message='insufficient_elements';
  end if;
end
$$;

create function public.spend_learning_elements(p_operation uuid,p_source text,p_amount int)
returns void language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  prior public.reward_transactions;
  s int := case when p_source='calc' then p_amount else 0 end;
  m int := case when p_source='english' then p_amount else 0 end;
  u int := case when p_source='math' then p_amount else 0 end;
  c int := case when p_source='chinese' then p_amount else 0 end;
begin
  if p_source is null or p_source not in ('calc','english','math','chinese')
    or p_amount is null or p_amount < 1 then raise exception 'invalid_cost'; end if;
  perform spirit_private.lock_account(owner_id,p_operation);
  select * into prior from public.reward_transactions where user_id=owner_id and operation_id=p_operation;
  if found then
    if (prior.kind,prior.star,prior.moon,prior.sun,prior.cloud) is distinct from ('spend'::text,s,m,u,c)
      then raise sqlstate 'PT409' using message='operation_conflict'; end if;
    return;
  end if;
  perform spirit_private.require_funds(owner_id,s,m,u,c);
  insert into public.reward_transactions(user_id,operation_id,kind,star,moon,sun,cloud)
    values(owner_id,p_operation,'spend',s,m,u,c);
end
$$;

create function public.redeem_learning_voucher(
  p_operation uuid,p_category text,p_yellow int,p_red int,p_blue int,p_cloud int
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  prior public.reward_transactions;
  ticket public.calc_vouchers;
  item public.voucher_templates;
begin
  perform spirit_private.lock_account(owner_id,p_operation);
  select * into prior from public.reward_transactions where user_id=owner_id and operation_id=p_operation;
  if found then
    select * into ticket from public.calc_vouchers where id=prior.voucher_id and user_id=owner_id;
    if not found or (ticket.category,prior.star,prior.moon,prior.sun,prior.cloud)
      is distinct from (p_category,p_yellow,p_red,p_blue,p_cloud)
      then raise sqlstate 'PT409' using message='operation_conflict'; end if;
    return to_jsonb(ticket);
  end if;
  select * into item from public.voucher_templates where category=p_category and not archived for share;
  if not found or (item.price_yellow,item.price_red,item.price_blue,item.price_cloud)
      is distinct from (p_yellow,p_red,p_blue,p_cloud) then
    raise sqlstate 'PT409' using message='price_changed';
  end if;
  perform spirit_private.require_funds(owner_id,p_yellow,p_red,p_blue,p_cloud);
  insert into public.calc_vouchers(user_id,category,free,coins_spent,price_yellow,price_red,price_blue,price_cloud)
    values(owner_id,p_category,false,p_yellow+p_red+p_blue+p_cloud,p_yellow,p_red,p_blue,p_cloud)
    returning * into ticket;
  insert into public.reward_transactions(user_id,operation_id,kind,star,moon,sun,cloud,voucher_id)
    values(owner_id,p_operation,'voucher',p_yellow,p_red,p_blue,p_cloud,ticket.id);
  return to_jsonb(ticket);
end
$$;
revoke all on function public.spend_learning_elements(uuid,text,int),
  public.redeem_learning_voucher(uuid,text,int,int,int,int) from public,anon;
grant execute on function public.spend_learning_elements(uuid,text,int),
  public.redeem_learning_voucher(uuid,text,int,int,int,int) to authenticated;

-- Gem bundles use the same three amounts. A bundle never qualifies as a lesson.
create or replace function public.commit_time_tree_gem_exchange(
  p_user uuid, p_base bigint, p_operation uuid, p_command jsonb, p_delta jsonb, p_homework text
)
returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  is_retry boolean;
  receipt jsonb;
  exchange_day text;
begin
  if (p_command->>'kind') is distinct from 'exchangeGems' then
    raise exception 'invalid_gem_exchange';
  end if;

  perform 1 from public.time_tree_accounts where user_id = p_user for update;
  if not found then raise exception 'tree_changed'; end if;

  select exists (
    select 1 from public.time_tree_receipts where user_id = p_user and operation_id = p_operation
  ) into is_retry;

  receipt := public.commit_time_tree_rows(p_user, p_base, p_operation, p_command, p_delta, p_homework);
  if not is_retry then
    select state->>'today' into strict exchange_day from public.time_tree_accounts where user_id = p_user;
    insert into public.star_sessions (user_id, date, source, coins_earned, ref_id, entry_kind)
    select p_user, exchange_day, source, (p_command->'payout'->>source)::integer, p_operation, 'gift'
    from (values ('calc'), ('math'), ('english')) as rewards(source);
  end if;

  return receipt;
end;
$$;

revoke all on function public.commit_time_tree_gem_exchange(uuid,bigint,uuid,jsonb,jsonb,text)
  from public, anon, authenticated;
grant execute on function public.commit_time_tree_gem_exchange(uuid,bigint,uuid,jsonb,jsonb,text)
  to service_role;

-- Keys and plan progress are identical to the original settlement. The receipt
-- records which source actually paid so even a zero-credit retry is unambiguous.
alter table public.chinese_practice_receipts
  add column reward_source text not null default 'english' check (reward_source in ('english','chinese'));
create function public.settle_chinese_practice_v2(
  p_owner uuid, p_plan uuid, p_book text, p_scope text,
  p_started_at timestamptz, p_finished_at timestamptz, p_stars integer,
  p_ordered text[], p_runs jsonb
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  paid_source text;
  paid_amount integer;
  v_keys text[];
  v_next text;
  v_run jsonb;
  v_key text;
  v_count integer;
  v_duration integer;
  v_index integer := 0;
begin
  if p_owner is null or auth.uid() is distinct from p_owner then
    raise sqlstate '42501' using message = 'Owner mismatch';
  end if;
  if p_started_at is null or p_finished_at is null or p_stars is null or p_stars < 0 or p_finished_at < p_started_at
     or nullif(p_scope, '') is null or jsonb_typeof(p_runs) is distinct from 'array' then
    raise sqlstate '22023' using message = 'Invalid practice';
  end if;
  v_id := md5(p_owner::text || ':chinese:' || p_scope || ':' || extract(epoch from p_started_at)::text)::uuid;
  insert into public.chinese_practice_receipts(user_id, operation_id, reward_source)
    values (p_owner, v_id, 'chinese') on conflict do nothing;
  if not found then
    select r.reward_source,coalesce(s.coins_earned,0) into strict paid_source,paid_amount
    from public.chinese_practice_receipts r left join public.star_sessions s
      on s.user_id=r.user_id and s.ref_id=r.operation_id and s.source=r.reward_source
    where r.user_id=p_owner and r.operation_id=v_id;
    return jsonb_build_object('source', paid_source, 'amount', paid_amount);
  end if;

  if p_plan is not null then
    select coalesce(completed_lesson_keys, '{}') into v_keys
      from public.chinese_roadmap_plans
      where user_id = p_owner and id = p_plan and book_slug = p_book
        and archived_at is null and status in ('active','paused','completed')
      for update;
    if not found or coalesce(cardinality(p_ordered), 0) = 0 or jsonb_array_length(p_runs) = 0 then
      raise sqlstate 'PT409' using message = 'Plan unavailable';
    end if;
    v_count := jsonb_array_length(p_runs);
    v_duration := greatest(0, round(extract(epoch from p_finished_at - p_started_at)))::integer;
    for v_run in select value from jsonb_array_elements(p_runs) loop
      v_key := v_run->>'lessonKey';
      if v_key is null or (v_key = any(p_ordered)) is not true then
        raise sqlstate '22023' using message = 'Unknown lesson';
      end if;
      insert into public.chinese_roadmap_plan_lesson_runs(
        id, plan_id, user_id, lesson_key, started_at, finished_at, completed,
        total, correct, accuracy, by_type, quiz_types, duration_seconds, source, finished_phases, lesson_title
      ) values (
        gen_random_uuid(), p_plan, p_owner, v_key, p_started_at, p_finished_at, (v_run->>'completed')::boolean,
        (v_run->>'total')::integer, (v_run->>'correct')::integer, (v_run->>'accuracy')::numeric,
        v_run->'byType', array(select jsonb_array_elements_text(v_run->'quizTypes')),
        v_duration / v_count + case when v_index < v_duration % v_count then 1 else 0 end,
        'plan', array(select jsonb_array_elements_text(v_run->'finishedPhases')), v_run->>'lessonTitle'
      );
      if (v_run->>'completed')::boolean and not (v_key = any(v_keys)) then
        v_keys := array_append(v_keys, v_key);
      end if;
      v_index := v_index + 1;
    end loop;
    select k into v_next from unnest(p_ordered) with ordinality as t(k, pos)
      where not (k = any(v_keys)) order by pos limit 1;
    update public.chinese_roadmap_plans
      set completed_lesson_keys = v_keys,
          current_lesson_key = coalesce(v_next, p_ordered[cardinality(p_ordered)]),
          status = case when v_next is null then 'completed' else status end,
          updated_at = now()
      where user_id = p_owner and id = p_plan and status in ('active','paused');
  end if;
  if p_stars > 0 then
    insert into public.star_sessions(user_id, date, source, coins_earned, ref_id, entry_kind)
      values (p_owner, to_char(p_finished_at at time zone 'Asia/Shanghai','YYYY-MM-DD'), 'chinese', p_stars, v_id, 'practice');
  end if;
  return jsonb_build_object('source','chinese','amount',p_stars);
end
$$;
revoke all on function public.settle_chinese_practice_v2(uuid, uuid, text, text, timestamptz, timestamptz, integer, text[], jsonb) from public, anon;
grant execute on function public.settle_chinese_practice_v2(uuid, uuid, text, text, timestamptz, timestamptz, integer, text[], jsonb) to authenticated;

create or replace function public.settle_chinese_practice(
  p_owner uuid, p_plan uuid, p_book text, p_scope text,
  p_started_at timestamptz, p_finished_at timestamptz, p_stars integer,
  p_ordered text[], p_runs jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform public.settle_chinese_practice_v2(p_owner,p_plan,p_book,p_scope,p_started_at,p_finished_at,p_stars,p_ordered,p_runs);
end
$$;

-- Per-question English receipts and persisted math attempts have different keys.
-- A non-null ref_id keeps each confirmed award outside the legacy compactor.
create function public.earn_practice_elements(p_operation text,p_source text,p_amount int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  ref uuid;
  expected integer;
  prior integer;
begin
  if owner_id is null or p_operation is null or length(p_operation) not between 1 and 256
     or p_source is null or p_source not in ('english','math') or p_amount is null or p_amount<1 then
    raise exception 'invalid_practice';
  end if;
  ref := md5(owner_id::text||':'||p_source||':'||p_operation)::uuid;
  if p_source='english' then
    if p_operation !~ '^(weekly|adaptive|immersive|review):.+:[0-9]+$' or p_amount>2 then
      raise exception 'invalid_english_award';
    end if;
  else
    if p_operation ~ '^math:attempt:[a-f0-9-]{36}$' then
      select 1 into expected from public.math_practice_attempts
        where id=split_part(p_operation,':',3)::uuid and user_id=owner_id and paper_id is null
          and status='completed' and correct and record_origin='native';
    elsif p_operation ~ '^math:paper:[a-f0-9-]{36}$' then
      select n + case when n=total then round(n*0.2)::integer else 0 end into expected
      from (
        select count(*) filter(where (p.answers->(item->>'problemId')->>'correct')='true')::int as n,
               count(*)::int as total
          from public.math_quiz_papers p cross join lateral jsonb_array_elements(p.problems) as problem(item)
          where p.user_id=owner_id and p.id=split_part(p_operation,':',3)::uuid and p.completed_at is not null
      ) saved;
    end if;
    if expected is distinct from p_amount then raise exception 'invalid_math_award'; end if;
  end if;
  insert into public.star_sessions(user_id,date,source,coins_earned,ref_id,entry_kind)
    values(owner_id,to_char(now() at time zone 'Asia/Shanghai','YYYY-MM-DD'),p_source,p_amount,ref,'practice')
    on conflict(user_id,source,ref_id) where ref_id is not null do nothing;
  if found then return true; end if;
  select coins_earned into prior from public.star_sessions where user_id=owner_id and source=p_source
    and ref_id=ref and entry_kind='practice';
  if prior is distinct from p_amount then raise sqlstate 'PT409' using message='operation_conflict'; end if;
  return false;
end
$$;
revoke all on function public.earn_practice_elements(text,text,int) from public,anon;
grant execute on function public.earn_practice_elements(text,text,int) to authenticated;

-- Profiles, service-only mutation receipts and the single active companion.
create table spirit_private.profiles (
  user_id uuid not null references auth.users(id) on delete cascade,
  pet text not null check (pet in ('baize','suanni','qinglong','xuanwu','unicorn')),
  nick text check (length(nick) between 1 and 12),
  adopted_at timestamptz not null default clock_timestamp(),
  xp integer not null default 0 check (xp between 0 and 700),
  stage integer check (stage between 1 and 1+xp/100),
  companion boolean not null default false,
  bells text[] not null default '{}',
  primary key(user_id,pet)
);
create unique index one_companion on spirit_private.profiles(user_id) where companion;
create table spirit_private.actions (
  user_id uuid not null references auth.users(id) on delete cascade,
  operation_id uuid not null,
  action jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  primary key(user_id,operation_id)
);

-- Completed attempts can qualify even without earnings. Manual grants, tree
-- credits, inferred stats, pending drafts and wallet balances never qualify.
create function spirit_private.unlocked(owner_id uuid) returns text[]
language sql stable set search_path = '' as $$
  select array_remove(array[
    'baize',
    case when exists(select 1 from public.calc_sessions
      where user_id=owner_id and count>0 and finished_at is not null)
      then 'suanni' end,
    case when exists(select 1 from public.chinese_practice_receipts where user_id=owner_id)
      or exists(select 1 from public.chinese_roadmap_plan_lesson_runs
        where user_id=owner_id and completed and total>0 and source='plan')
      or exists(select 1 from public.chinese_special_attempts where user_id=owner_id
        and submitted_at is not null and not pending
        and jsonb_path_exists(cells,'$[*] ? (@.outcome == "correct" || @.outcome == "incorrect")'))
      then 'qinglong' end,
    case when exists(select 1 from public.math_practice_attempts
      where user_id=owner_id and status='completed' and record_origin='native'
        and (answer_snapshot is not null or correct or objects <> '[]'::jsonb)
        and (answer_snapshot->>'reason') is distinct from 'dont_know')
      then 'xuanwu' end,
    case when exists(select 1 from vocabulary_private.practice_receipts where user_id=owner_id)
      or exists(select 1 from public.adaptive_practice_sessions
        where user_id=owner_id and record_kind='exact' and question_count>0 and finished_at is not null)
      or exists(select 1 from public.pet_practice_sessions where user_id=owner_id
        and status='completed' and completed_at is not null and answers <> '{}'::jsonb)
      or exists(select 1 from public.star_sessions where user_id=owner_id
        and source='english' and entry_kind='practice' and ref_id is not null)
      then 'unicorn' end
  ],null)
$$;

create function public.spirit_pet_state(p_owner uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'companion', (select pet from spirit_private.profiles where user_id=p_owner and companion),
    'unlocked', (select array_agg(distinct id order by id) from (
      select unnest(spirit_private.unlocked(p_owner)) as id
      union all select pet from spirit_private.profiles where user_id=p_owner
    ) known),
    'pets', coalesce((select jsonb_object_agg(pet,jsonb_build_object(
        'nick',nick, 'xp',xp, 'stage',stage, 'adoptedAt',adopted_at, 'bells',bells
      )) from spirit_private.profiles where user_id=p_owner),'{}'::jsonb),
    'history', coalesce((select jsonb_agg(jsonb_build_object(
      'id',id,'pet',pet,'at',created_at,'gain',xp_after-xp_before,'before',xp_before,'after',xp_after,
      'star',star,'moon',moon,'sun',sun,'cloud',cloud
    ) order by created_at desc,id) from (
      select * from public.reward_transactions where user_id=p_owner and kind='feed'
      order by created_at desc,id limit 50
    ) t),'[]'::jsonb)
  )
$$;

create function public.change_spirit_pet(p_owner uuid,p_operation uuid,p_action jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  animal text := p_action->>'pet';
  verb text := p_action->>'kind';
  prior jsonb;
  profile spirit_private.profiles;
  display_name text;
  shape integer;
  a jsonb := p_action->'amounts';
  s integer;
  m integer;
  u integer;
  c integer;
  gain integer;
begin
  perform spirit_private.lock_account(p_owner,p_operation);
  select action into prior from spirit_private.actions where user_id=p_owner and operation_id=p_operation;
  if found then
    if prior is distinct from p_action then raise sqlstate 'PT409' using message='operation_conflict'; end if;
    return public.spirit_pet_state(p_owner);
  end if;
  if animal is null or animal not in ('baize','suanni','qinglong','xuanwu','unicorn') then
    raise exception 'invalid_pet';
  end if;
  select * into profile from spirit_private.profiles where user_id=p_owner and pet=animal for update;
  if verb='adopt' then
    if not found then
      if not (animal=any(spirit_private.unlocked(p_owner))) then raise exception 'locked_pet'; end if;
      insert into spirit_private.profiles(user_id,pet,companion)
        values(p_owner,animal,not exists(select 1 from spirit_private.profiles where user_id=p_owner and companion));
    end if;
  elsif not found then
    raise exception 'not_adopted';
  elsif verb='companion' then
    update spirit_private.profiles set companion=false where user_id=p_owner and companion;
    update spirit_private.profiles set companion=true where user_id=p_owner and pet=animal;
  elsif verb='rename' then
    display_name := nullif(btrim(p_action->>'nick'),'');
    if jsonb_typeof(p_action->'nick') is distinct from 'string'
        or length(display_name)>12 or display_name ~ '[[:cntrl:]]' then raise exception 'invalid_name'; end if;
    update spirit_private.profiles set nick=display_name where user_id=p_owner and pet=animal;
  elsif verb='shape' then
    shape := (p_action->>'stage')::int;
    if shape is not null and shape not between 1 and 1+profile.xp/100 then raise exception 'locked_shape'; end if;
    update spirit_private.profiles set stage=shape where user_id=p_owner and pet=animal;
  elsif verb='feed' then
    if (p_action->>'expectedXp')::integer is distinct from profile.xp then
      raise sqlstate 'PT409' using message='stale_pet';
    end if;
    s := (a->>'star')::int;
    m := (a->>'moon')::int;
    u := (a->>'sun')::int;
    c := (a->>'cloud')::int;
    if s is null or m is null or u is null or c is null or least(s,m,u,c)<0
      or greatest(s,m,u,c)>3500 or s%5<>0
      or (s>0 and animal not in ('baize','suanni')) or (m>0 and animal not in ('baize','unicorn'))
      or (u>0 and animal not in ('baize','xuanwu')) or (c>0 and animal not in ('baize','qinglong')) then
      raise exception 'invalid_food';
    end if;
    gain := s/5+m+u*5+c;
    if gain<=0 or profile.xp+gain>700 then raise exception 'invalid_experience'; end if;
    perform spirit_private.require_funds(p_owner,s,m,u,c);
    update spirit_private.profiles set
      xp=profile.xp+gain,
      stage=case when profile.xp/100=(profile.xp+gain)/100 then profile.stage end,
      bells=case when animal='baize' then array(
        select distinct bell from unnest(profile.bells || array[
          case when s>0 then 'star' end,case when m>0 then 'moon' end,
          case when u>0 then 'sun' end,case when c>0 then 'cloud' end
        ]) as rings(bell) where bell is not null order by bell
      ) else profile.bells end
      where user_id=p_owner and pet=animal;
    insert into public.reward_transactions(user_id,operation_id,kind,star,moon,sun,cloud,pet,xp_before,xp_after)
      values(p_owner,p_operation,'feed',s,m,u,c,animal,profile.xp,profile.xp+gain);
  else
    raise exception 'invalid_pet_action';
  end if;
  insert into spirit_private.actions(user_id,operation_id,action) values(p_owner,p_operation,p_action);
  return public.spirit_pet_state(p_owner);
end
$$;
revoke all on all functions in schema spirit_private from public,anon,authenticated;
revoke all on all tables in schema spirit_private from public,anon,authenticated;
revoke all on function public.spirit_pet_state(uuid),public.change_spirit_pet(uuid,uuid,jsonb)
  from public,anon,authenticated;
grant execute on function public.spirit_pet_state(uuid),public.change_spirit_pet(uuid,uuid,jsonb) to service_role;
