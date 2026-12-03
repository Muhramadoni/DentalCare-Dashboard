# System Architecture Document: IN DENTAL CARE Admin Dashboard

## 1. Ringkasan Arsitektur (Architecture Summary)

Arsitektur sistem **IN DENTAL CARE Admin Dashboard** dirancang menggunakan pendekatan **Modular Client-Server Architecture** yang memisahkan *Frontend* (**Single Page Application** berbasis **React 19 + Vite 8 + Tailwind CSS v4**) dan *Backend* (**RESTful API** berbasis **Node.js & Express.js** di bawah namespace `/api/v1`).

Seluruh data transaksional dan master tersimpan terpusat pada basis data relasional **PostgreSQL** (`indentalcare_db`) yang diakses melalui **Prisma ORM** menggunakan pola *singleton client*. Sistem keamanan menerapkan autentikasi **JWT (`HS256`)**, hashing kata sandi **`bcryptjs`**, HTTP security headers (**Helmet**), kebijakan **CORS** berbasis daftar origin yang diizinkan, **Rate Limiting** (`express-rate-limit`), serta **XSS Input Sanitization** pada catatan klinis EMR. Analitik **Tren Pelayanan Medis** dan **Riwayat Aktivitas Harian** (*in-memory*, reset otomatis setiap pukul `00:00`) terintegrasi langsung di backend dan ditampilkan real-time pada dashboard, sementara ekspor laporan EMR format Excel (`.xlsx`) diproses secara *client-side* melalui *lazy-loaded* **`xlsx-js-style`**.

```mermaid
flowchart LR
    User["Admin Klinik (Browser)"] -->|"SPA (React 19 + Vite 8)"| FE["Frontend Client<br/>Port 5173<br/>(fetch + sessionStorage)"]
    FE -->|"REST API JSON + Bearer JWT<br/>http://localhost:5000/api/v1/*"| API["Express.js Backend<br/>Port 5000<br/>(Helmet, CORS, Rate Limiter)"]
    API -->|"In-Memory Daily Log<br/>(Reset 00:00)"| Logger["activity-logger.js"]
    API -->|"Prisma ORM (Singleton)"| DB[("PostgreSQL<br/>indentalcare_db<br/>5 Tabel Utama")]
    FE -->|"Dynamic Import"| Excel["xlsx-js-style<br/>(Ekspor Laporan .xlsx)"]
```

---

## 2. Tech Stack

* **Frontend:**
  * **Framework & Build Tool:** React `^19.3.1` (SPA dengan `React.lazy` & `Suspense`), Vite `^8.3.6` (`@vitejs/plugin-react` `^6.1.2`)
  * **Styling:** Tailwind CSS `^4.3.5` (`@tailwindcss/vite`)
  * **HTTP & State Management:** Native `fetch` API terpusat di `src/utils/api.js`, state lokal React (`useState`, `useEffect`, `useCallback`, `useMemo`), dan persistensi sesi di `sessionStorage` (`src/utils/auth.js`)
  * **Icons & Ekspor Laporan:** Custom SVG icons (`src/components/icon.jsx`), `react-icons` `^5.7.0`, serta `xlsx-js-style` `^1.2.0` & `xlsx` `^0.18.5` untuk unduh laporan EMR berformat Excel (`.xlsx`)
  * **Linting:** ESLint `^10.14.0` dengan `eslint-plugin-react-hooks` & `eslint-plugin-react-refresh`

* **Backend:**
  * **Runtime & Framework:** Node.js & Express.js `^4.21.1` (`PORT=5000`)
  * **Keamanan & Autentikasi:** `bcryptjs` `^2.4.3`, `jsonwebtoken` `^9.0.2` (HS256, masa berlaku default `24h`), `helmet` `^8.0.0`, `cors` `^2.8.5`, `express-rate-limit` `^7.4.1`, `dotenv` `^16.4.5`, serta utilitas sanitasi XSS `backend/utils/sanitizer.js`
  * **Pencatatan Aktivitas Harian:** `backend/utils/activity-logger.js` (*in-memory* array, maksimal 50 log harian, otomatis reset pada pergantian tanggal pukul `00:00`)

* **Database & ORM:**
  * **Relational Database:** PostgreSQL (`indentalcare_db`, mengelola 5 tabel: `user`, `dokter`, `pasien`, `reservasi`, dan `rekam_medis`)
  * **ORM:** Prisma ORM (`@prisma/client` & `prisma` `^5.22.0`) dengan singleton instance (`backend/config/prisma.js`), Prisma Migrate, dan seeder admin (`backend/prisma/seed.js`)

