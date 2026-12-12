-- Reservations can predate answers by days. Existing submissions have no trustworthy timestamp.
alter table public.chinese_special_attempts add column submitted_at timestamptz;

create function private.record_special_submission_time() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.submitted_at := case when new.cells is not null then statement_timestamp() end;
  elsif old.cells is null and new.cells is not null and old.submitted_at is null then
    new.submitted_at := statement_timestamp();
  else
    new.submitted_at := old.submitted_at;
  end if;
  return new;
end
$$;
revoke all on function private.record_special_submission_time() from public, anon, authenticated;
create trigger record_special_submission_time before insert or update on public.chinese_special_attempts
  for each row execute function private.record_special_submission_time();

create function public.chinese_special_latest_submission(p_user uuid, p_book text, p_keys text[], p_pass text)
returns timestamptz language sql stable security invoker set search_path = '' as $$
  select max(submitted_at) from public.chinese_special_attempts
  where user_id = p_user and book = p_book and question_key = any(p_keys)
    and cells is not null and submitted_at is not null
    and ((p_pass is null and in_round) or question->>'scopePass' = p_pass)
$$;
revoke all on function public.chinese_special_latest_submission(uuid, text, text[], text) from public, anon, authenticated;
grant execute on function public.chinese_special_latest_submission(uuid, text, text[], text) to service_role;
