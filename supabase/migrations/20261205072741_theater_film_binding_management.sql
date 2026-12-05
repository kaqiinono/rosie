alter table public.theater_films
  add column archived_at timestamptz,
  add constraint theater_films_archived_unpublished check (archived_at is null or not published);

create unique index theater_films_active_video
  on public.theater_films(account_id, account_generation, video_file_id)
  where archived_at is null and directory_id is not null;

drop index public.theater_films_video;

create function public.guard_theater_film_rebind() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if exists (
    select 1 from public.theater_subtitle_revision_batches
    where film_id = old.id and synced_at is null
  ) then
    raise exception 'theater_rebind_pending_subtitles';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_theater_film_rebind() from public, anon, authenticated;
grant execute on function public.guard_theater_film_rebind() to service_role;

-- Video rebinds set video_file_id even if the same Baidu file moved to a new directory.
create trigger theater_films_rebind_guard before update of video_file_id on public.theater_films
for each row execute function public.guard_theater_film_rebind();

-- Serialize subtitle edits with changes to the film binding and publication state.
create function public.save_theater_subtitle_revision_changes(
  p_film_id uuid, p_film_revision uuid, p_batch_id uuid, p_batch_version uuid, p_changes jsonb
) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_batch_id is not null then
    perform 1 from public.theater_subtitle_revision_batches
      where id = p_batch_id and film_id = p_film_id and version = p_batch_version
        and synced_at is null and upload_plan is null
        and (lease_until is null or lease_until <= pg_catalog.clock_timestamp())
      for update;
    if not found then return false; end if;
  end if;

  perform 1 from public.theater_films
    where id = p_film_id and revision = p_film_revision and published
      and archived_at is null and directory_id is not null
    for update;
  if not found then return false; end if;

  if p_batch_id is null then
    insert into public.theater_subtitle_revision_batches (film_id, changes)
    values (p_film_id, p_changes) on conflict (film_id) where synced_at is null do nothing;
  else
    update public.theater_subtitle_revision_batches
      set changes = p_changes, version = pg_catalog.gen_random_uuid()
      where id = p_batch_id;
  end if;
  return found;
end;
$$;

revoke all on function public.save_theater_subtitle_revision_changes(uuid, uuid, uuid, uuid, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.save_theater_subtitle_revision_changes(uuid, uuid, uuid, uuid, jsonb) to service_role;
