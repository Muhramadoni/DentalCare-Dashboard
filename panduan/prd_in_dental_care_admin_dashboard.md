# Product Requirements Document (PRD): IN DENTAL CARE Admin Dashboard

## SECTION 1 | Problem Statement

Klinik gigi seringkali masih menggunakan sistem pencatatan manual, spreadsheet terpisah, atau aplikasi chatting (WhatsApp) yang tercecer untuk mencatat reservasi pasien, mengatur jadwal praktik dokter, serta merekam Rekam Medis Elektronik (EMR). Akibatnya, reservasi pasien berisiko terlewat atau dobel, jadwal praktik dokter tidak terpantau secara real-time, dan riwayat rekam medis sulit dicari secara cepat saat dibutuhkan.

Solusi enterprise rumah sakit besar terlalu kompleks dan berat untuk operasional klinik gigi harian, sedangkan catatan manual atau spreadsheet tanpa validasi berisiko tinggi terhadap duplikasi data dan hilangnya riwayat klinis. **IN DENTAL CARE Admin Dashboard** hadir sebagai aplikasi web full-stack terpusat, ringan, dan terintegrasi mulai dari autentikasi admin, ringkasan operasional & tren pelayanan medis, manajemen reservasi, pengelolaan jadwal dokter, hingga pencatatan serta ekspor EMR.

**Data & Kebutuhan Pendukung:**
* **Operasional Reservasi (WA & Walk-in):** Staf admin membutuhkan pencatatan reservasi yang cepat dengan filter dokter otomatis sesuai hari praktik untuk mencegah kesalahan penjadwalan.
* **Efisiensi Pencarian & Pelaporan EMR:** Pencarian riwayat medis lintas pasien/dokter/tanggal serta pembuatan laporan rekam medis format Excel (`.xlsx`) harus dapat dilakukan dalam hitungan detik langsung dari dashboard.
* **Pemantauan Real-Time:** Admin dan manajemen klinik membutuhkan ringkasan harian (jumlah kunjungan hari ini, jumlah dokter yang sedang praktik saat ini, grafik tren diagnosa/regio/tindakan, serta log aktivitas harian).

---

## SECTION 2 | Goals

Produk ini dinyatakan berhasil apabila memenuhi target terukur berikut:

| ID | Tujuan | Metrik Kesuksesan |
| :--- | :--- | :--- |
| **G1** | Memusatkan manajemen reservasi | Admin dapat mencatat, mencari, memfilter, dan memperbarui reservasi dalam **<30 detik** tanpa duplikasi data. |
| **G2** | Mengurangi kesalahan jadwal dokter | **0 salah jadwal** pada pemesanan reservasi berkat filter otomatis dokter aktif sesuai hari kunjungan dan fitur **Dokter Pengganti** saat dokter berhalangan. |
| **G3** | Kecepatan rekap, pencarian, & ekspor EMR | Rekam medis baru tersimpan aman dengan validasi anti-duplikasi dan sanitasi XSS, serta riwayat EMR dapat dicari/difilter/diekspor ke Excel (`.xlsx`) dalam **<10 detik**. |
| **G4** | Performa antarmuka responsif | Perpindahan halaman SPA (lazy-loaded), pembukaan modal, dan respons API Express.js berjalan cepat (**<300ms** pada koneksi lokal standar). |

---

## SECTION 3 | Target Users / Personas

Pada rilis **v1.0**, aplikasi menggunakan sistem login tunggal untuk **Admin Klinik** sebagai operator utama dashboard, sementara dokter pemeriksa dan pemilik klinik menjadi pemangku kepentingan yang memanfaatkan output data klinis dan ringkasan operasional:

