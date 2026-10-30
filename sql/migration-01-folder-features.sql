-- Migration 1: Tambah field untuk folder features, trash, starred, dan recent
-- Jalankan SQL ini di Supabase Dashboard > SQL Editor setelah setup.sql

-- Tambah field ke tabel files untuk trash dan starred
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS is_deleted boolean default false;
ALTER TABLE public.files ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- Tambah field ke tabel folders untuk trash
ALTER TABLE public.folders ADD COLUMN IF NOT EXISTS is_deleted boolean default false;
ALTER TABLE public.folders ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- Buat tabel untuk starred files
CREATE TABLE IF NOT EXISTS public.starred_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  file_id uuid not null references public.files(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(user_id, file_id)
);

-- Buat tabel untuk recently opened files
CREATE TABLE IF NOT EXISTS public.recently_opened (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  file_id uuid not null references public.files(id) on delete cascade,
  opened_at timestamptz not null default now()
);

-- Enable RLS pada tabel baru
ALTER TABLE public.starred_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recently_opened ENABLE ROW LEVEL SECURITY;

-- Policy untuk starred_files
CREATE POLICY "Users manage own starred" ON public.starred_files FOR ALL TO authenticated 
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Policy untuk recently_opened
CREATE POLICY "Users manage own recently opened" ON public.recently_opened FOR ALL TO authenticated 
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Buat index untuk query yang sering digunakan
CREATE INDEX IF NOT EXISTS idx_files_user_folder ON public.files(user_id, folder_id) WHERE NOT is_deleted;
CREATE INDEX IF NOT EXISTS idx_files_user_deleted ON public.files(user_id, is_deleted);
CREATE INDEX IF NOT EXISTS idx_folders_user_parent ON public.folders(user_id, parent_id) WHERE NOT is_deleted;
CREATE INDEX IF NOT EXISTS idx_starred_user ON public.starred_files(user_id);
CREATE INDEX IF NOT EXISTS idx_recently_opened_user ON public.recently_opened(user_id);
