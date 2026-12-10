# 🚀 MeracikWeb — Master Platform Blueprint & Architecture

**Status Dokumen:** Aktif — Acuan Pengembangan
**Versi:** 3.0 (10 Desember 2026). Riwayat perubahan ada di [Bagian 16](#16-riwayat-perubahan-dokumen).
**Domain Utama:** `meracikweb.id`
**Pengelola:** Tim Meracik Web ID
**Tujuan Dokumen:** Menjadi panduan utama (_Single Source of Truth_) bagi tim pengembang, manajer produk, dan pemangku kepentingan. Dokumen ini merangkum visi, konsep arsitektur, kontrak data, dan mekanisme sistem agar produk dibangun secara terukur (_scalable_) dan konsisten meskipun tim berganti.
**Sifat Dokumen:** Semua aturan di dokumen ini adalah **perilaku yang wajib dipenuhi** oleh implementasi. Jika implementasi berbeda dari dokumen ini, implementasilah yang disesuaikan, kecuali dokumen ini diperbarui terlebih dahulu dengan persetujuan owner.

---

## 1. Visi Produk & Strategi PLG

**MeracikWeb** adalah platform SaaS berbasis CMS instan untuk mendigitalisasi UMKM Indonesia menjadi aplikasi pemesanan interaktif (_WhatsApp Commerce / Micro-Store_).

- **Core Value:** Kecepatan dan keterjangkauan. Website siap dalam hitungan detik, tanpa keahlian teknis.
- **Strategi Akuisisi:** _Land and Expand_ tanpa hambatan (_zero-friction_). Pengguna langsung mendapatkan pratinjau website yang sudah jadi (warna, tampilan, dan konten dipilih otomatis) **tanpa harus mendaftar** dan tanpa memilih tampilan secara manual di halaman depan.
- **Psikologi Konversi:**
  - **IKEA Effect:** Pengguna diajak menyunting website "miliknya" di Live Editor sehingga merasa memiliki.
  - **FOMO:** Masa uji coba terbatas (3 hari, diperpanjang 7 hari setelah klaim) dengan hitung mundur dan email pengingat.
- **Akuisisi Organik:** Setiap website dibuat atas inisiatif pemilik bisnis sendiri melalui landing page.

---

## 2. Model Lisensi Hybrid & Batas Fitur Paket

### 2.1 Paket & Masa Aktif

| Paket               | Pengenal di Kode | Harga           | Tipe                  | Masa Aktif Website  | Masa Aktif Domain Kustom                            | Kanal Pembelian                                          |
| ------------------- | ---------------- | --------------- | --------------------- | ------------------- | --------------------------------------------------- | -------------------------------------------------------- |
| **Uji Coba**        | `trial`          | Gratis          | Masa uji coba (draft) | Mengikuti masa FOMO | —                                                   | Otomatis saat website dibuat                             |
| **Template Instan** | `instan`         | Rp 299.000      | Sekali bayar          | **Selamanya**       | — (subdomain `*.meracikweb.id`)                     | Checkout mandiri                                         |
| **Pro Basic**       | `pro_basic`      | Rp 999.000      | Sekali bayar          | **Selamanya**       | **1 tahun** (domain `.com` gratis, disiapkan admin) | Checkout mandiri                                         |
| **Pro Advanced**    | `pro_advanced`   | Rp 2.490.000    | Langganan tahunan     | **1 tahun**         | **1 tahun**                                         | Checkout mandiri                                         |
| **Enterprise**      | `enterprise`     | Mulai Rp 15 Jt+ | Proyek kustom         | Diatur admin        | Diatur admin                                        | **Konsultasi langsung** (tidak melalui checkout mandiri) |

- **Nama paket** di antarmuka dan dokumen selalu memakai nama di kolom "Paket". Pengenal di kode hanya dipakai di kode, database, dan konfigurasi.
- **Perpanjangan:** Jika masa aktif masih berjalan, +1 tahun ditambahkan **dari tanggal kedaluwarsa yang ada** (sisa hari tidak hangus). Jika sudah lewat, dihitung dari tanggal pembayaran.
- **Upgrade:** Dikenakan harga penuh paket tujuan (tanpa prorata). Masa aktif mengikuti aturan paket tujuan.
- **Pro Basic:** Website aktif selamanya; yang diperpanjang tiap tahun hanya domain kustomnya.
- **Pro Advanced habis masa aktif:** website **terkunci** (Bagian 7.2), tanpa turun ke paket lain, sampai diperpanjang.

### 2.2 Batas Fitur per Paket

| Fitur                                                                         | Uji Coba     | Instan | Pro Basic | Pro Advanced | Enterprise |
| ----------------------------------------------------------------------------- | ------------ | ------ | --------- | ------------ | ---------- |
| Maks. produk/menu                                                             | 7            | 20     | 100       | 300          | 1.000      |
| Maks. kategori                                                                | 5            | 5      | 20        | 50           | 100        |
| Domain kustom                                                                 | ❌           | ❌     | ✅        | ✅           | ✅         |
| Fitur promo (badge, harga coret, flash sale, label tombol kustom)             | ✅ (pameran) | ❌     | ✅        | ✅           | ✅         |
| Katalog marketplace (varian beda harga, galeri multi-foto, tabel spesifikasi) | ✅ (pameran) | ❌     | ❌        | ✅           | ✅         |
| Sistem booking jadwal/reservasi                                               | ✅ (pameran) | ❌     | ❌        | ✅           | ✅         |
| Payment gateway di storefront                                                 | ❌           | ❌     | ❌        | ✅           | ✅         |
| Tanpa watermark "Powered by MeracikWeb"                                       | ❌           | ❌     | ✅        | ✅           | ✅         |

**Prinsip Gating:**

1. **Masa uji coba sengaja memamerkan fitur premium** agar pengguna merasakan nilainya. Saat dipublikasikan, data disesuaikan (disanitasi) dengan paket yang dibeli.
2. **Batas paket ditegakkan di server**, bukan hanya di tampilan. Setiap proses yang menulis ke versi live wajib menyanitasi data sesuai paket.
3. **Storefront menerapkan gating ulang saat ditampilkan** (_defense in depth_), sehingga data yang sudah tersimpan tidak pernah membuka fitur di luar paket.
4. **Satu sumber kebenaran paket.** Harga, batas, dan fitur yang tampil di halaman harga berasal dari konfigurasi yang sama dengan yang ditegakkan sistem.
5. **Item yang diarsipkan tidak dihitung** ke batas produk dan kategori.

---

## 3. Konsep Arsitektur Sistem

### 3.1 Gambaran Umum

Platform adalah **satu aplikasi web multi-tenant** yang sekaligus berperan sebagai landing page, mesin pembuat website, Live Editor, dashboard pelanggan, konsol admin, dan mesin _rendering_ storefront. Seluruh website pelanggan dilayani oleh satu deployment yang sama; yang membedakan tiap tenant hanyalah datanya.

```mermaid
flowchart LR
    U[Pengunjung / UMKM] --> R[Lapisan Routing Domain]
    R --> APP[Aplikasi Web Multi-Tenant]
    APP --> DB[(PostgreSQL)]
    APP --> AUTH[Auth]
    APP --> AI[LLM Generator Konten]
    APP --> MAP[Data Bisnis Maps]
    APP --> CDN[Media CDN]
    APP --> RL[(Penyimpanan Rate Limit)]
    APP --> PG[Payment Gateway - target]
    PG -- Notifikasi --> APP
    ADM[Admin Meracik Web ID] -- Verifikasi pembayaran manual --> APP
    APP --> MAIL[Layanan Email]
    APP --> BOT[Anti-Bot]
    CRON[Penjadwal] --> APP
```

### 3.2 Komponen & Pilihan Teknologi

| Peran               | Fungsi                                                         | Pilihan Acuan                                                                                         |
| ------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Aplikasi web        | Rendering server-side, API, routing multi-tenant               | Next.js (App Router), React, TypeScript, TailwindCSS                                                  |
| Database            | Penyimpanan relasional + JSON, skema dan migrasi sebagai kode  | PostgreSQL dengan Drizzle ORM                                                                         |
| Auth                | Akun, sesi, dan kepemilikan website (website = _organization_) | Better Auth (plugin organization)                                                                     |
| LLM                 | Menyusun konten website terstruktur (JSON)                     | OpenAI                                                                                                |
| Data bisnis         | Mengambil profil bisnis nyata dari peta                        | Google Places API                                                                                     |
| Media               | Unggah, kompresi, dan distribusi gambar                        | Cloudinary                                                                                            |
| Pembayaran          | Checkout dan status pembayaran                                 | **Saat ini:** transfer bank manual + verifikasi admin (Bagian 8.2). **Target:** Midtrans (Bagian 8.3) |
| Email               | Email transaksional                                            | Resend                                                                                                |
| Anti-bot            | Melindungi proses yang memakan biaya                           | Cloudflare Turnstile                                                                                  |
| Rate limit          | Penghitung batas permintaan lintas instance serverless         | Upstash Redis                                                                                         |
| Hosting & penjadwal | Deployment dan tugas terjadwal                                 | Vercel                                                                                                |

### 3.3 Prinsip Arsitektur

- **Multi-tenant berbasis data:** satu kode untuk semua pelanggan; perbedaan tampilan dan isi hanya berasal dari data tenant.
- **Konten terpisah dari tampilan:** data hanya berisi konten mentah; tampilan sepenuhnya urusan komponen UI (lihat Bagian 11).
- **Server sebagai penegak aturan:** semua keputusan bisnis (harga, batas paket, kepemilikan, status) diambil di server.
- **Database hanya diakses server:** browser tidak pernah terhubung langsung ke database. Kontrol akses ditegakkan di lapisan server (Bagian 9).
- **Layanan pihak ketiga dapat diganti:** setiap vendor diakses melalui lapisan yang terisolasi sehingga dapat diganti tanpa mengubah kontrak data.

---

## 4. Konsep Routing Domain

Satu deployment melayani semua tenant. Lapisan routing menentukan website mana yang ditampilkan berdasarkan alamat yang diakses:

| Pola Akses           | Contoh                    | Hasil                                     |
| -------------------- | ------------------------- | ----------------------------------------- |
| Halaman platform     | `meracikweb.id/dashboard` | Halaman aplikasi                          |
| Slug di domain utama | `meracikweb.id/kopisenja` | Storefront tenant `kopisenja`             |
| Subdomain            | `kopisenja.meracikweb.id` | Storefront tenant `kopisenja`             |
| Domain kustom        | `www.kopisenja.com`       | Storefront tenant pemilik domain tersebut |

- **Path cadangan:** path milik platform (dashboard, login, editor, admin, checkout, dll.) dipisahkan dari ruang nama slug agar tidak bentrok.
- **Validasi alamat:** slug dan host hanya boleh berisi karakter yang diizinkan, dan selalu divalidasi sebelum dipakai mencari data.
- **Masa aktif domain:** jika masa aktif domain kustom habis, domain tersebut berhenti dilayani; website tetap dapat diakses lewat subdomain atau slug selama masa aktif website masih berlaku.
- **Cookie sesi platform** tidak pernah dikirim ke domain kustom tenant.

---

## 5. Konsep Data & Single Record Architecture

### 5.1 Entitas Utama

| Entitas            | Fungsi                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------- |
| **Website Bisnis** | Seluruh siklus hidup website (draft, published, terkunci) dalam **satu record per website** |
| **Pengguna**       | Profil pemilik akun                                                                         |
| **Transaksi**      | Riwayat pembayaran (aktivasi, upgrade, perpanjangan)                                        |
| **Event Analitik** | Interaksi pengunjung storefront per tenant                                                  |
| **Jejak Audit**    | Catatan setiap aksi admin dan perubahan status transaksi                                    |

### 5.2 Atribut Kunci Website Bisnis

| Atribut            | Konsep                                                                                                                       |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| Slug               | Pengenal unik dan alamat website, dibuat dari nama bisnis + akhiran acak                                                     |
| Pemilik            | Kosong = belum diklaim. Satu akun boleh memiliki banyak website                                                              |
| Status             | `draft` · `published` · `locked` (kunci manual oleh admin)                                                                   |
| Paket              | Uji Coba · Instan · Pro Basic · Pro Advanced · Enterprise                                                                    |
| Konten Live        | Versi yang dibaca storefront publik                                                                                          |
| Konten Draft       | Versi kerja yang dibaca Live Editor                                                                                          |
| Tampilan           | Pengenal tema/tata letak yang dipakai                                                                                        |
| Batas Uji Coba     | Tanggal berakhirnya masa FOMO                                                                                                |
| Masa Aktif Website | Kosong = aktif selamanya                                                                                                     |
| Masa Aktif Domain  | Batas berlaku domain kustom                                                                                                  |
| Domain Kustom      | Unik per website                                                                                                             |
| Data Dasar         | Nama, kategori, kota, telepon, tautan Maps (untuk pencarian, deduplikasi, dan admin)                                         |
| Data Privat        | Email pembuat, jejak perangkat/IP (dalam bentuk hash), permintaan domain, penanda internal (tidak pernah bisa dibaca publik) |

### 5.3 Konsep Transaksi

- Setiap transaksi memiliki pengenal unik yang juga menjadi nomor pesanan (dan nomor pesanan di payment gateway bila dipakai).
- Status: `pending` → `paid` | `failed` | `expired`.
- Jenis: `activation` | `upgrade` | `renewal`.
- Menyimpan **paket yang dibeli saat transaksi dibuat** sebagai jejak audit, beserta metode dan referensi pembayaran (dari gateway, atau yang dicatat admin pada verifikasi manual).
- Nominal selalu ditentukan server dari konfigurasi paket.

### 5.4 Kontrak Konten Website

Konten disimpan sebagai dokumen JSON dengan kelompok berikut:

| Kelompok        | Isi                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------ |
| Identitas       | Nama, tagline, ikon/logo, gambar utama, warna tema                                               |
| Kontak & Lokasi | Nomor WhatsApp, alamat, tautan Maps, jam operasional, media sosial                               |
| Reputasi        | Rating, jumlah ulasan, daftar ulasan                                                             |
| Katalog         | Kategori, produk/layanan (harga, deskripsi, gambar, varian, add-on, galeri, spesifikasi, durasi) |
| Konten Tambahan | Galeri/lookbook, staf/praktisi, FAQ                                                              |
| Perilaku Toko   | Jenis transaksi (makan di tempat, bungkus/antar, pre-order, dll.)                                |
| Tata Letak      | Urutan seksi, seksi tersembunyi, judul dan deskripsi seksi                                       |
| Pemasaran       | Label promo, diskon, flash sale, keunggulan, label tombol (tergantung paket)                     |

**Aturan Konten:**

1. **Hanya konten mentah.** Tidak ada HTML, kelas CSS, atau gaya visual di dalam konten.
2. **Tanpa data pribadi atau operasional.** Konten dapat dibaca publik, sehingga data privat selalu disimpan terpisah.
3. **Konten dari AI wajib divalidasi dan dinormalisasi** terhadap skema sebelum disimpan.
4. **Bentuk penyimpanan boleh relasional.** Kelompok konten (misalnya katalog) boleh disimpan di tabel relasional, selama kontrak di atas dan isolasi draft vs live (Bagian 5.5) tetap terpenuhi.

### 5.5 Prinsip Data

1. **Satu record, tanpa pindah data.** Perubahan siklus hidup hanya mengubah atribut pemilik, status, paket, dan tanggal pada record yang sama. Konten draft, konten live, dan katalog boleh disimpan di baris turunan yang terikat permanen ke record website; yang dilarang adalah memindahkan website antar tabel saat siklus hidupnya berubah.
2. **Isolasi Draft vs Live, termasuk katalog.** Saat website dibuat, konten live dan draft diisi bersamaan. Setelah itu suntingan (termasuk produk dan kategori) hanya mengubah draft, dan baru tampil di versi live melalui publikasi yang sah.
3. **Tanpa hapus permanen.** Data bisnis, pengguna, dan transaksi tidak pernah dihapus permanen; penghapusan oleh pengguna berarti **arsip** yang dapat dipulihkan. Pengecualian:
   - berkas gambar yang sudah diganti dan tidak dirujuk versi live;
   - permintaan penghapusan data pribadi yang sah menurut UU PDP, yang dipenuhi dengan **anonimisasi** data pribadi tanpa menghapus record bisnis dan transaksi (Bagian 15).
4. **Skema sebagai kode.** Struktur data dikelola sebagai migrasi Drizzle yang terversi dan bersifat aditif.

---

## 6. Konsep Pembuatan Website

### 6.1 Alur

```mermaid
sequenceDiagram
    participant U as Pengguna
    participant LP as Landing Page
    participant SYS as Server
    participant MAP as Data Maps
    participant AI as LLM

    U->>LP: Isi form + verifikasi anti-bot
    LP->>SYS: Data bisnis
    SYS->>SYS: Validasi & verifikasi anti-bot
    SYS->>SYS: Cek duplikat
    alt Sudah pernah dibuat
        SYS-->>LP: Website yang sudah ada
    end
    SYS->>SYS: Cek batas pembuatan
    opt Bisnis ada di Maps
        SYS->>MAP: Cari & cocokkan nama
    end
    SYS->>AI: Susun konten JSON
    SYS->>SYS: Validasi konten, tentukan tampilan awal
    SYS->>SYS: Simpan (live = draft, masa uji 3 hari)
    SYS-->>LP: Alamat website
    SYS--)U: Email "Website Anda sudah siap"
    LP->>U: Buka Live Editor
```

- Pengguna yang sudah masuk membuat website tambahan melalui form dan alur yang sama (tombol "Buat website baru" di dashboard); websitenya langsung terikat ke akunnya dengan masa uji 7 hari.

### 6.2 Dua Mode Input

1. **Bisnis Tersedia di Maps**
   - Pengguna memberikan tautan Google Maps bisnisnya.
   - Sistem mengambil data nyata (nama, tipe, rating, jumlah ulasan, alamat, ulasan) dan **mencocokkan nama** dengan input pengguna. Jika berbeda jauh, pengguna diminta mengonfirmasi nama asli.
   - Jika bisnis tidak ditemukan, proses dihentikan. **Sistem tidak mengarang data bisnis yang mengaku berasal dari Maps.**
   - Hanya ulasan positif terbaik yang diteruskan ke AI, dan kategori disesuaikan dengan tipe bisnis dari Maps.
2. **Belum ada di Maps**
   - Pengguna wajib menuliskan deskripsi bisnis.
   - AI menyusun tagline, jam buka, 4–5 produk/layanan, dan 3 ulasan positif bergaya lokal berdasarkan deskripsi tersebut.

### 6.3 Peran AI

- AI **hanya menghasilkan konten** dalam format JSON sesuai kontrak (tagline singkat, jam operasional, warna tema sesuai industri, jenis transaksi, kategori, produk dengan harga wajar Indonesia, profil staf, ulasan).
- Data faktual dari sumber tepercaya (rating, jumlah ulasan, alamat) **selalu menimpa** hasil AI.
- AI tidak pernah diminta menghasilkan HTML, CSS, atau keputusan tampilan.
- Konten dari Maps, AI, dan input pengguna adalah **data tidak tepercaya**: divalidasi sebelum disimpan dan tidak pernah dijalankan sebagai instruksi.

### 6.4 Desain Awal Otomatis

- **Warna:** dipilih AI secara semantik sesuai industri.
- **Tipe template:** ditentukan dari kategori bisnis (F&B, Retail, Grooming, Service).
- **Tampilan awal:** dipilih secara deterministik oleh aturan server berdasarkan kata kunci kategori, sehingga hasilnya konsisten dan dapat diprediksi.

### 6.5 Strategi Gambar

- Saat pembuatan, sistem **tidak** mengambil foto dari Google (hemat biaya dan menghindari tautan kedaluwarsa). Gambar awal berasal dari koleksi aset kurasi milik platform.
- Foto milik pengguna diunggah melalui editor ke media CDN (Bagian 10.3).

### 6.6 Proteksi Biaya & Anti-Spam

Pemeriksaan disusun dari yang termurah ke yang termahal:

1. Validasi input dan verifikasi anti-bot.
2. Deduplikasi (tautan Maps, atau kombinasi telepon + nama). Jika sudah ada, website yang sudah dibuat dikembalikan tanpa memanggil layanan berbayar.
3. Batas pembuatan: **3 website per perangkat / 24 jam**, **20 per IP / 24 jam** (ramah Wi-Fi bersama, misalnya workshop hingga 20 peserta), dan pembatasan lonjakan permintaan singkat. Penanda perangkat dan IP hanya disimpan dalam bentuk hash.
4. Baru kemudian layanan Maps dan AI dipanggil.
5. Email notifikasi dikirim di latar belakang agar tidak menambah waktu tunggu.

**Target waktu tunggu:** ±4–7 detik (mode Maps), ±2–4 detik (mode deskripsi).

---

## 7. Manajemen Siklus Hidup Website

### 7.1 Diagram Status

```mermaid
stateDiagram-v2
    [*] --> Yatim: Website dibuat (tanpa pemilik, uji coba 3 hari)
    Yatim --> Diklaim: Daftar/Masuk saat checkout (uji coba +7 hari)
    Yatim --> TerkunciFomo: Masa uji coba habis
    TerkunciFomo --> Diklaim: Klaim (uji coba +7 hari)
    Diklaim --> TerkunciFomo: Masa uji coba habis
    Diklaim --> Published: Pembayaran lunas
    TerkunciFomo --> Published: Pembayaran lunas
    Published --> Kedaluwarsa: Masa aktif habis
    Kedaluwarsa --> Published: Perpanjangan lunas
    Published --> TerkunciAdmin: Dikunci admin
    TerkunciAdmin --> Published: Dibuka admin
```

### 7.2 Fase

1. **Yatim Piatu (Unclaimed)**
   Website baru dibuat tanpa pemilik, berstatus draft dengan paket Uji Coba dan masa uji 3 hari. Siapa pun yang memegang tautan editor dapat melihat dan mencobanya. Halaman ini tidak diindeks mesin pencari.

2. **Klaim & Registrasi**
   - Klaim terjadi **saat pengguna memulai checkout**: ia diminta mendaftar atau masuk, lalu website diikat ke akunnya.
   - Klaim bersifat **atomik dan sekali pakai**: hanya berhasil jika website belum memiliki pemilik, dan identitas pemilik diambil dari sesi login.
   - Efek klaim: pemilik terisi, masa uji diperpanjang **7 hari dari saat klaim**, status kembali draft. Website yatim yang sudah melewati masa uji tetap boleh diklaim. Akun yang sudah memiliki website lain tetap boleh mengklaim.
   - **Pemulihan:** pengguna yang kehilangan tautan dapat menemukan websitenya kembali melalui nomor WhatsApp yang didaftarkan (dilindungi anti-bot dan pembatasan permintaan).

3. **Modifikasi**
   - Pengguna menyunting konten di Live Editor atau Dashboard. Semua perubahan masuk ke draft.
   - Setelah diklaim, editor hanya dapat dibuka oleh pemiliknya; pengunjung lain diarahkan ke storefront publik.

4. **Terkunci (Locked)**
   Status terkunci **dihitung dari tanggal setiap kali halaman dibuka**. Tugas terjadwal boleh menyimpan kesimpulan yang sama ke database untuk laporan, tetapi evaluasi saat halaman dibuka tetap yang menentukan. Urutan pemeriksaan:

   | Prioritas | Kondisi                                       | Editor                                             | Storefront Publik                         |
   | --------- | --------------------------------------------- | -------------------------------------------------- | ----------------------------------------- |
   | 1         | Dikunci manual oleh admin                     | Layar terkunci + CTA                               | Layar "sedang dalam pembaruan layanan"    |
   | 2         | Draft dan masa uji coba habis                 | Layar terkunci (uji coba habis) + CTA bayar        | Tidak tersedia (belum pernah dipublikasi) |
   | 3         | Published dan masa aktif habis (Pro Advanced) | Layar terkunci (masa aktif habis) + CTA perpanjang | Layar "sedang dalam pembaruan layanan"    |
   - **Data tidak pernah dihapus.** Dashboard tetap menampilkan website dengan penanda "Terkunci" dan tombol untuk membukanya kembali melalui pembayaran.
   - Website terkunci tidak dapat disunting atau dipublikasi sampai dibuka kembali.
   - Storefront yang terkunci tidak pernah menampilkan katalog kepada pengunjung.

5. **Publikasi (Paid/Published)**
   Pembayaran lunas → draft disanitasi sesuai paket lalu disalin ke versi live, status menjadi published, paket dan masa aktif diatur sesuai Bagian 2.1. Website langsung dapat diakses melalui slug, subdomain, atau domain kustom.

### 7.3 Pengingat FOMO

- Tugas terjadwal harian mencari website draft yang masa ujinya berakhir dalam 24 jam ke depan, lalu mengirim email pengingat.
- Setiap website hanya menerima satu pengingat. Penandanya hanya diset jika email benar-benar terkirim, dan disimpan sebagai data privat.

---

## 8. Konsep Pembayaran & Billing

### 8.1 Mode Pembayaran

| Mode                                        | Status                             | Pemicu aktivasi                              |
| ------------------------------------------- | ---------------------------------- | -------------------------------------------- |
| **Transfer bank manual + verifikasi admin** | **Berlaku saat ini**               | Admin menandai pesanan lunas di konsol admin |
| Payment gateway (Midtrans)                  | Target, setelah akun Midtrans siap | Notifikasi bertanda tangan dari gateway      |

Kedua mode memakai **pesanan, harga, dan prosedur aktivasi yang sama** (Bagian 8.4). Perpindahan mode tidak mengubah kontrak data.

### 8.2 Alur Pembayaran Manual (berlaku saat ini)

```mermaid
sequenceDiagram
    participant U as Pengguna
    participant APP as Aplikasi
    participant SYS as Server
    participant WA as WhatsApp Admin
    participant ADM as Admin Meracik Web ID

    U->>APP: Pilih paket
    APP->>U: Daftar / Masuk
    APP->>SYS: Klaim website
    APP->>SYS: Buat pesanan (website, paket)
    SYS->>SYS: Identitas dari sesi, cek kepemilikan, hitung harga & jenis transaksi
    SYS->>SYS: Simpan transaksi (pending, paket dibekukan, metode transfer manual)
    SYS-->>APP: Nomor pesanan, nominal, rekening tujuan, batas waktu
    APP->>U: Instruksi transfer + tombol konfirmasi WhatsApp
    U->>WA: Kirim bukti transfer + nomor pesanan
    ADM->>SYS: Cari pesanan, cocokkan dengan mutasi rekening
    ADM->>SYS: Tandai lunas (dengan referensi) atau tolak
    SYS->>SYS: Aktivasi (sekali, idempoten) + catat jejak audit
    APP->>SYS: Tanya status pesanan
    SYS-->>APP: Lunas / menunggu verifikasi / gagal / kedaluwarsa
```

1. Aplikasi menampilkan rekening tujuan resmi Meracik Web ID, **nominal tepat**, nomor pesanan, dan batas waktu pembayaran. Instruksi yang sama dikirim lewat email.
2. Tombol konfirmasi membuka WhatsApp admin dengan pesan terformat yang berisi nomor pesanan, nama website, paket, dan nominal.
3. Bukti transfer dikirim lewat WhatsApp dan **tidak disimpan di sistem**. Admin hanya mencatat referensi pembayaran (bank pengirim, nama pengirim, tanggal transfer).
4. Admin hanya dapat **menandai lunas** atau **menolak** pesanan yang sudah ada. Admin tidak dapat mengubah nominal, paket, atau membuat pesanan tanpa permintaan pengguna.
5. Pesanan `pending` yang tidak dikonfirmasi dalam **3 × 24 jam** menjadi `expired`. Pengguna dapat membuat pesanan baru.
6. Masa uji coba tetap berjalan selama pesanan menunggu verifikasi. Website yang terkunci karena masa uji habis langsung terbuka saat pesanannya ditandai lunas.

### 8.3 Alur Payment Gateway (target)

```mermaid
sequenceDiagram
    participant U as Pengguna
    participant APP as Aplikasi
    participant SYS as Server
    participant PG as Payment Gateway

    U->>APP: Pilih paket
    APP->>U: Daftar / Masuk
    APP->>SYS: Klaim website
    APP->>SYS: Buat pesanan (website, paket)
    SYS->>SYS: Identitas dari sesi, cek kepemilikan, hitung harga & jenis transaksi
    SYS->>SYS: Simpan transaksi (pending, paket dibekukan)
    SYS->>PG: Buat sesi pembayaran
    SYS-->>APP: Token pembayaran
    U->>PG: Bayar
    PG->>SYS: Notifikasi bertanda tangan
    SYS->>PG: Konfirmasi status
    SYS->>SYS: Aktivasi (sekali, idempoten)
    APP->>SYS: Tanya status pesanan
    SYS-->>APP: Lunas / menunggu / gagal
    APP->>U: Halaman sukses atau instruksi lanjutan
```

### 8.4 Prinsip

1. **Server menentukan segalanya.** Harga, jenis transaksi (`activation` dari Uji Coba, `upgrade` ke paket lebih tinggi, `renewal` untuk paket yang sama), dan paket yang boleh dibeli ditentukan server. Paket Uji Coba dan Enterprise tidak dapat dibeli lewat checkout mandiri, dan hanya paket yang setara atau lebih tinggi yang ditawarkan.
2. **Identitas dari sesi.** Pembeli harus pemilik website. Proses checkout tidak pernah mengubah kepemilikan website.
3. **Sumber kebenaran pembayaran.** Pada mode manual, satu-satunya sumber kebenaran adalah aksi "tandai lunas" oleh admin yang terautentikasi dan tercatat di jejak audit. Pada mode gateway, aktivasi hanya dipicu oleh notifikasi yang tanda tangannya valid, dan statusnya dikonfirmasi ulang ke gateway.
4. **Klien hanya bertanya, tidak memerintah.** Setelah membayar, aplikasi hanya menanyakan status pesanan. Pada mode gateway, jika notifikasi terlambat, server boleh memeriksa status langsung ke gateway saat ditanya, lalu menjalankan aktivasi yang sama.
5. **Satu prosedur aktivasi.** Semua jalur memanggil satu prosedur yang sama: tandai transaksi lunas (beserta metode dan referensi pembayaran), sanitasi draft sesuai paket, salin ke live, atur status, paket, dan masa aktif, kirim invoice, dan segarkan cache storefront.
6. **Idempoten.** Transaksi yang sudah lunas tidak pernah diproses ulang, sesering apa pun notifikasi, aksi admin, atau pertanyaan status datang.
7. **Pemetaan status (mode gateway):** lunas hanya untuk pembayaran yang berhasil dan lolos pemeriksaan fraud; dibatalkan/ditolak menjadi `failed`; kedaluwarsa menjadi `expired`; menunggu tetap `pending`. Pada mode manual: ditandai lunas → `paid`, ditolak admin → `failed`, lewat batas waktu → `expired`.
8. **Efek samping tidak memblokir.** Kegagalan email atau penyegaran cache tidak boleh membatalkan aktivasi.

---

## 9. Konsep Keamanan & Proteksi Data

### 9.1 Model Akses

| Pihak                          | Hak                                                                                                                      |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| **Publik (tanpa login)**       | Hanya membaca konten live website yang published, dan draft website yang belum diklaim. Tidak pernah membaca data privat |
| **Pemilik**                    | Membaca dan menyunting website miliknya sendiri, melalui server                                                          |
| **Server**                     | Satu-satunya pihak yang mengakses database dan menulis data, setelah memeriksa identitas dan kepemilikan                 |
| **Admin (tim Meracik Web ID)** | Akses penuh melalui konsol admin, dengan setiap aksi tercatat                                                            |

### 9.2 Aturan

1. **Tolak secara default.** Database hanya dapat diakses dari server. Setiap query data tenant dibatasi ke tenant milik sesi, dan setiap aksi dimulai dari "tidak boleh" lalu membuka hanya yang diperlukan. Data publik disajikan melalui proyeksi yang hanya berisi kolom aman.
2. **Identitas selalu dari sesi**, tidak pernah dari data yang dikirim klien.
3. **Kepemilikan dicek sebelum setiap perubahan.** Pengecualian satu-satunya: website yatim boleh disimpan sebagai draft oleh pemegang tautannya, tetapi tidak pernah ke versi live.
4. **Data privat dipisahkan secara fisik** dari konten publik.
5. **Semua input divalidasi** terhadap skema sebelum diproses, dan tidak pernah disisipkan mentah ke dalam query.
6. **Endpoint publik dilindungi** dengan anti-bot dan/atau pembatasan permintaan, terutama yang memakan biaya atau dapat dipakai untuk mencari data.
7. **Tidak mengakses URL bebas dari pengguna.** Sistem hanya mengikuti tautan dari host tepercaya (misalnya Google Maps), melalui API resmi vendor.
8. **Integrasi masuk diverifikasi.** Notifikasi payment gateway wajib bertanda tangan valid; tugas terjadwal wajib membawa rahasia bersama; aksi admin wajib berasal dari akun admin yang terautentikasi.
9. **Penghapusan media** hanya boleh dilakukan oleh pemilik website yang memakai media tersebut. Unggahan ke media CDN hanya melalui server atau unggahan bertanda tangan, tidak pernah unggahan tanpa tanda tangan dari browser.
10. **Rahasia hanya di server.** Kunci layanan pihak ketiga tidak pernah terkirim ke browser.
11. **Pesan error ke pengguna** tidak membocorkan detail internal.
12. **Jejak audit** untuk transaksi dan aksi admin.

---

## 10. Konsep Live Editor & Dashboard

### 10.1 Live Editor

- **Berbasis formulir, bukan website builder.** Formulir input di satu sisi dan pratinjau langsung di sisi lain. Di ponsel, pengguna berpindah antara formulir dan pratinjau.
- **Pratinjau instan.** Setiap perubahan teks, warna, atau tampilan langsung terlihat tanpa memuat ulang halaman.
- **Yang dapat disunting:** identitas, kontak, jam buka, warna, tampilan, produk/menu (beserta varian, add-on, galeri, spesifikasi sesuai paket), kategori, ulasan, FAQ, media sosial, judul seksi, promo, dan label tombol.
- **Susunan halaman:** urutan seksi dapat diatur secara vertikal dan seksi dapat disembunyikan. Seksi tanpa data otomatis disembunyikan.
- **Batas paket terlihat** di editor beserta ajakan upgrade, tetapi tetap ditegakkan di server.
- **Simpan vs Publikasi Ulang:**
  - _Simpan_ hanya mengubah draft.
  - _Publikasi Ulang_ menyalin draft yang sudah disanitasi ke versi live, hanya untuk pemilik website yang sudah dibayar. Jika belum dibayar, pengguna diarahkan ke checkout.

### 10.2 Dashboard

| Area           | Fungsi                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Daftar Website | Semua website milik akun, status, masa aktif, penanda terkunci, hitung mundur uji coba, ringkasan analitik, tombol buat website baru |
| Katalog        | Produk dan kategori (perubahan masuk draft; hapus = arsip yang dapat dipulihkan)                                                     |
| Tampilan       | Mengganti tema dari pilihan yang tersedia untuk kategori bisnis                                                                      |
| Domain         | Status masa aktif website dan domain, pengajuan domain kustom                                                                        |
| Tagihan        | Paket aktif, pesanan dan statusnya, instruksi pembayaran yang masih berjalan                                                         |
| Pengaturan     | Data dasar bisnis                                                                                                                    |
| Bagikan        | Kartu identitas digital dengan QR menuju alamat storefront                                                                           |

- Perubahan konten dari dashboard mengikuti aturan isolasi draft dan publikasi yang sama dengan Live Editor.

### 10.3 Media

- Gambar diunggah ke Cloudinary dengan **batas ukuran 1 MB** dan disajikan dengan format serta kompresi otomatis (WebP/AVIF).
- Setiap gambar menyimpan alamat dan pengenal asetnya, sehingga aset lama dapat dihapus saat diganti, selama tidak dirujuk versi live.

### 10.4 Domain Kustom (Managed Domain)

1. Pemilik paket yang mendukung domain kustom mengajukan domain utama, alternatif, dan kontak.
2. Status pengajuan: `pending` → `processing` → `active` | `rejected`, dengan catatan admin.
3. Admin menerima notifikasi, menyiapkan domain dan DNS, lalu mengaktifkan domain beserta masa aktifnya.
4. Data pengajuan disimpan sebagai data privat.

---

## 11. Konsep Tampilan & Storefront

### 11.1 Decoupling Konten dan Tampilan

- **Konten bersifat mutlak:** AI dan editor hanya menghasilkan konten (teks, harga, URL gambar).
- **Tampilan hanya membaca:** pengenal tampilan menentukan komponen yang dipakai. Semua tampilan dalam satu tipe template membaca **konten yang sama persis**, sehingga pengguna dapat berganti tampilan kapan saja tanpa kehilangan data.
- **Seksi dinamis:** setiap tampilan menyusun seksi berdasarkan urutan dan visibilitas yang diatur pengguna.
- **Warna tema** diterapkan secara dinamis ke seluruh tampilan dari satu warna utama, dengan kontras yang tetap terbaca.

### 11.2 Tipe Template

| Tipe         | Contoh Bisnis                    | Fokus                       |
| ------------ | -------------------------------- | --------------------------- |
| **F&B**      | Kafe, restoran, bakery, minuman  | Menu & pemesanan            |
| **Retail**   | Toko pakaian, elektronik, grosir | Katalog produk & keranjang  |
| **Grooming** | Salon, barbershop, spa, nail art | Layanan & booking           |
| **Service**  | Klinik, bengkel, laundry, agen   | Profil layanan & konsultasi |

Setiap tipe memiliki beberapa pilihan tampilan. Tampilan baru dapat ditambahkan tanpa mengubah kontrak konten.

### 11.3 Mesin Pemesanan WhatsApp

Semua transaksi storefront berujung pada **pesan WhatsApp terformat** ke nomor pemilik bisnis.

| Tipe     | Mekanisme                                                      | Mode                                                                                  |
| -------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| F&B      | Keranjang + kustomisasi produk (varian, add-on)                | Makan di tempat (nomor meja), bungkus/antar, pre-order (tanggal ambil & kartu ucapan) |
| Retail   | Tinjau cepat produk, keranjang multi-barang, varian beda harga | Ambil sendiri, pengiriman, layanan ke rumah                                           |
| Grooming | Pemilihan layanan & jadwal                                     | Booking via WhatsApp                                                                  |
| Service  | Profil praktisi, daftar layanan & harga                        | Booking/konsultasi via WhatsApp                                                       |

### 11.4 Elemen Storefront Lain

- **SEO & berbagi:** judul dan deskripsi halaman, kartu pratinjau media sosial (logo atau gambar utama), alamat kanonis (domain kustom jika ada), dan data terstruktur bisnis lokal.
- **Watermark** "Powered by MeracikWeb" untuk paket yang tidak memiliki hak menghapusnya.
- **Analitik tenant:** mencatat kunjungan halaman dan klik WhatsApp dengan pengenal pengunjung anonim yang berganti harian, lalu ditampilkan di dashboard pemilik.

---

## 12. Konsep Konsol Admin

- Hanya dapat diakses oleh akun tim Meracik Web ID yang terdaftar sebagai admin.
- Fitur:
  - metrik ringkasan (website, konversi, pendapatan);
  - daftar semua tenant dan transaksi;
  - **verifikasi pembayaran manual**: daftar pesanan menunggu verifikasi, tandai lunas (dengan referensi pembayaran) atau tolak (Bagian 8.2);
  - pengelolaan tenant: status termasuk kunci manual, paket, domain kustom, masa aktif website dan domain, masa uji coba, pengajuan domain.
- Setiap perubahan oleh admin dilakukan melalui server dan tercatat dalam jejak audit (siapa, kapan, apa, nilai sebelum dan sesudah).

---

## 13. Email Transaksional

| Email                 | Pemicu                                     | Penerima                  |
| --------------------- | ------------------------------------------ | ------------------------- |
| Website siap          | Website selesai dibuat                     | Pembuat (email dari form) |
| Pengingat FOMO        | ≤ 24 jam sebelum masa uji coba berakhir    | Pemilik / pembuat         |
| Instruksi pembayaran  | Pesanan dibuat pada mode pembayaran manual | Pemilik                   |
| Invoice / kuitansi    | Pembayaran lunas                           | Pemilik                   |
| Pengajuan domain baru | Pemilik mengajukan domain kustom           | Admin                     |

Email tujuan diambil dari akun pemilik terlebih dahulu, lalu dari email pembuat yang disimpan sebagai data privat. Kegagalan email tidak boleh menggagalkan proses utama.

---

## 14. Prinsip Pengembangan

1. **Satu record, satu siklus hidup.** Website tidak pernah dipindah antar penyimpanan; siklus hidupnya hanya berubah melalui atribut status, pemilik, paket, dan tanggal.
2. **Konten murni.** Konten hanya berisi data mentah, tanpa unsur tampilan dan tanpa data privat.
3. **Sederhana untuk UMKM.** Pengeditan berbasis formulir dengan pratinjau langsung, bukan website builder bebas. Satu-satunya interaksi susun-ulang adalah urutan seksi.
4. **Draft dulu, live kemudian.** Versi live hanya berubah melalui publikasi yang sah atau aktivasi pembayaran, selalu setelah sanitasi paket.
5. **Server adalah penegak aturan.** Harga, batas paket, identitas, dan kepemilikan diputuskan di server; tampilan hanya memberi petunjuk.
6. **Tidak ada yang hilang.** Tidak ada hapus permanen untuk data bisnis, pengguna, dan transaksi.
7. **Satu sumber kebenaran.** Konfigurasi paket, satu prosedur aktivasi pembayaran, dan satu kontrak konten dipakai bersama oleh semua bagian sistem.
8. **Aman sejak rancangan.** Akses ditolak secara default, data privat dipisahkan, dan setiap integrasi masuk diverifikasi.
9. **Teruji di titik berisiko.** Logika yang menyangkut uang, batas paket, validasi konten AI, dan siklus hidup wajib memiliki pengujian otomatis yang dijalankan sebelum setiap rilis.
10. **Bebas error sebelum rilis.** Pemeriksaan tipe dan build harus bersih; error tidak boleh diabaikan untuk mempercepat rilis.
11. **Vendor dapat diganti.** Layanan pihak ketiga diakses melalui lapisan terisolasi agar penggantian vendor tidak mengubah kontrak data maupun alur bisnis.
12. **Privasi sejak rancangan.** Data pribadi dikumpulkan seminimal mungkin, disimpan sesuai kebijakan retensi, dan hak subjek data menurut UU PDP dapat dipenuhi.

---

## 15. Privasi & Retensi Data

- Kebijakan privasi untuk pengguna: [`docs/kebijakan-privasi.md`](kebijakan-privasi.md) (draf, wajib ditinjau ahli hukum sebelum dipublikasi).
- Kebijakan retensi dan penghapusan data internal: [`docs/retensi-data.md`](retensi-data.md).
- Prinsip "tanpa hapus permanen" (Bagian 5.5) berlaku untuk record bisnis. Permintaan penghapusan data pribadi yang sah dipenuhi dengan anonimisasi sesuai kebijakan retensi.
- Data uji dan fixture di repositori wajib sintetis; data merchant asli tidak pernah masuk repositori, issue, atau PR.

---

## 16. Riwayat Perubahan Dokumen

| Versi | Tanggal          | Perubahan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ----- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3.0   | 10 Desember 2026 | Ditetapkan sebagai blueprint acuan tunggal dan disimpan di repositori. Nama produk MeracikWeb dan domain `meracikweb.id`. Teknologi: PostgreSQL + Drizzle ORM dan Better Auth (menggantikan Supabase/RLS), Cloudinary dipertahankan, Upstash Redis untuk rate limit. Pengenal paket di kode. Pro Advanced habis → terkunci. Pembayaran manual dengan verifikasi admin sebagai mode sementara (Bagian 8.2). Klarifikasi penyimpanan relasional dan isolasi draft katalog. Arsip sebagai bentuk hapus. Konsol admin dan email instruksi pembayaran. Privasi dan retensi (Bagian 15). |
