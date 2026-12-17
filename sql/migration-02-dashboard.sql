-- Apply once after migration 01. Invalid cross-owner references abort the transaction.
begin;

alter table public.folders
  add column purge_pending boolean not null default false,
  add constraint folders_owner_key unique (user_id, id),
  drop constraint folders_parent_id_fkey,
  add foreign key (user_id, parent_id) references public.folders(user_id, id);
alter table public.files
  add column purge_pending boolean not null default false,
  drop constraint files_folder_id_fkey,
  add foreign key (user_id, folder_id) references public.folders(user_id, id);

-- A stale tab must not move or upload content into a tree being removed.
create function public.check_active_destination() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  destination uuid;
begin
  if tg_table_name = 'files' then
    destination := new.folder_id;
    if tg_op = 'UPDATE' and destination is not distinct from old.folder_id then return new; end if;
  else
    destination := new.parent_id;
    if tg_op = 'UPDATE' and destination is not distinct from old.parent_id then return new; end if;
  end if;
  if destination is not null then
    perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
    if not exists (select from public.folders where id = destination and user_id = new.user_id
                   and not is_deleted and not purge_pending) then
      raise exception 'Destination folder unavailable';
    end if;
  end if;
  return new;
end;
$$;
create trigger check_file_destination before insert or update of folder_id on public.files
  for each row execute function public.check_active_destination();
create trigger check_folder_destination before insert or update of parent_id on public.folders
  for each row execute function public.check_active_destination();

create policy "Star owned files only" on public.starred_files as restrictive for insert
  to authenticated with check (exists (
    select from public.files f where f.id = file_id and f.user_id = auth.uid() and not f.is_deleted
  ));

-- A failed Storage operation must not leave a restorable but unreadable file.
create policy "Freeze pending files" on public.files as restrictive for update
  to authenticated using (not purge_pending) with check (user_id = auth.uid());
create policy "Freeze pending folders" on public.folders as restrictive for update
  to authenticated using (not purge_pending) with check (user_id = auth.uid());

-- Read only the configured private bucket limit, not the bucket catalog.
create function public.upload_limit_bytes() returns bigint
language sql stable security definer set search_path = '' as $$
  select file_size_limit from storage.buckets
  where id = 'user-files' and not public and auth.uid() is not null;
$$;

-- Verify physical metadata independently of Storage SELECT visibility.
create function public.check_storage_removal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and (
    old.user_id <> auth.uid() or not old.purge_pending or
    exists (select 1 from storage.objects where bucket_id = 'user-files' and name = old.file_path)
  ) then
    raise exception 'Storage removal not confirmed';
  end if;
  return old;
end;
$$;
create trigger check_storage_removal before delete on public.files
  for each row execute function public.check_storage_removal();

-- Each call runs under the caller's RLS. Finish is atomic even for nested folders.
create function public.change_trash(item_kind text, item_id uuid, operation text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  folder_ids uuid[] := '{}';
  file_ids uuid[] := '{}';
  parent uuid;
  deleted boolean;
  stamp timestamptz := now();
  paths jsonb;
  affected integer;
begin
  if owner_id is null or operation is null or operation not in ('trash','restore','prepare','finish') then
    raise exception 'Invalid request';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text, 0));
  if item_kind = 'folder' then
    select f.is_deleted, f.parent_id into deleted, parent from public.folders f
      where f.user_id = owner_id and f.id = item_id;
    with recursive tree(id) as (
      select item_id
      union
      select f.id from public.folders f join tree t on f.parent_id = t.id
        where f.user_id = owner_id
    ) select array_agg(id) into folder_ids from tree;
    select coalesce(array_agg(id), '{}') into file_ids from public.files
      where user_id = owner_id and folder_id = any(folder_ids);
  elsif item_kind = 'file' then
    select f.is_deleted, f.folder_id into deleted, parent from public.files f
      where f.user_id = owner_id and f.id = item_id;
    file_ids := array[item_id];
  end if;
  if deleted is null or deleted <> (operation <> 'trash') then
    raise exception 'Item missing or state changed';
  end if;

  if operation in ('trash','restore') then
    if exists (select from public.files where user_id = owner_id and id = any(file_ids) and purge_pending)
      or exists (select from public.folders where user_id = owner_id and id = any(folder_ids) and purge_pending) then
      raise exception 'Permanent deletion in progress';
    end if;
    if operation = 'restore' then
      stamp := null;
      if exists (select from public.folders where user_id = owner_id and id = parent and is_deleted) then
        parent := null;
      end if;
    end if;
    update public.folders set is_deleted = (operation = 'trash'), deleted_at = stamp,
      parent_id = case when id = item_id and item_kind = 'folder' then parent else parent_id end
      where user_id = owner_id and id = any(folder_ids);
    get diagnostics affected = row_count;
    if affected <> cardinality(folder_ids) then raise exception 'Folder update incomplete'; end if;
    update public.files set is_deleted = (operation = 'trash'), deleted_at = stamp,
      folder_id = case when id = item_id and item_kind = 'file' then parent else folder_id end
      where user_id = owner_id and id = any(file_ids);
    get diagnostics affected = row_count;
    if affected <> cardinality(file_ids) then raise exception 'File update incomplete'; end if;
  elsif operation = 'prepare' then
    update public.folders set purge_pending = true, is_deleted = true, deleted_at = coalesce(deleted_at, stamp)
      where user_id = owner_id and id = any(folder_ids) and not purge_pending;
    update public.files set purge_pending = true, is_deleted = true, deleted_at = coalesce(deleted_at, stamp)
      where user_id = owner_id and id = any(file_ids) and not purge_pending;
    select coalesce(jsonb_agg(file_path), '[]') into paths from public.files
      where user_id = owner_id and id = any(file_ids) and purge_pending
        and file_path like owner_id::text || '/%';
    if jsonb_array_length(paths) <> cardinality(file_ids) then raise exception 'Invalid file path'; end if;
    return paths;
  else
    delete from public.files where user_id = owner_id and id = any(file_ids) and purge_pending;
    get diagnostics affected = row_count;
    if affected <> cardinality(file_ids) then raise exception 'File deletion incomplete'; end if;
    delete from public.folders where user_id = owner_id and id = any(folder_ids) and purge_pending;
    get diagnostics affected = row_count;
    if affected <> cardinality(folder_ids) then raise exception 'Folder deletion incomplete'; end if;
  end if;
  return 'true'::jsonb;
end;
$$;

revoke all on function public.check_storage_removal() from public, anon, authenticated;
revoke all on function public.upload_limit_bytes(), public.change_trash(text,uuid,text) from public, anon;
grant execute on function public.upload_limit_bytes(), public.change_trash(text,uuid,text) to authenticated;
commit;