* **API Testing & Dokumentasi:**
  * **Postman Collection:** `backend/postman/IN_DENTAL_CARE_API.postman_collection.json`, environment JSON, dan generator skrip Python (`backend/postman/generate_postman.py`)

---

## 3. Struktur Folder (Project Directory Structure)

Struktur direktori aktual pada repositori `DentalCare-Dashboard/` memisahkan aplikasi frontend, backend API, serta dokumen panduan proyek:

```
DentalCare-Dashboard/
├── frontend/
│   ├── public/
│   │   ├── favicon.svg
│   │   └── icons.svg
│   ├── src/
│   │   ├── assets/
│   │   │   └── image/              # Aset gambar (doctor.png, logo-indentalcare.png, dll.)
│   │   ├── components/
│   │   │   ├── ConfirmModal.jsx    # Modal konfirmasi aksi (simpan, update, hapus, logout)
│   │   │   ├── EmptyState.jsx      # Komponen tampilan state kosong
│   │   │   ├── PageHeader.jsx      # Header halaman, tanggal hari ini, profil admin & dropdown logout
│   │   │   ├── icon.jsx            # Kumpulan komponen ikon SVG modular
│   │   │   ├── modals.jsx          # ReservationModal (incl. Dokter Pengganti) & DoctorModal
│   │   │   ├── pagination.jsx      # Komponen navigasi halaman tabel
│   │   │   └── sidebar.jsx         # Navigasi kiri SPA (Ringkasan, Reservasi, Dokter, EMR)
│   │   ├── pages/
│   │   │   ├── login.jsx           # Halaman login admin
│   │   │   ├── dashboard.jsx       # Ringkasan Utama, Stat Cards, Grafik Tren EMR & Riwayat Aktivitas
│   │   │   ├── reservasi.jsx       # Kelola Reservasi (search, filter status, CRUD, pagination)
│   │   │   ├── dokter.jsx          # Kelola Dokter & Jadwal Praktik Cabang Muchtar (status real-time)
│   │   │   └── EMR.jsx             # Input/Edit in-place EMR, Multi-filter & Ekspor Excel (.xlsx)
│   │   ├── utils/
│   │   │   ├── api.js              # Definisi BASE_URL & seluruh endpoint /api/v1/*
│   │   │   ├── auth.js             # Helper sessionStorage (auth_token, user_email, active_page)
│   │   │   ├── date.js             # Konversi format tanggal (YYYY-MM-DD <-> DD-MM-YYYY)
│   │   │   └── doctorStatus.js     # Kalkulasi status real-time dokter & cek jadwal hari praktik
│   │   ├── App.jsx                 # Root SPA controller (lazy loading halaman & manajemen auth state)
│   │   ├── index.css               # Konfigurasi Tailwind CSS v4 & animasi kustom
│   │   └── main.jsx                # Entry point ReactDOM
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   └── vite.config.js              # Konfigurasi alias (@, src) & manualChunks (vendor-react)
├── backend/
│   ├── config/
│   │   └── prisma.js               # Singleton PrismaClient instance
│   ├── controllers/
│   │   ├── auth-controller.js      # Login, logout, dan refresh token JWT
│   │   ├── dashboard-controller.js # Agregasi ringkasan harian, tren EMR, & dokter aktif real-time
│   │   ├── dokter-controller.js    # CRUD dokter & jadwal_json + pembersihan orphan pasien
│   │   ├── reservasi-controller.js # CRUD reservasi + daftar dokter + aturan hapus pasien/EMR
│   │   └── rekam-medis-controller.js # CRUD EMR + patients autocomplete + sanitasi XSS
│   ├── middleware/
│   │   ├── auth.js                 # Verifikasi JWT (authenticateToken)
│   │   ├── errorHandler.js         # Global errorHandler & 404 notFoundHandler
│   │   └── rateLimiter.js          # loginRateLimiter (5 req/15m) & globalRateLimiter (100 req/1m)
│   ├── postman/
│   │   ├── IN_DENTAL_CARE_API.postman_collection.json
│   │   ├── IN_DENTAL_CARE.postman_environment.json
│   │   └── generate_postman.py
│   ├── prisma/
│   │   ├── migrations/             # Riwayat migrasi SQL Prisma
│   │   ├── schema.prisma           # Definisi 5 model Prisma (User, Dokter, Pasien, Reservasi, RekamMedis)
│   │   └── seed.js                 # Seeder akun Admin berbasis ADMIN_EMAIL & ADMIN_PASSWORD (.env)
│   ├── routes/
│   │   ├── auth-routes.js          # /api/v1/auth
│   │   ├── dashboard-routes.js     # /api/v1/dashboard
│   │   ├── dokter-routes.js        # /api/v1/dokter
│   │   ├── reservasi-routes.js     # /api/v1/reservasi
│   │   └── rekam-medis-routes.js   # /api/v1/rekam-medis
│   ├── utils/
│   │   ├── activity-logger.js      # Pencatatan log aktivitas harian in-memory (reset jam 00:00)
│   │   └── sanitizer.js            # Pembersihan teks bebas anti-XSS (sanitizeText)
│   ├── .env.example
│   ├── package.json
│   └── server.js                   # Entry point Express app, middleware keamanan & routing /api/v1
├── panduan/                        # Dokumentasi teknis, PRD, desain, keamanan, & basis data
└── README.md
```