| Persona | Peran & Deskripsi | Kebutuhan Utama |
| :--- | :--- | :--- |
| **Persona 1: Admin Klinik (Operator Utama)** | Staf front office / pengelola operasional harian klinik (Cabang Muchtar). Mengelola reservasi pasien via WhatsApp maupun *walk-in*, memperbarui jadwal dokter, serta menginput/memperbarui dan mengekspor data EMR. | Antarmuka cepat dan terpusat: login aman, tambah/edit reservasi dengan filter jadwal dokter otomatis, kelola jadwal dokter 7 hari, input EMR dengan *autocomplete* pasien, serta pencarian & ekspor Excel. |
| **Persona 2: Dokter Gigi (Pemeriksa - Stakeholder)** | Tenaga medis profesional yang melakukan pemeriksaan gigi dan menentukan diagnosa (anamnesa), regio gigi, tindakan pelayanan, resep (PF), serta rencana terapi untuk dicatat ke dalam EMR. | Jadwal praktik harian tercatat akurat (status *Aktif/Tidak Aktif* otomatis sesuai jam praktik), dukungan mekanisme *Dokter Pengganti* pada reservasi, dan catatan EMR terstruktur rapi. |
| **Persona 3: Pemilik Klinik / Manajer (Stakeholder)** | Pengambil keputusan operasional dan bisnis klinik gigi. Memantau kinerja layanan klinik melalui halaman **Ringkasan Utama**. | Ringkasan jumlah reservasi hari ini (Appointment vs Reschedule), jumlah dokter praktik aktif hari ini secara real-time, grafik tren kasus EMR terbanyak, dan riwayat aktivitas harian. |

---

## SECTION 4 | User Stories

Diurutkan berdasarkan prioritas implementasi:

| ID | Pri | User Story |
| :--- | :--- | :--- |
| **US-1** | **P1** | Sebagai admin, saya ingin login aman menggunakan email dan password yang di-hash dengan `bcryptjs` pada backend Express.js & PostgreSQL serta dilindungi token JWT dan *rate limiter* agar akses dashboard terlindungi. |
| **US-2** | **P1** | Sebagai admin/manajemen klinik, saya ingin melihat ringkasan real-time di halaman **Ringkasan Utama** (total kunjungan hari ini, dokter praktik hari ini, grafik batang **Tren Pelayanan Medis**, **Riwayat Aktivitas** harian, dan tabel daftar reservasi terbaru) yang diperbarui otomatis. |
| **US-3** | **P1** | Sebagai admin, saya ingin mengelola reservasi pasien (tambah, cari nama, filter status `Appointment`/`Reschedule`, edit, pilih **Dokter Pengganti**, dan hapus dengan modal konfirmasi) melalui REST API `/api/v1/reservasi`, dengan daftar dokter yang otomatis menyesuaikan hari kunjungan. |
| **US-4** | **P1** | Sebagai admin, saya ingin mengelola data dokter (nama, spesialisasi) dan jadwal praktiknya per hari (`Senin`–`Minggu` beserta jam mulai & selesai pada **Cabang Muchtar**) yang tersimpan sebagai `jadwal_json` di PostgreSQL, serta melihat status `Aktif`/`Tidak Aktif` dokter secara real-time. |
| **US-5** | **P1** | Sebagai admin, saya ingin mencatat dan memperbarui Rekam Medis Elektronik (EMR) dengan *autocomplete* pasien dari reservasi aktif (auto-fill & kunci tanggal serta dokter), input `regio`, `anamnesa`, `tindakan`, `resep`, dan `terapi`, serta pemblokiran pasien berstatus `Reschedule`. |
| **US-6** | **P2** | Sebagai admin, saya ingin mencari riwayat EMR di seluruh kolom (pasien, dokter, diagnosa, tindakan, resep, terapi, regio, tanggal), memfilter berdasarkan rentang tanggal, pasien, atau dokter, serta mengunduh hasil filter ke file Excel (`.xlsx`). |
| **US-7** | **P2** | Sebagai manajemen klinik, saya ingin melihat visualisasi grafik batang **Tren Pelayanan Medis** pada dashboard berdasarkan kategori **Diagnosa**, **Regio (Gigi)** (termasuk pemecahan regio yang dipisah koma), dan **Tindakan** langsung dari data tabel `rekam_medis`. |

---

## SECTION 5 | Functional Requirements

Setiap kebutuhan dapat diuji secara independen pada sistem yang telah dibangun. Prioritas: **P1** (wajib rilis), **P2** (penting), **P3** (nice-to-have).

