-- Drafts stay on the existing service-only reservation. Neither progress nor grading
-- observes a draft. A late save must still match cells IS NULL and its base version.
alter table public.chinese_special_attempts
  add column writing_draft jsonb,
  add constraint chinese_special_unsubmitted_draft check (
    writing_draft is null or (
      cells is null and jsonb_typeof(writing_draft) = 'object'
      and writing_draft ? 'version' and jsonb_typeof(writing_draft -> 'version') = 'string'
      and writing_draft ? 'cells' and jsonb_typeof(writing_draft -> 'cells') = 'array'
    )
  ) not valid;

create function private.clear_chinese_special_draft()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.writing_draft := null;
  return new;
end;
$$;
revoke all on function private.clear_chinese_special_draft() from public, anon, authenticated;

create trigger clear_chinese_special_draft
  before update of cells on public.chinese_special_attempts
  for each row when (new.cells is not null and old.writing_draft is not null)
  execute function private.clear_chinese_special_draft();

alter table public.chinese_special_attempts validate constraint chinese_special_unsubmitted_draft;
