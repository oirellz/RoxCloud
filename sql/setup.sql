-- Jalankan seluruh SQL ini di Supabase Dashboard > SQL Editor.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now()
);
create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  parent_id uuid references public.folders(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  folder_id uuid references public.folders(id) on delete set null,
  file_name text not null,
  file_path text not null unique,
  file_size bigint not null default 0,
  mime_type text,
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.folders enable row level security;
alter table public.files enable row level security;
create policy "Users read own profile" on public.profiles for select to authenticated using (auth.uid()=id);
create policy "Users update own profile" on public.profiles for update to authenticated using (auth.uid()=id) with check (auth.uid()=id);
create policy "Users manage own folders" on public.folders for all to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
create policy "Users manage own files" on public.files for all to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id,full_name) values(new.id,new.raw_user_meta_data->>'full_name');
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

-- Bucket private. Batas ukuran file 50 MB; sesuaikan bila perlu.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('user-files','user-files',false,52428800,null)
on conflict(id) do update set public=false,file_size_limit=52428800;
create policy "Users upload into own folder" on storage.objects for insert to authenticated
with check (bucket_id='user-files' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Users read own objects" on storage.objects for select to authenticated
using (bucket_id='user-files' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Users delete own objects" on storage.objects for delete to authenticated
using (bucket_id='user-files' and (storage.foldername(name))[1]=auth.uid()::text);
