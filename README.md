# CloudSpace — starter project

CloudSpace adalah starter aplikasi penyimpanan file berbasis HTML, CSS, Vanilla JS, dan Supabase.

## Fitur pada starter
- Register, login, logout
- Forgot password dan reset password (perlu konfigurasi email Supabase)
- Dashboard responsif
- Upload multi-file (maks. 50 MB/file)
- Download melalui signed URL (bucket private)
- Hapus file
- Cari dan urutkan file
- Statistik file/folder/storage (folder CRUD belum diaktifkan pada starter ini)

## 1. Buat proyek Supabase
1. Buat project di https://supabase.com/dashboard
2. Buka Project Settings > API.
3. Salin Project URL dan Publishable key (atau anon key legacy).
4. Isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` di `js/supabase.js`.
5. Buka SQL Editor, jalankan seluruh isi `sql/setup.sql`.

Jangan pernah menaruh `service_role` / secret key di frontend.

## 2. Auth URL settings
Di Authentication > URL Configuration:
- Site URL: URL development kamu atau URL Vercel.
- Redirect URLs: tambahkan `http://localhost:5500/**` dan URL production, misalnya `https://nama-project.vercel.app/**`.
- Untuk email reset, redirect URL yang dipakai adalah `/reset-password.html`.

Untuk pengujian lokal, jalankan server statis (contoh VS Code Live Server) di port 5500. Jangan membuka HTML dengan `file://`.

## 3. Email
Supabase built-in email service memiliki pembatasan untuk pengujian. Untuk pengguna publik, atur SMTP provider sendiri di Authentication > SMTP Settings. Aktifkan email confirmation sesuai kebutuhan.

## 4. Jalankan lokal
Buka folder ini di VS Code, pasang Live Server, lalu klik kanan `index.html` > Open with Live Server.

## 5. Deploy ke Vercel
1. Push folder project ke repository GitHub.
2. Import repository di https://vercel.com/new.
3. Framework preset: Other.
4. Build command dan output directory bisa dikosongkan/default untuk static site.
5. Deploy, lalu masukkan URL Vercel ke Supabase Auth URL Configuration.

## Catatan keamanan dan keterbatasan
- Bucket `user-files` private. File diunduh memakai signed URL singkat.
- RLS memisahkan metadata antar-user; Storage policies membatasi path berdasarkan UUID user.
- Jangan menonaktifkan RLS.
- Ini starter tahap awal: sebelum dibuka ke publik, tambahkan rate limiting/anti-abuse, validasi tipe file, kebijakan kuota per pengguna, dan alur folder lengkap.
- Free plan Supabase saat ini mencakup 1 GB file storage, 500 MB database quota, 5 GB egress, dan proyek dapat dijeda setelah seminggu tidak aktif. Vercel Hobby gratis untuk proyek personal/nonkomersial; cek ketentuan terbaru sebelum peluncuran publik skala besar.
