# Kebijakan & Standar Keamanan Sistem (Security Standards & Guidelines)

Dokumen ini merupakan panduan resmi standar keamanan perangkat lunak yang **diprioritaskan dan diterapkan** pada **IN DENTAL CARE Admin Dashboard**. Seluruh standar keamanan di bawah ini sudah **digabungkan langsung dengan pemetaan OWASP Top 10** agar tidak ada duplikasi maupun perbedaan antara standar internal proyek dan kerangka acuan OWASP.

Dokumen ini mencakup seluruh lapisan arsitektur aktual:
1. **Frontend:** React 19 + Vite SPA (`frontend/`)
2. **Backend:** Node.js & Express.js RESTful API `/api/v1` (`backend/`)
3. **Database:** PostgreSQL Relational Database + Prisma ORM (`backend/prisma/`)

> **Batasan Akses v1.0:** Website ini hanya memiliki **satu peran yang boleh login: Admin** (tabel `user`). Dokter dan pasien adalah entitas data klinik yang dikelola admin, bukan akun yang dapat login.

---

## 1. Prinsip Dasar & Matriks Prioritas Keamanan (Terintegrasi OWASP Top 10)

Pengembangan sistem mematuhi 3 prinsip utama keamanan:
* **Zero Trust Architecture:** Tidak mempercayai input apa pun dari sisi klien; seluruh validasi, sanitasi, dan verifikasi token wajib ditegakkan di backend Express.js.
* **Principle of Least Privilege (PoLP):** Hanya Admin terautentikasi yang berhak mengakses data klinik (Ringkasan, Dokter, Reservasi, dan EMR).
* **Defense in Depth (Pertahanan Berlapis):** Menggabungkan proteksi di level transport/header (`helmet`, `cors`), *rate limiter*, verifikasi JWT, sanitasi/validasi input, hingga query database terparameterisasi (Prisma ORM).

### Tabel Prioritas Standar Keamanan & Pemetaan OWASP Top 10

| Prioritas | Standar Keamanan Proyek | Pemetaan OWASP Top 10 | Status & Implementasi di Proyek |
| :--- | :--- | :--- | :--- |
| **P1 (Kritis)** | **Kontrol Akses Admin & Verifikasi JWT** | **A01** (*Broken Access Control*) & **A07** (*Identification and Authentication Failures*) | **Diterapkan** — Middleware `authenticateToken` pada seluruh endpoint data, payload JWT minimal, `sessionStorage`, pesan login generik. |
| **P1 (Kritis)** | **Hashing Password & Proteksi Rahasia** | **A02** (*Cryptographic Failures*) | **Diterapkan** — `bcryptjs` (salt rounds 12), JWT `HS256`, isolasi secret di `.env` (`.gitignore`), tanpa secret di frontend. *(HTTPS/TLS 1.3 disiapkan saat deploy produksi)*. |
| **P1 (Kritis)** | **Pencegahan SQL Injection, Validasi Input, & Sanitasi XSS** | **A03** (*Injection*) | **Diterapkan** — 100% Prisma ORM (*Parameterized Queries*), validasi skema/ID/bisnis (`Reschedule` & anti-duplikasi), `sanitizeText()` anti-XSS, React *auto-escaping*. |
| **P1 (Kritis)** | **Rate Limiting & Anti-Brute Force** | **A04** (*Insecure Design*) & **A07** | **Diterapkan** — `loginRateLimiter` (5x gagal/15 menit) dan `globalRateLimiter` (100 req/menit) via `express-rate-limit`. |
| **P1 (Kritis)** | **HTTP Security Headers, CORS Ketat, & Error Handling Aman** | **A05** (*Security Misconfiguration*) | **Diterapkan** — `helmet()`, whitelist `ALLOWED_ORIGINS` pada `cors()`, serta `errorHandler` yang menyembunyikan *stack trace* di mode `production`. |
| **P2 (Penting)** | **Audit Dependensi & Integritas Paket** | **A06** (*Vulnerable and Outdated Components*) & **A08** (*Software and Data Integrity Failures*) | **Diterapkan** — Pemeriksaan rutin `npm audit` dan penggunaan `package-lock.json` di `frontend/` & `backend/`. |
| **P2 (Penting)** | **Pencatatan Aktivitas & Sanitasi Log Server** | **A09** (*Security Logging and Monitoring Failures*) | **Diterapkan** — Pencatatan mutasi operasional harian (`activity-logger.js` in-memory, reset `00:00`) dan larangan log password/token. |
| **P3 (Kontekstual)** | **Perlindungan Outbound Request (SSRF)** | **A10** (*Server-Side Request Forgery*) | **Risiko Minimal (v1.0)** — Backend tidak melakukan panggilan HTTP keluar berdasarkan URL input pengguna; wajib terapkan domain *allowlist* jika kelak integrasi webhook/WhatsApp ditambahkan. |