| ID | Kebutuhan | Pri | Implementasi Terkait |
| :--- | :--- | :--- | :--- |
| **FR-1** | **Autentikasi & Manajemen Sesi JWT:** Validasi email & password menggunakan `bcryptjs` terhadap tabel `user` di PostgreSQL, penerbitan JWT (`HS256`, default `24h`), proteksi endpoint via `authenticateToken`, endpoint `logout` & `refresh`, serta penyimpanan sesi di `sessionStorage` frontend (`auth_token`, `user_email`, `active_page`). | **P1** | `auth-controller.js`, `auth.js`, `login.jsx`, `utils/auth.js` |
| **FR-2** | **Navigasi SPA & Ringkasan Operasional:** Menu sidebar dinamis (lazy-loaded di React 19) untuk berpindah antar **Ringkasan Utama**, **Kelola Reservasi**, **Kelola Dokter**, dan **EMR**. Halaman Ringkasan Utama melakukan fetch data terbaru saat halaman dibuka dan auto-refresh saat tab/jendela aktif kembali untuk menampilkan stat cards, grafik tren EMR, log aktivitas harian (*in-memory*, reset tiap `00:00`), dan ringkasan reservasi. | **P1** | `App.jsx`, `sidebar.jsx`, `PageHeader.jsx`, `dashboard.jsx`, `dashboard-controller.js`, `activity-logger.js` |
| **FR-3** | **RESTful API Terstandarisasi (`/api/v1`):** Menyediakan endpoint CRUD untuk autentikasi (`/auth`), ringkasan dashboard (`/dashboard/summary`), reservasi (`/reservasi` & `/reservasi/doctors`), dokter (`/dokter`), dan rekam medis (`/rekam-medis` & `/rekam-medis/patients`) beserta endpoint `/health`. | **P1** | `server.js`, `backend/routes/*.js`, `backend/controllers/*.js` |
| **FR-4** | **Database Relasional PostgreSQL & Prisma ORM:** Penyimpanan terstruktur menggunakan **5 tabel utama** (`user`, `dokter`, `pasien`, `reservasi`, `rekam_medis`) dengan indeks pencarian, relasi foreign key (`onDelete: Cascade`), dan pencegahan *orphan record* pada tabel `pasien`. | **P1** | `backend/prisma/schema.prisma`, `backend/config/prisma.js`, `panduan/database.md` |
| **FR-5** | **Analitik Tren EMR & Ekspor Excel:** Agregasi frekuensi **Diagnosa**, **Regio (Gigi)**, dan **Tindakan** pada dashboard dengan grafik batang interaktif dan tooltip, serta fitur **Unduh Excel** (`.xlsx` berformat rapi dengan `xlsx-js-style`) pada halaman EMR sesuai filter aktif. | **P2** | `dashboard-controller.js`, `dashboard.jsx`, `EMR.jsx` |
| **FR-6** | **Modul Kelola Reservasi & Dokter:** Halaman Reservasi dengan pencarian nama, filter status (`Appointment`/`Reschedule`), pagination 5 data/halaman, filter dokter berjadwal sesuai hari tanggal kunjungan, fitur **Dokter Pengganti** saat edit, dan validasi anti-duplikasi. Halaman Dokter dengan grid 3 kolom, modal jadwal 7 hari Cabang Muchtar, status real-time `Aktif`/`Tidak Aktif`, dan anti-duplikasi nama dokter. | **P1** | `reservasi.jsx`, `dokter.jsx`, `modals.jsx`, `doctorStatus.js`, `reservasi-controller.js`, `dokter-controller.js` |
| **FR-7** | **Modul EMR, Sanitasi XSS, & Konfirmasi Aksi:** Form input dan edit *in-place* EMR, *autocomplete* pasien reservasi aktif (auto-fill & kunci tanggal/dokter), pemblokiran pasien berstatus `Reschedule`, sanitasi XSS (`sanitizeText`) di backend, anti-duplikasi & deteksi perubahan, serta modal konfirmasi (`ConfirmModal`) dan toast notifikasi. | **P1** | `EMR.jsx`, `ConfirmModal.jsx`, `rekam-medis-controller.js`, `sanitizer.js` |

