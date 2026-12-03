# Alur Aplikasi & Siklus Pengguna (Application & User Flow)

Dokumen ini mendefinisikan seluruh alur kerja operasional, perjalanan pengguna (*user journeys*), siklus hidup data, serta interaksi sistem antara **Frontend (React 19 + Vite SPA)**, **Backend (Node.js & Express.js `/api/v1`)**, dan **Database (PostgreSQL + Prisma ORM)** pada **IN DENTAL CARE Admin Dashboard**.

Dokumen ini menjadi peta acuan urutan logika (*step-by-step logic*) di balik setiap fitur yang telah dibangun, melengkapi [prd_in_dental_care_admin_dashboard.md](file:///c:/Users/ASUS/OneDrive/Documents/GitHub/DentalCare-Dashboard/panduan/prd_in_dental_care_admin_dashboard.md), [system_architecture_document.md](file:///c:/Users/ASUS/OneDrive/Documents/GitHub/DentalCare-Dashboard/panduan/system_architecture_document.md), [database.md](file:///c:/Users/ASUS/OneDrive/Documents/GitHub/DentalCare-Dashboard/panduan/database.md), [apiguide.md](file:///c:/Users/ASUS/OneDrive/Documents/GitHub/DentalCare-Dashboard/panduan/apiguide.md), dan [security.md](file:///c:/Users/ASUS/OneDrive/Documents/GitHub/DentalCare-Dashboard/panduan/security.md).

---

## 1. Peta Navigasi Global SPA

Pada rilis **v1.0**, aplikasi menggunakan sistem login Admin tunggal (`user` table) dengan navigasi state-based SPA yang di-*lazy-load* melalui `App.jsx` dan disimpan di `sessionStorage` (`active_page`):

```mermaid
flowchart TD
    Start(["Buka Aplikasi Frontend"]) --> CheckToken{"Cek auth_token di sessionStorage"}
    CheckToken -->|"Tidak Ada"| Login["Halaman Login (pages/login.jsx)"]
    CheckToken -->|"Ada"| RestorePage["Pulihkan active_page dari sessionStorage<br/>(Default: dashboard)"]

    Login -->|"Login Sukses"| Dashboard
    RestorePage --> Dashboard

    subgraph SPA["Navigasi Sidebar Admin (components/sidebar.jsx)"]
        Dashboard["Ringkasan Utama<br/>(pages/dashboard.jsx)"]
        Reservasi["Kelola Reservasi<br/>(pages/reservasi.jsx)"]
        Dokter["Kelola Dokter<br/>(pages/dokter.jsx)"]
        EMR["EMR<br/>(pages/EMR.jsx)"]
    end

    Dashboard <-->|"Klik Menu Sidebar / 'Lihat Semua ->'"| Reservasi
    Dashboard <-->|"Klik Menu Sidebar"| Dokter
    Dashboard <-->|"Klik Menu Sidebar"| EMR
    SPA -->|"Klik Profil Admin -> Logout -> ConfirmModal"| LogoutAction["POST /api/v1/auth/logout &<br/>clearAuthSession() -> Kembali ke Login"]
```

---

## 2. Alur 1: Autentikasi, Verifikasi Token JWT, & Manajemen Sesi

Alur ini mengamankan akses masuk ke dashboard sesuai **FR-1**, **US-1**, dan implementasi pada `login.jsx`, `utils/auth.js`, `auth-controller.js`, `middleware/auth.js`, serta `middleware/rateLimiter.js`.

### 2.1. Alur Kerja Login & Penyimpanan Sesi

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Admin Klinik
    participant UI as React Frontend (login.jsx)
    participant API as Express.js (/api/v1/auth/login)
    participant DB as PostgreSQL (tabel user)

    Admin->>UI: Isi Email & Password lalu klik "Login"
    Note over UI: Validasi format email & field wajib di client
    UI->>API: POST /api/v1/auth/login (email lowercase, password)
    Note over API: loginRateLimiter: maks 5x gagal / 15 menit per IP
    API->>DB: prisma.user.findUnique({ where: { email } })
    DB-->>API: Mengembalikan record user (id, email, password_hash)
    Note over API: Verifikasi bcrypt.compare(password, user.password_hash)
    alt Kredensial Valid
        API-->>UI: 200 OK + { token (JWT HS256, 24h), user: { id, email } }
        UI->>UI: saveAuthSession(token, user.email) ke sessionStorage
        UI->>UI: Set active_page='dashboard' & pindah ke Dashboard
    else Kredensial Salah (401)
        API-->>UI: 401 Unauthorized ("Email atau password yang Anda masukkan salah.")
        UI->>Admin: Tampilkan pesan error di bawah input password
    else Melebihi Batas Percobaan (429)
        API-->>UI: 429 Too Many Requests
        UI->>Admin: Tampilkan alert tunggu 15 menit
    end
```

### 2.2. Aturan Sesi, Proteksi Endpoint, & Logout
* **Penyimpanan Sesi (`sessionStorage`):** Token (`auth_token`), email (`user_email`), dan halaman aktif (`active_page`) disimpan di `sessionStorage`, sehingga sesi otomatis bersih ketika tab atau browser ditutup.
* **Header Otorisasi:** Setiap request API dari halaman `dashboard.jsx`, `reservasi.jsx`, `dokter.jsx`, dan `EMR.jsx` menyertakan header `Authorization: Bearer <token>`.
* **Penanganan `401 Unauthorized`:** Jika token tidak ditemukan di `sessionStorage` atau server merespons `401`, fungsi `onLogout` dipanggil untuk membersihkan `sessionStorage` dan mengembalikan pengguna ke halaman `Login`.
* **Logout Manual:** Melalui dropdown profil **Admin** pada `PageHeader`, pengguna mengonfirmasi melalui `ConfirmModal` -> memanggil `POST /api/v1/auth/logout` -> `clearAuthSession()`.
* **Sliding Session Endpoint:** Backend juga menyediakan `POST /api/v1/auth/refresh` (dilindungi `authenticateToken`) untuk menerbitkan token baru apabila dibutuhkan perpanjangan sesi aktif.

---

## 3. Alur 2: Ringkasan Utama Dashboard & Pemantauan Real-Time

Alur utama halaman awal pasca-login (`pages/dashboard.jsx` dan `controllers/dashboard-controller.js`) sesuai **FR-2**, **FR-5**, dan **US-2**, **US-7**.

```mermaid
flowchart TD
    OpenDash(["Halaman Ringkasan Utama Dibuka"]) --> FetchParallel["Fetch Paralel dengan Bearer JWT:<br/>1. GET /api/v1/dashboard/summary<br/>2. GET /api/v1/dokter<br/>3. GET /api/v1/rekam-medis"]
    FetchParallel --> ComputeLive["Sinkronisasi Real-Time:<br/>- Hitung Dokter Praktik Hari Ini (calculateDoctorStatus)<br/>- Olah Tren EMR (Diagnosa, Regio, Tindakan)"]
    ComputeLive --> RenderUI["Render Komponen Dashboard:<br/>1. Stat Card 1: Jadwal Kunjungan Hari Ini (Appointment & Reschedule)<br/>2. Stat Card 2: Dokter Praktik Hari Ini (count-up animation)<br/>3. Grafik Batang Tren Pelayanan Medis (Tab: Diagnosa | Regio | Tindakan)<br/>4. Card Riwayat Aktivitas Harian (In-Memory, reset 00:00)<br/>5. Tabel Daftar Reservasi Pasien (Pagination 5 baris + link 'Lihat Semua ->')"]
    RenderUI --> AutoSync["Auto Silent Refresh:<br/>- Event window 'focus' & 'visibilitychange'<br/>- Interval polling setiap 8 detik"]
    AutoSync --> FetchParallel
```

**Detail Pemrosesan Tren & Log Aktivitas:**
* **Grafik Batang Tren Pelayanan Medis:** Mengelompokkan seluruh data `rekam_medis` berdasarkan frekuensi terbanyak. Khusus tab **Regio (Gigi)**, nilai regio yang dipisah tanda koma atau titik koma (misal `"16, 21"`) dipecah secara individual sebelum dihitung frekuensinya.
* **Riwayat Aktivitas (`activity-logger.js`):** Setiap aksi `POST`, `PUT`, dan `DELETE` pada modul Reservasi, Dokter, dan EMR mencatat log harian (*in-memory*, maks. 50 entri) dengan badge status **`Tambah`**, **`Pembaruan`**, atau **`Menghapus`**, serta otomatis ter-reset setiap pukul `00:00`.

---

## 4. Alur 3: Manajemen Dokter & Jadwal Praktik Cabang Muchtar

Alur pengelolaan master data dokter dan jadwal praktik 7 hari (`pages/dokter.jsx`, `components/modals.jsx` -> `DoctorModal`, `utils/doctorStatus.js`, dan `controllers/dokter-controller.js`) sesuai **FR-6** dan **US-4**.

```mermaid
flowchart TD
    OpenDoc(["Buka Menu 'Kelola Dokter'"]) --> LoadDoc["GET /api/v1/dokter"]
    LoadDoc --> RenderGrid["Tampilkan Grid 3 Kolom Card Dokter<br/>(Status Real-Time: Aktif / Tidak Aktif + Jadwal Cabang Muchtar)"]

    RenderGrid -->|"Klik 'Tambah Dokter +'"| OpenAddModal["Buka DoctorModal (Tambah Dokter Baru)"]
    RenderGrid -->|"Klik Tombol Edit"| OpenEditModal["Buka DoctorModal (Update Data Dokter)"]
    RenderGrid -->|"Klik Tombol Hapus"| ConfirmDel["Tampilkan ConfirmModal Peringatan Cascade Delete"]

    OpenAddModal --> FillDoc["Isi Nama Lengkap, Spesialisasi,<br/>& Centang Hari Aktif (Senin-Minggu) + Jam Mulai & Selesai"]
    OpenEditModal --> FillDoc

    FillDoc --> ValidateFE{"Validasi Frontend:<br/>Field wajib terisi, ada perubahan (saat edit),<br/>& belum ada nama dokter duplikat?"}
    ValidateFE -->|"Gagal / Duplikat / Tanpa Perubahan"| ShowErrToast["Tampilkan Error di Modal atau Toast Peringatan"]
    ValidateFE -->|"Lolos"| CallDocAPI["POST /api/v1/dokter atau PUT /api/v1/dokter/:id<br/>(Simpan jadwal_json + cabang='Muchtar')"]
    CallDocAPI -->|"409 DUPLICATE_DATA"| ShowErrToast
    CallDocAPI -->|"200 / 201 OK"| UpdateDocList["Perbarui Grid Dokter, Catat Log Aktivitas, & Tampilkan Toast Sukses"]

    ConfirmDel -->|"Konfirmasi 'Ya, Hapus'"| DeleteDocAPI["DELETE /api/v1/dokter/:id"]
    DeleteDocAPI --> CascadeDB[("PostgreSQL CASCADE hapus reservasi & rekam_medis terkait +<br/>Backend bersihkan orphan record di tabel pasien")]
    CascadeDB --> UpdateDocList
```

**Aturan Status Real-Time Dokter (`calculateDoctorStatus`):**
* Dokter berstatus **`Aktif`** hanya jika dokter memiliki entri jadwal pada hari ini (berdasarkan hari sistem lokal) **dan** waktu saat ini (`currentMinutes`) belum melewati jam selesai praktik (`totalEndMinutes`) pada hari tersebut.
* Jika tidak ada jadwal hari ini atau jam praktik hari ini telah lewat, badge card dokter otomatis berubah menjadi **`Tidak Aktif`**.

---

## 5. Alur 4: Manajemen Reservasi & Dokter Pengganti

Alur pencatatan, pembaruan, pengalihan dokter pengganti, serta penghapusan reservasi (`pages/reservasi.jsx`, `components/modals.jsx` -> `ReservationModal`, dan `controllers/reservasi-controller.js`) sesuai **FR-6** dan **US-3**.

### 5.1. Alur Tambah & Update Reservasi (Termasuk Dokter Pengganti)

```mermaid
flowchart TD
    StartRes(["Buka Menu 'Kelola Reservasi'"]) --> LoadRes["GET /api/v1/reservasi & GET /api/v1/reservasi/doctors"]
    LoadRes --> TableRes["Tampilkan Tabel Reservasi (5 baris/halaman)<br/>dengan Search Nama Pasien & Filter Status (Semua | Appointment | Reschedule)"]

    TableRes -->|"Klik 'Tambah Reservasi +'"| ModalAdd["Buka ReservationModal (Tambah)"]
    TableRes -->|"Klik Tombol Edit"| ModalEdit["Buka ReservationModal (Edit)<br/>Field Nama Pasien dikunci (disabled)"]

    ModalAdd --> InputDate["Isi Nama Pasien, Pilih Tanggal Kunjungan & Waktu Kunjungan"]
    InputDate --> FilterDoc["Sistem otomatis memfilter dropdown Dokter:<br/>Hanya dokter status 'Aktif' yang punya jadwal di hari tanggal tersebut"]
    FilterDoc --> SelectDocStatus["Pilih Dokter & Status ('Appointment' / 'Reschedule')"]

    ModalEdit --> EditFields["Ubah Tanggal / Waktu / Dokter / Status"]
    EditFields --> CheckSub{"Dokter Berhalangan?<br/>(Centang 'Dokter Pengganti')"}
    CheckSub -->|"Ya"| PickBackup["Pilih Dokter Pengganti dari semua dokter lain<br/>(tanpa filter hari jadwal)"]
    CheckSub -->|"Tidak"| FilterDoc

    SelectDocStatus --> ValidateRes
    PickBackup --> ValidateRes{"Validasi Duplikasi & Perubahan Data"}

    ValidateRes -->|"Duplikat / Tanpa Perubahan"| ResErr["Tampilkan Error / Toast Peringatan"]
    ValidateRes -->|"Valid"| SaveResAPI["POST /api/v1/reservasi atau PUT /api/v1/reservasi/:id"]
    SaveResAPI -->|"Backend cek/buat pasien + cek duplikasi (409)"| DBRes[("Simpan ke tabel reservasi & pasien<br/>+ Catat Log Aktivitas Harian")]
    DBRes --> RefreshTable["Urutkan ulang daftar (tanggal DESC, id DESC) & Toast Sukses"]
```

### 5.2. Alur Hapus Reservasi & Aturan Retensi Pasien/EMR
1. Admin menekan tombol **Hapus** pada baris reservasi $\rightarrow$ konfirmasi melalui `ConfirmModal`.
2. Backend (`DELETE /api/v1/reservasi/:id`) memeriksa apakah pasien tersebut memiliki data di tabel `rekam_medis` (`emrCount`) dan reservasi lain (`otherReservasiCount`).
3. Setelah baris reservasi dihapus:
   * **Jika pasien SUDAH memiliki riwayat EMR (`emrCount > 0`):** Data `pasien` dan seluruh riwayat EMR tetap dipertahankan.
   * **Jika pasien BELUM memiliki EMR (`emrCount === 0`) dan tidak punya reservasi lain:** Profil `pasien` ikut dihapus otomatis agar tidak muncul pada daftar pilihan pasien di form input EMR.

---

## 6. Alur 5: Pencatatan, Filter, & Ekspor Rekam Medis Elektronik (EMR)

Alur inti pencatatan medis, validasi keamanan, pencarian riwayat, serta unduh Excel (`.xlsx`) pada `pages/EMR.jsx` dan `controllers/rekam-medis-controller.js` sesuai **FR-5**, **FR-7**, dan **US-5**, **US-6**.

```mermaid
flowchart TD
    OpenEMR(["Buka Menu 'EMR'"]) --> LoadEMR["Fetch Paralel:<br/>1. GET /api/v1/rekam-medis<br/>2. GET /api/v1/dokter<br/>3. GET /api/v1/rekam-medis/patients"]
    LoadEMR --> FormTop["Form Input / Update In-Place (Bagian Atas)"]

    FormTop --> SelectPatient["Ketik / Pilih Pasien dari Combobox<br/>(Hanya pasien yang punya reservasi)"]
    SelectPatient --> CheckReschedule{"Status Reservasi Terakhir<br/>adalah 'Reschedule'?"}

    CheckReschedule -->|"Ya"| BlockEMR["Opsi disabled + Tampilkan Alert:<br/>Pasien berstatus Reschedule belum dapat mengisi EMR"]
    CheckReschedule -->|"Tidak (Appointment)"| AutoFillLock["Auto-fill Tanggal Pemeriksaan & Dokter Pemeriksa<br/>lalu kunci kedua field tersebut (isPatientLocked = true)"]

    AutoFillLock --> FillClinical["Isi Field Wajib Klinis:<br/>- Regio (Gigi) (pisah koma jika >1, misal: 16, 21)<br/>- Anamnesa (Diagnosa)<br/>- Tindakan Pelayanan<br/>- PF (Resep)<br/>- Terapi (Prosedur)"]
    FillClinical --> PreSubmit["Klik 'Simpan EMR +' atau 'Simpan Perubahan'"]
    PreSubmit --> ValidFE{"Validasi Frontend:<br/>Field terisi, bukan Reschedule,<br/>ada perubahan (mode edit), & tidak duplikat?"}
    ValidFE -->|"Gagal"| ShowFormErr["Tampilkan Pesan Error / Toast & Reset jika tanpa perubahan"]
    ValidFE -->|"Lolos"| ConfirmEMR["Buka ConfirmModal ('Ya, Simpan' / 'Ya, Perbarui')"]

    ConfirmEMR -->|"Konfirmasi"| CallEMRAPI["POST /api/v1/rekam-medis atau PUT /api/v1/rekam-medis/:id"]
    CallEMRAPI --> SecurityBE["Backend: sanitizeText() anti-XSS,<br/>guard Reschedule, cek duplikasi (409)"]
    SecurityBE -->|"200 / 201 OK"| UpdateEMRUI["Simpan ke tabel rekam_medis, catat log aktivitas,<br/>pindahkan row ke atas tabel, reset form & scroll ke tabel"]
```

**Alur Pencarian, Edit *In-Place*, Hapus, & Ekspor Excel (Bagian Bawah Halaman EMR):**
1. **Pencarian & Multi-Filter:** Admin dapat memfilter tabel riwayat EMR berdasarkan kata kunci menyeluruh (pasien, dokter, diagnosa, tindakan, terapi, resep, regio, tanggal), rentang tanggal (`startDate`–`endDate`), dropdown pasien yang dapat dicari (gabungan pasien reservasi + pasien lama dari riwayat EMR), dropdown dokter, serta tombol **Reset Filter**.
2. **Edit *In-Place*:** Klik tombol **Edit** pada salah satu baris tabel $\rightarrow$ data dimuat langsung ke form bagian atas (`editingId` aktif, field pasien dikunci sementara tanggal & dokter dapat diubah) $\rightarrow$ halaman otomatis scroll ke atas.
3. **Hapus EMR:** Klik tombol **Hapus** $\rightarrow$ `ConfirmModal` $\rightarrow$ `DELETE /api/v1/rekam-medis/:id` (jika pasien sudah tidak punya reservasi maupun EMR tersisa, profil `pasien` ikut dibersihkan).
4. **Unduh Excel (`.xlsx`):** Klik tombol **Unduh Excel** $\rightarrow$ aplikasi melakukan *lazy load* `xlsx-js-style` dan mengekspor seluruh data `filteredEmrList` yang sedang aktif ke file `Laporan_Rekam_Medis_EMR_YYYY-MM-DD.xlsx` lengkap dengan header klinik, metadata tanggal unduh, styling sel, serta baris total rekapitulasi.

---

## 7. Diagram Mesin Status Data (State Machine Diagrams)

### 7.1. Siklus Status Reservasi (`reservasi.status`)

```mermaid
stateDiagram-v2
    [*] --> Appointment: Admin membuat reservasi baru (default)
    Appointment --> Reschedule: Admin mengubah status menjadi Reschedule
    Reschedule --> Appointment: Admin mengonfirmasi ulang jadwal menjadi Appointment
    Appointment --> [*]: Reservasi dihapus oleh Admin
    Reschedule --> [*]: Reservasi dihapus oleh Admin
```

> **Catatan Aturan Bisnis:** Pasien dengan status reservasi terakhir `Reschedule` tidak diizinkan dibuatkan catatan EMR baru sampai statusnya diubah kembali ke `Appointment`.

### 7.2. Siklus Status Real-Time Dokter (`dokter`)

```mermaid
stateDiagram-v2
    [*] --> Aktif: Dokter punya jadwal hari ini & jam sekarang <= jam selesai praktik
    [*] --> Tidak_Aktif: Tidak ada jadwal hari ini atau jam praktik sudah lewat
    Aktif --> Tidak_Aktif: Waktu melewati jam selesai praktik hari ini / jadwal hari ini dihapus
    Tidak_Aktif --> Aktif: Memasuki hari praktik berikutnya atau jadwal diperbarui
```

---

## 8. Penanganan Skenario Tepi & Error Operasional (Edge Cases)

| Skenario Tepi / Anomali | Perilaku & Dampak Sistem | Mekanisme Penanganan pada Aplikasi |
| :--- | :--- | :--- |
| **Dokter Berhalangan Mendadak** | Dokter utama yang terjadwal di reservasi tidak dapat hadir, sementara jadwal hari itu tidak cocok dengan dokter lain. | Pada mode **Edit** di `ReservationModal`, admin mencentang opsi **"Dokter Pengganti"** untuk memilih dokter lain dari seluruh daftar dokter (`backupDoctors`) tanpa dibatasi filter jadwal hari. |
| **Tidak Ada Dokter Praktik di Tanggal Terpilih** | Tanggal yang dipilih jatuh pada hari di mana tidak ada dokter yang memiliki jadwal praktik aktif. | Dropdown dokter tetap nonaktif/kosong dengan pesan peringatan: *"Tidak ada dokter yang memiliki jadwal praktik di hari [Hari]. Silakan pilih tanggal kunjungan lain."* |
| **Input EMR untuk Pasien Berstatus `Reschedule`** | Pasien belum memiliki kepastian jadwal kedatangan. | Nama pasien ditandai badge `Reschedule` dan `disabled` pada dropdown form EMR; jika dipaksa lewat ketikan/API, UI dan backend (`400 VALIDATION_ERROR`) menolak penyimpanan. |
| **Duplikasi Data (Dokter / Reservasi / EMR)** | Risiko data ganda akibat klik berulang atau penginputan ulang data identik. | Validasi duplikasi dilakukan di frontend dan backend (`409 DUPLICATE_DATA`) dengan pesan spesifik serta pencegahan simpan jika tidak ada perubahan saat edit. |
| **Token JWT Hilang / Kedaluwarsa (`401`)** | API menolak akses dengan status `401 Unauthorized`. | Frontend memanggil `clearAuthSession()` untuk membersihkan `sessionStorage` dan mengarahkan tampilan kembali ke halaman **Login**. |
| **Server Backend Tidak Terjangkau / Gagal Load** | Request `fetch` gagal atau timeout. | Banner error merah muncul di atas konten halaman disertai tombol **"Coba Lagi"** untuk memicu fetch ulang tanpa perlu me-reload seluruh tab. |
| **Penghapusan Reservasi pada Pasien yang Sudah Memiliki EMR** | Riwayat medis pasien tidak boleh ikut hilang hanya karena reservasi dihapus. | `DELETE /api/v1/reservasi/:id` mengecek `emrCount`; jika `emrCount > 0`, profil `pasien` dan seluruh `rekam_medis` dipertahankan (`emrRetained: true`). |
