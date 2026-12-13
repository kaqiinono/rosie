-- Fixed synthetic cases only. One row per manual invocation, including retries
-- with a new request ID. The student manuscript tables are never read or changed.
create table public.writing_coach_evaluations (
  id uuid primary key,
  admin_id uuid not null references auth.users(id) on delete cascade,
  sample_id text not null check (sample_id ~ '^[AB](0[1-9]|1[0-9]|2[0-8])$'),
  snapshot jsonb not null check (
    (jsonb_typeof(snapshot) = 'object' and snapshot ->> 'id' = sample_id
     and length(snapshot ->> 'version') > 0) is true
  ),
  model text not null,
  created_at timestamptz not null default clock_timestamp(),
  status text not null default 'pending' check (status in ('pending','ok','fallback')),
  elapsed_ms integer check (elapsed_ms >= 0),
  feedback jsonb,
  failure text check (failure in (
    'unconfigured','daily_limit','rate_limit','timeout','provider',
    'invalid_output','rejected','network','interrupted'
  )),
  review jsonb,
  reviewed_at timestamptz,
  revision integer not null default 0 check (revision >= 0),
  constraint writing_coach_result_state check ((
    (status = 'pending' and elapsed_ms is null and feedback is null and failure is null) or
    (status = 'ok' and elapsed_ms is not null and jsonb_typeof(feedback) = 'object' and failure is null) or
    (status = 'fallback' and elapsed_ms is not null and feedback is null and failure is not null)
  ) is true),
  constraint writing_coach_review_state check ((
    (review is null and reviewed_at is null and revision = 0) or
    (status = 'ok' and reviewed_at is not null and revision > 0
      and jsonb_typeof(review -> 'checks') = 'object'
      and jsonb_typeof(review -> 'note') = 'string'
      and length(review ->> 'note') <= 500)
  ) is true)
);

create index writing_coach_admin_sample_history
  on public.writing_coach_evaluations (admin_id, sample_id, created_at desc, id desc);
alter table public.writing_coach_evaluations enable row level security;
revoke all on public.writing_coach_evaluations from public, anon, authenticated, service_role;
grant select, insert on public.writing_coach_evaluations to service_role;
grant update (status, elapsed_ms, feedback, failure, review, reviewed_at, revision)
  on public.writing_coach_evaluations to service_role;

-- Read only one result per case on initial load, even after many retests.
create view public.writing_coach_latest with (security_invoker = true) as
select distinct on (admin_id, sample_id)
  admin_id, sample_id, id, snapshot, model, created_at, status, elapsed_ms,
  feedback, failure, review, reviewed_at, revision
from public.writing_coach_evaluations
order by admin_id, sample_id, created_at desc, id desc;

revoke all on public.writing_coach_latest from public, anon, authenticated, service_role;
grant select on public.writing_coach_latest to service_role;