---

## SECTION 6 | Non-Functional Requirements

| ID | Kebutuhan | Pri |
| :--- | :--- | :--- |
| **NFR-1** | **Performa API & Query:** Endpoint Express.js memanfaatkan query paralel (`Promise.all`), *selective projection* (`select`), serta indeks PostgreSQL (`idx_reservasi_tanggal_kunjungan` dan `idx_rekam_medis_pasien`) agar waktu respon terjaga **<200ms–300ms**. | **P1** |
| **NFR-2** | **Keamanan Aplikasi & Data:** Password di-hash dengan `bcryptjs` (salt rounds 12 pada seeder), middleware `helmet`, pembatasan `cors` (`ALLOWED_ORIGINS`), `loginRateLimiter` (maks 5 percobaan gagal per 15 menit per IP) & `globalRateLimiter` (maks 100 request per menit per IP), sanitasi input teks bebas anti-XSS (`sanitizer.js`), serta pencegahan kebocoran stack trace di mode `production` (`errorHandler.js`). | **P1** |
| **NFR-3** | **Efisiensi Bundle Frontend:** Pemisahan kode (*code splitting*) via `React.lazy`, pemisahan chunk `vendor-react` di Vite, dan *dynamic import* library `xlsx-js-style` hanya saat tombol **Unduh Excel** ditekan. | **P2** |
| **NFR-4** | **Konsistensi Data & Integritas Relasional:** Validasi anti-duplikasi dijalankan berlapis di Frontend dan Backend (`409 DUPLICATE_DATA`), deteksi edit tanpa perubahan, serta pembersihan otomatis profil `pasien` yang tidak lagi memiliki reservasi maupun rekam medis. | **P1** |

---

## SECTION 7 | Scope (In/Out)

### In Scope v1.0 (Sudah Diimplementasikan)
* Arsitektur full-stack SPA menggunakan **React 19 + Vite 8 + Tailwind CSS v4** (frontend), **Node.js + Express.js** (backend), serta **PostgreSQL + Prisma ORM** (database 5 tabel).
* Sistem autentikasi Admin menggunakan `bcryptjs`, JWT (`jsonwebtoken`), `helmet`, `cors`, dan `express-rate-limit`.
* Halaman **Ringkasan Utama** dengan statistik kunjungan hari ini, jumlah dokter praktik aktif real-time, grafik batang **Tren Pelayanan Medis** (Diagnosa, Regio, Tindakan), **Riwayat Aktivitas** harian (*in-memory*), dan ringkasan tabel reservasi yang otomatis diperbarui saat halaman dibuka maupun saat tab aktif kembali.
* Halaman **Kelola Reservasi** dengan CRUD lengkap, filter status (`Appointment`/`Reschedule`), filter dokter sesuai hari praktik, fitur **Dokter Pengganti**, validasi anti-duplikasi, dan pagination.
* Halaman **Kelola Dokter** dengan CRUD lengkap, konfigurasi jadwal 7 hari Cabang Muchtar (`jadwal_json`), dan indikator status praktik real-time (`Aktif`/`Tidak Aktif`).
* Halaman **EMR** dengan form input/edit *in-place*, *autocomplete* pasien reservasi aktif, guard status `Reschedule`, sanitasi XSS, anti-duplikasi, multi-filter (search, rentang tanggal, pasien, dokter), modal konfirmasi, serta **ekspor laporan Excel (`.xlsx`)**.
* Koleksi Postman API (`backend/postman/`) untuk pengujian seluruh endpoint REST API.

### Out of Scope v1.0 (Rilis Selanjutnya)
* Multi-role login & RBAC terpisah (portal mandiri untuk Dokter, Owner, dan Pasien) serta penyimpanan audit log persisten di database.
* Dukungan multi-cabang dinamis di antarmuka selain Cabang Muchtar.
* Integrasi WhatsApp Gateway otomatis untuk pengingat dan konfirmasi reservasi pasien.
* Model machine learning prediktif berbasis real-time di production.