---

## 4. Alur Sistem & Titik Akhir API (System Flow & Endpoints)

Seluruh komunikasi API berjalan melalui base URL `http://localhost:5000/api/v1` (ditambah `GET /health` untuk pengecekan status server):

1. **Autentikasi & Manajemen Sesi (`/api/v1/auth`):**
   * `POST /api/v1/auth/login` dilindungi `loginRateLimiter` (maks. 5 percobaan gagal per 15 menit per IP). Server memeriksa email di tabel `user`, mencocokkan hash `bcryptjs`, dan menerbitkan JWT (`id`, `email`, masa berlaku default `24h`).
   * Frontend menyimpan `auth_token`, `user_email`, dan `active_page` di `sessionStorage`. Setiap request API mengirim header `Authorization: Bearer <token>`.
   * `POST /api/v1/auth/logout` dan `POST /api/v1/auth/refresh` (sliding session) dilindungi `globalRateLimiter` dan `authenticateToken`.

2. **Ringkasan Operasional & Tren EMR (`/api/v1/dashboard/summary`):**
   * Endpoint menjalankan query paralel (`Promise.all`) ke PostgreSQL untuk menghitung total reservasi hari ini, breakdown status `Appointment` dan `Reschedule` hari ini, total dokter, daftar dokter aktif untuk pengecekan jam praktik real-time hari ini, 15 reservasi terbaru, dan agregasi data `rekam_medis` untuk grafik **Tren Pelayanan Medis** (`diagnosa`, `regio`, `tindakan`).
   * Mengembalikan `riwayatAktivitas` hari ini dari `activity-logger.js`.
   * Frontend (`dashboard.jsx`) menyinkronkan data juga saat tab kembali fokus (`focus` / `visibilitychange`) serta melakukan polling berkala setiap **8 detik**.

3. **Manajemen Dokter (`/api/v1/dokter`):**
   * `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` seluruhnya dilindungi `authenticateToken`.
   * Menyimpan jadwal praktik 7 hari (`Senin`–`Minggu`) pada kolom `jadwal_json` (saat ini berfokus pada **Cabang Muchtar**) serta validasi anti-duplikasi nama dokter (`409 DUPLICATE_DATA`).
   * Status dokter (`Aktif` / `Tidak Aktif`) dievaluasi secara real-time berdasarkan hari ini dan apakah waktu saat ini belum melewati jam selesai praktik.

4. **Manajemen Reservasi (`/api/v1/reservasi`):**
   * `GET /doctors`, `GET /`, `POST /`, `PUT /:id`, `DELETE /:id` seluruhnya dilindungi `authenticateToken`.
   * Saat membuat atau mengedit reservasi, frontend memfilter daftar dokter agar hanya menampilkan dokter `Aktif` yang memiliki jadwal pada hari tanggal kunjungan tersebut, serta menyediakan opsi **Dokter Pengganti** pada mode edit.
   * Saat `POST`/`PUT`, backend otomatis mencari atau membuat entri di tabel `pasien` (case-insensitive) dan menolak duplikasi kombinasi pasien + dokter + tanggal + waktu (`409 DUPLICATE_DATA`).
   * Saat `DELETE /:id`, jika pasien belum pernah memiliki catatan `rekam_medis` dan tidak memiliki reservasi lain, profil `pasien` ikut dihapus agar tidak muncul sebagai kandidat pasien baru di form EMR; jika sudah memiliki EMR, data `pasien` dan EMR tetap dipertahankan.