---

## 2. Autentikasi, Manajemen Sesi, & Kontrol Akses (`OWASP A01`, `A02`, `A07`)

Sesuai **FR-1** dan **US-1**, sistem menjamin hanya Admin yang terverifikasi yang dapat masuk dan mengakses API.

### 2.1. Password Hashing & Kredensial (`bcryptjs`)
* **Algoritma Wajib:** Kata sandi akun Admin di-hash menggunakan **`bcryptjs`** dengan *salt rounds* **12** (`backend/prisma/seed.js`) dan diverifikasi melalui `bcrypt.compare()` di `backend/controllers/auth-controller.js`.
* **Larangan Keras:** Dilarang menyimpan password dalam bentuk *plain-text* atau algoritma lemah (MD5/SHA-1).
* **Pencegahan *User Enumeration*:** Saat email tidak ditemukan atau password salah pada `POST /api/v1/auth/login`, backend mengembalikan pesan generik yang sama (`401 UNAUTHORIZED`: *"Email atau password yang Anda masukkan salah."*).

### 2.2. Manajemen Token JWT & Sesi Klien
* **Konfigurasi JWT (`jsonwebtoken`):**
  * Ditandatangani dengan algoritma **`HS256`** menggunakan `process.env.JWT_SECRET` dan masa berlaku default **`24h`** (`JWT_EXPIRES_IN`).
  * Payload token hanya memuat data non-sensitif (`id` dan `email`), tanpa menyertakan `password_hash` atau data klinis.
* **Penyimpanan Sesi di Frontend (`frontend/src/utils/auth.js`):**
  * Token (`auth_token`), email admin (`user_email`), dan halaman aktif (`active_page`) disimpan di **`sessionStorage`** sehingga sesi otomatis bersih ketika tab atau browser ditutup.
  * Setiap permintaan API mengirimkan header `Authorization: Bearer <token>`. Jika respons mengembalikan `401`, frontend otomatis membersihkan sesi (`clearAuthSession()`) dan mengarahkan ke halaman Login.
* **Logout & Refresh Sesi:**
  * Endpoint `POST /api/v1/auth/logout` dan `POST /api/v1/auth/refresh` (perpanjangan sesi aktif) dilindungi `globalRateLimiter` dan `authenticateToken`.

### 2.3. Kontrol Akses Server-Side (`OWASP A01`)
* **Larangan UI-Only Security:** Menyembunyikan menu di React tidak cukup. Seluruh rute data klinik (`/api/v1/dashboard`, `/api/v1/reservasi`, `/api/v1/dokter`, `/api/v1/rekam-medis`) wajib melewati middleware `authenticateToken` (`backend/middleware/auth.js`).
* **Validasi Parameter & Eksistensi Record:** Sebelum mengubah atau menghapus data (`PUT` / `DELETE`), backend selalu memvalidasi bahwa ID berupa angka valid (`400 VALIDATION_ERROR`) dan data tersedia di PostgreSQL (`404 NOT_FOUND` / `RESOURCE_NOT_FOUND`).

---

## 3. Rate Limiting & Proteksi Brute Force (`OWASP A04`, `A07`)

