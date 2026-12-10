# EduPKL — Talent Matching Berbasis User Profiling

Perancangan Sistem Talent Matching Berbasis User Profiling untuk Menyesuaikan
Kebutuhan Perusahaan — Studi Kasus: EduPKL SMKS Rajasa Surabaya. Proyek
Capstone Kelompok 8 Sistem Informasi Unesa: audit & rebuild sistem manajemen
PKL (Praktik Kerja Lapangan) yang sudah berjalan di SMKS Rajasa Surabaya,
ditambah fitur *talent matching* berbasis skor kecocokan (rule-based, bukan
AI/ML) antara siswa dan kebutuhan perusahaan.

**Status: LIVE** — sudah di-deploy dan dipakai, bukan lagi prototipe.

- Frontend: https://edupkl-rajasa.com
- Backend API: https://api.edupkl-rajasa.com
- Database: TiDB Cloud (MySQL-compatible)

## Match Score

```
MATCH_SCORE = 0.40 × Kompetensi + 0.20 × Pengalaman + 0.15 × Pendidikan/Jurusan
            + 0.15 × Bidang/Minat + 0.10 × Preferensi lainnya
```

Kategori kecocokan: 80–100% Sangat Sesuai · 65–79% Sesuai · 50–64% Cukup
Sesuai · <50% Kurang Sesuai. Sistem ini sebatas memberi rekomendasi/dukungan
keputusan — keputusan akhir penerimaan talenta tetap di tangan pihak
sekolah/perusahaan.

## Peran Pengguna

4 peran resmi: **Administrator, Petugas, Guru, Siswa** — masing-masing punya
akun demo sendiri yang tersedia di halaman login.

## Stack

**Frontend**
- React 19 + Vite
- Tailwind CSS v4
- React Router v7 (HashRouter)
- lucide-react (ikon)

**Backend**
- PHP plain (tanpa framework) + PDO
- MySQL/MariaDB-compatible — TiDB Cloud di produksi, XAMPP + MySQL untuk
  pengembangan lokal
- Autentikasi token custom (tabel `auth_tokens` + header
  `Authorization: Bearer <token>`) — bukan session/cookie, karena frontend
  SPA berjalan cross-origin dari backend

## Menjalankan secara lokal

Frontend:

```bash
npm install
npm run dev
```

Buka `http://localhost:5173`, lalu login memakai salah satu akun demo yang
tersedia di halaman login (satu akun per peran).

Backend (butuh PHP + MySQL/MariaDB, mis. lewat XAMPP):

1. Import `backend/database/schema.sql` ke database MySQL lokal (sudah
   termasuk seed 4 akun demo, satu per peran).
2. Arahkan document root Apache/PHP ke folder `backend/`.
3. Sesuaikan koneksi database di `backend/config/database.php` bila perlu
   (default sudah mengikuti setting XAMPP lokal: `root` tanpa password).

## Modul

- Siswa, Perusahaan (DU/DI), Kelompok Magang, Penempatan, Jurnal Harian
- Kompetensi siswa, Rekomendasi / Talent Matching (skor kecocokan)
- Manajemen Pengguna, Laporan & Sertifikat, Pengaturan

> Modul Absensi & Penilaian **tidak termasuk** dalam scope resmi sistem ini.

## Struktur folder penting

```
src/                         # Frontend (React)
  pages/                     # Landing, Login, Dashboard, Siswa, Perusahaan,
                              # KelompokMagang, Penempatan, Jurnal, Kompetensi,
                              # Recommendation, Laporan, User, Profil, Pengaturan
  context/                   # state management (DataContext, AuthContext, ThemeContext)
  layouts/DashboardLayout.jsx
backend/                     # Backend (PHP plain + PDO)
  database/schema.sql        # skema database (19 tabel)
  docs/erd_final.mmd, class_diagram_final.mmd
  config/database.php        # koneksi PDO (TiDB Cloud / MySQL lokal)
  core/                      # Router, Request, Response, Auth
  controllers/               # Auth, Student, Company, InternshipGroup,
                              # Placement, Journal, Competency, User, Matching
  routes/api.php
```

## Tim Pengembang

Capstone Kelompok 8 — Sistem Informasi Unesa

| Nama | Peran |
|---|---|
| Ahmad Fashich Azzuhri Ramadhani | Full-Stack Developer & Project Manager |
| Khusna Tsawabi Abdulloh | Product Development & System Analyst |
| Viona Amelia Putri | UI/UX Designer & Frontend Developer |
| Hadiid Yulian | Frontend Developer & Documentation |
| Rizky Mahdi Hutomo | UI/UX & Pengujian Sistem (QA) |
