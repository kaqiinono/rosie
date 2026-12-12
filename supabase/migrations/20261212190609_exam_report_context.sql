-- Keep historical attempts and review history on the server.
create index exam_attempt_results_keys on public.exam_attempts using gin ((state -> 'results'));
create index exam_attempt_owner_revision on public.exam_attempts (user_id, content_revision_id);
create index exam_attempt_owner_unfinished on public.exam_attempts (user_id, updated_at desc, id)
  where state @? '$.sections.* ? (@.status != "submitted")';
create index exam_reviews_owner_time on exams_private.exam_manual_reviews (user_id, reviewed_at);

create function public.read_exam_report_context(
  p_user uuid, p_since timestamptz, p_from timestamptz, p_until timestamptz,
  p_question_ids text[], p_family_ids text[], p_revision_ids text[]
) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  with prior as (
    select distinct q.id from unnest(p_question_ids) q(id)
    where exists (
      select 1 from public.exam_attempts a where a.user_id = p_user and a.updated_at < p_since
        and (a.state -> 'results') ? q.id
    )
  ), seen as (
    select distinct f.id from unnest(p_family_ids) f(id)
    where exists (
      select 1 from public.exam_material_exposures e where e.user_id = p_user and e.family_id = f.id
    )
  ), unfinished as not materialized (
    select id, updated_at from public.exam_attempts where user_id = p_user
      and state @? '$.sections.* ? (@.status != "submitted")'
  ), recent as (
    select id, updated_at from unfinished order by updated_at desc, id limit 3
  ), practice as (
    select a.content_revision_id as "revisionId", g.id as "groupId", max(a.updated_at) as "updatedAt"
    from public.exam_attempts a
    cross join lateral jsonb_array_elements_text(a.state -> 'groupIds') g(id)
    where a.user_id = p_user and a.content_revision_id = any(p_revision_ids)
    group by a.content_revision_id, g.id
  ), reviews as (
    select r.id, r.attempt_id as "attemptId", r.question_id as "questionId", r.reviewed_at as "reviewedAt",
      r.dimensions, r.comment, r.points, r.max_points as "maxPoints",
      not exists (
        select 1 from exams_private.exam_manual_reviews newer
        where newer.user_id = p_user and newer.attempt_id = r.attempt_id and newer.question_id = r.question_id
          and (newer.reviewed_at, newer.id) > (r.reviewed_at, r.id)
      ) as "current"
    from exams_private.exam_manual_reviews r
    join public.exam_attempts a on a.id = r.attempt_id and a.user_id = p_user
    join public.exam_content_revisions c on c.id = a.content_revision_id
    where r.user_id = p_user and r.reviewed_at between p_from and p_until
      and exists (
        select 1 from jsonb_array_elements(c.content -> 'groups') g
        cross join lateral jsonb_array_elements(g -> 'questions') q
        where q ->> 'id' = r.question_id and q #>> '{scoring,kind}' = 'manual'
          and a.state -> 'groupIds' ? (g ->> 'id')
          and a.state #>> array['sections',g ->> 'sectionId','status'] = 'submitted'
      )
  )
  select jsonb_build_object(
    'priorQuestions', array(select id from prior order by id),
    'seenFamilies', array(select id from seen order by id),
    'unfinishedCount', (select count(*) from unfinished),
    'recentUnfinished', array(select id from recent order by updated_at desc, id),
    'lastPractice', coalesce((select jsonb_agg(p) from practice p), '[]'::jsonb),
    'manualReviews', coalesce((select jsonb_agg(r order by r."reviewedAt" desc, r.id) from reviews r), '[]'::jsonb)
  );
$$;
revoke all on function public.read_exam_report_context(uuid,timestamptz,timestamptz,timestamptz,text[],text[],text[]) from public, anon, authenticated;
grant execute on function public.read_exam_report_context(uuid,timestamptz,timestamptz,timestamptz,text[],text[],text[]) to service_role;