Diterapkan menggunakan `express-rate-limit` pada `backend/middleware/rateLimiter.js` dan `backend/server.js`:

* **Rate Limiting Autentikasi (`loginRateLimiter`):**
  * Diterapkan pada `POST /api/v1/auth/login`.
  * Batas maksimal **5 kali percobaan login gagal dalam 15 menit** per alamat IP (`skipSuccessfulRequests: true`).
  * Jika terlampaui, server mengembalikan HTTP `429 Too Many Requests` (`RATE_LIMIT_EXCEEDED`) beserta header `RateLimit-*` standar.
* **Rate Limiting Global API (`globalRateLimiter`):**
  * Diterapkan secara global pada seluruh endpoint `/api/` (serta secara eksplisit pada `/auth/logout`, `/auth/refresh`, dan `/rekam-medis`).
  * Batas maksimal **100 permintaan per 1 menit** per alamat IP untuk mencegah penyalahgunaan API maupun kelelahan koneksi database.
  * Middleware dipasang sebelum `authenticateToken` agar request berlebih ditolak di lapisan terluar (*Defense in Depth*).

---

## 4. Pencegahan SQL Injection, Validasi Input, & Sanitasi XSS (`OWASP A03`, `A04`)

Karena sistem mengelola teks bebas klinis (anamnesa, regio, tindakan, resep, terapi) dan parameter pencarian, lapisan validasi dan sanitasi wajib diterapkan pada seluruh endpoint mutasi dan query.

### 4.1. Pencegahan SQL Injection (`Prisma ORM`)
* **100% Parameterized Queries:** Seluruh query database di controller (`auth`, `dashboard`, `dokter`, `reservasi`, `rekam-medis`) wajib menggunakan metode bawaan **Prisma ORM** (`findMany`, `findUnique`, `findFirst`, `create`, `update`, `delete`, `count`), sehingga seluruh input otomatis terparameterisasi (*prepared statements*).
  ```javascript
  // AMAN: Menggunakan Prisma ORM Client (Otomatis Parameterized)
  const reservasi = await prisma.reservasi.findMany({
    where: {
      dokter_id: doctorId,
      tanggal_kunjungan: parsedDate,
    },
  });

  // DILARANG KERAS: String concatenation / $queryRawUnsafe
  // await prisma.$queryRawUnsafe(`SELECT * FROM reservasi WHERE dokter_id = ${doctorId}`);
  ```

### 4.2. Validasi Input Server-Side & Aturan Bisnis
* **Validasi Struktur & Tipe Data:** Memeriksa field wajib (nama pasien, tanggal, waktu, nama/spesialisasi dokter, seluruh field klinis EMR), format email, serta validasi ID numerik positif dan konversi tanggal (`YYYY-MM-DD` / `DD-MM-YYYY`) dengan respons `400 VALIDATION_ERROR`.
* **Validasi Anti-Duplikasi:** Backend dan frontend menolak penyimpanan data dokter, reservasi, maupun EMR yang identik dengan data eksisting (`409 DUPLICATE_DATA`).
* **Guard Aturan Klinis:** Pasien yang status reservasi terakhirnya adalah `Reschedule` ditolak oleh frontend maupun backend (`400 VALIDATION_ERROR`) untuk dibuatkan catatan EMR baru.

### 4.3. Pencegahan Cross-Site Scripting / XSS (`sanitizer.js`)
* **Sanitasi Backend (`backend/utils/sanitizer.js`):** Fungsi `sanitizeText()` wajib dijalankan pada input teks bebas EMR (`regio`, `anamnesa`, `tindakan`, `resep`, `terapi`) sebelum disimpan ke PostgreSQL untuk menghapus:
  * Tag `<script>...</script>` dan `<style>...</style>` beserta isinya.
  * Seluruh tag HTML (`<...>`).
  * Skema URI berbahaya (`javascript:`, `vbscript:`, `data:text/html`).
  * Atribut event inline (`onclick=`, `onerror=`, `onload=`, dsb.).