5. **Rekam Medis Elektronik / EMR (`/api/v1/rekam-medis`):**
   * `GET /patients`, `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `DELETE /:id` dilindungi `globalRateLimiter` dan `authenticateToken`.
   * Endpoint `/patients` mengembalikan pasien yang memiliki jadwal reservasi beserta tanggal reservasi dan dokter terakhir untuk auto-fill di form EMR, sekaligus menandai status `isRescheduled`.
   * Pada `POST` dan `PUT`, seluruh field teks bebas (`regio`, `anamnesa`, `tindakan`, `resep`, `terapi`) dibersihkan dengan `sanitizeText()` dari `sanitizer.js`, divalidasi anti-duplikasi, dan pasien yang reservasi terakhirnya berstatus `Reschedule` ditolak (`400 VALIDATION_ERROR`).

---

## 5. Basis Data & Skema Relasional (Database)

Seluruh rancangan skema relasional tabel, Entity Relationship Diagram (ERD), kamus data, konfigurasi Prisma, serta skrip DDL SQL lengkap dikelola terpusat pada:

**[database.md](file:///c:/Users/ASUS/OneDrive/Documents/GitHub/DentalCare-Dashboard/panduan/database.md)**

Ringkasan **5 tabel utama** yang dikelola pada basis data PostgreSQL (`backend/prisma/schema.prisma`):
* **`user`:** Akun login admin (`id`, `email`, `password_hash`, `created_at`).
* **`dokter`:** Master data dokter, cabang praktik default `Muchtar`, konfigurasi jadwal fleksibel (`jadwal_json`), dan `status` (`Aktif`).
* **`pasien`:** Master nama pasien (`id`, `nama`, `created_at`).
* **`reservasi`:** Jadwal janji temu pasien dengan dokter (`pasien_id`, `dokter_id`, `tanggal_kunjungan`, `waktu_kunjungan`, `status`: `Appointment` / `Reschedule`), dilengkapi indeks `idx_reservasi_tanggal_kunjungan` dan `onDelete: Cascade`.
* **`rekam_medis`:** Catatan medis elektronik / EMR (`pasien_id`, `dokter_id`, `tanggal_pemeriksaan`, `regio`, `anamnesa`, `tindakan`, `resep`, `terapi`), dilengkapi indeks `idx_rekam_medis_pasien` dan `onDelete: Cascade`.

---

## 6. Keamanan, Skalabilitas & Performa

* **Security Layers:** Menggunakan `helmet()` untuk HTTP headers, `cors()` dengan whitelist `ALLOWED_ORIGINS`, `loginRateLimiter` (5x gagal/15 menit), `globalRateLimiter` (100 req/menit), parameterized query melalui Prisma ORM, dan `sanitizeText()` untuk mitigasi XSS.
* **Database Connection & Query Optimization:** Singleton `PrismaClient` di `backend/config/prisma.js`, eksekusi query paralel dengan `Promise.all` di `dashboard-controller.js`, indeks pada `tanggal_kunjungan` dan `pasien_id`, serta pembersihan *orphan record* pada tabel `pasien`.
* **Frontend Performance:** Code splitting per halaman menggunakan `React.lazy` & `Suspense` di `App.jsx`, pemisahan chunk `vendor-react` pada `vite.config.js`, serta dynamic `import('xlsx-js-style')` hanya saat ekspor Excel dipicu pengguna.

---

## 7. Feature Considerations & Future Roadmap

* **v1.0 (Current Implemented Scope):** Full-stack React 19 + Express.js + PostgreSQL/Prisma admin dashboard, autentikasi JWT + `bcryptjs`, Ringkasan Operasional real-time (Stat Cards, Grafik Batang Tren EMR, Log Aktivitas harian *in-memory*, ringkasan reservasi), Kelola Reservasi + Dokter Pengganti, Kelola Dokter Cabang Muchtar dengan status praktik real-time, serta EMR lengkap dengan sanitasi XSS, anti-duplikasi, dan ekspor Excel (`.xlsx`).
* **v1.1+ (Future Roadmap):**
  * Multi-role RBAC dan portal mandiri (Admin, Dokter, Pemilik Klinik, dan Pasien) beserta tabel `audit_logs` persisten di PostgreSQL.
  * Ekspansi manajemen multi-cabang dinamis di antarmuka frontend.
  * Integrasi WhatsApp Gateway API otomatis untuk konfirmasi dan pengingat jadwal pasien.
  * Ekspor laporan klinis tambahan format PDF langsung dari dashboard.