* **Proteksi Frontend (React 19):** Mengandalkan *auto-escaping* bawaan JSX React saat merender teks dari API, dan melarang penggunaan `dangerouslySetInnerHTML`.

---

## 5. Keamanan Server, Header HTTP, CORS, & Kredensial (`OWASP A02`, `A05`)

### 5.1. HTTP Security Headers (`helmet`)
* `backend/server.js` mengaktifkan **`helmet()`** secara global untuk memasang header proteksi standar (termasuk `X-Content-Type-Options: nosniff`, `X-Frame-Options`, `Content-Security-Policy`, `Referrer-Policy`, dan `Strict-Transport-Security`).

### 5.2. Kebijakan Cross-Origin (`cors`)
* **Whitelist Eksplisit:** `corsOptions` di `backend/server.js` memvalidasi origin terhadap variabel lingkungan `ALLOWED_ORIGINS` (default pengembangan: `http://localhost:5173,http://localhost:3000`) dengan `credentials: true` dan metode terbatas (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`).
* **Larangan Wildcard:** Dilarang menggunakan `origin: '*'` pada lingkungan *production*.

### 5.3. Perlindungan Kredensial & Transportasi
* **Isolasi `.env`:** Seluruh rahasia (`DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ALLOWED_ORIGINS`) disimpan di `backend/.env` dan wajib masuk `.gitignore`. Contoh struktur variabel tanpa nilai rahasia disediakan pada `backend/.env.example`.
* **Zero Secrets in Frontend:** Dilarang keras menaruh password, `JWT_SECRET`, atau kredensial database di dalam kode `frontend/`.
* **Enkripsi Transportasi (Deployment Produksi):** Saat dideploy ke lingkungan produksi/publik, seluruh lalu lintas antara ReactJS, Express.js, dan PostgreSQL wajib menggunakan **HTTPS (TLS 1.3 / minimal TLS 1.2)**.

---

## 6. Error Handling Aman, Log Aktivitas, & Audit Dependensi (`OWASP A05`, `A06`, `A08`, `A09`)

### 6.1. Penanganan Error Terpusat (`errorHandler.js`)
* Seluruh exception dari controller diteruskan ke `errorHandler` di `backend/middleware/errorHandler.js` yang didaftarkan paling akhir di `server.js` (bersama `notFoundHandler` untuk `404`).
* **Pencegahan Information Disclosure:**
  * Error Prisma (`P2025` -> `404`, `P2002` -> `409`) dan error JWT (`401`) dipetakan ke kode JSON terstandarisasi tanpa membocorkan struktur query atau tabel.
  * Pada `NODE_ENV=production`, server **tidak pernah mengirimkan `error.stack` atau pesan error internal** ke klien (mengembalikan pesan generik `500 INTERNAL_SERVER_ERROR`).

### 6.2. Pencatatan Aktivitas Operasional & Sanitasi Log (`OWASP A09`)
* **Riwayat Aktivitas Harian (`backend/utils/activity-logger.js`):** Sistem mencatat aktivitas `Tambah`, `Pembaruan`, dan `Menghapus` untuk modul `reservasi`, `dokter`, dan `emr` secara *in-memory* (maksimal 50 entri dan otomatis reset setiap pukul `00:00`) untuk ditampilkan di dashboard.
* **Sanitasi Log Server:** Dilarang mencetak kata sandi, token JWT, atau detail rahasia pada `console.log` / log server.

### 6.3. Audit Dependensi & Integritas Paket (`OWASP A06`, `A08`)
* **Audit Berkala:** Menjalankan pemeriksaan kerentanan paket secara berkala di folder `frontend/` dan `backend/`:
  ```bash
  npm audit
  ```
  Paket dengan kerentanan berisiko *High* atau *Critical* wajib segera diperbarui.
* **Integritas Lockfile:** Pertahankan `package-lock.json` di `frontend/` dan `backend/` agar versi dependensi yang terpasang selalu konsisten.
