# 🌿 MeracikWeb — Master Product Roadmap & Versioning Specification

> **Platform SaaS CMS instan untuk UMKM Indonesia**
> _Dari profil Google Maps menjadi toko WhatsApp yang siap pesan, dalam hitungan menit._

| Atribut                | Keterangan                                                                                                                                                                                                                                                                  |
| :--------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dokumen                | `docs/versioning.md`                                                                                                                                                                                                                                                        |
| Revisi roadmap         | 6 Desember 2026, R2: tanpa codename (versi angka saja); urutan `v1.1.x` disusun ulang supaya user journey blueprint bisa dijalankan **lokal** secepatnya; verifikasi _local-first_. R3 (hari yang sama): rebaseline `v1.1.0` ke `main` `ef8ef14` setelah merge `dev` (§7.4) |
| Baseline produk        | **`v1.0`**: commit `e98476f` di `main` (tag `v1.0.0` dibuat bersama rilis `v1.1.0`, `KD-12`). `main` sekarang `ef8ef14` = `v1.0` + merge `dev` (PR #230, #231), belum di-tag (§3.4)                                                                                         |
| Milestone berikutnya   | **`v1.1.0` — Arsip Katalog & Kebersihan Rebrand** ([rancangan](v1.1/v1.1.0-design.md), brief [Agen A](v1.1/agent-prompt-v1.1.0-a.md) + [Agen B](v1.1/agent-prompt-v1.1.0-b.md), dua agen paralel), lalu **`v1.1.1`–`v1.1.2`: user journey blueprint berjalan lokal**        |
| Platform               | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui + Base UI, PostgreSQL + Drizzle ORM (PGlite untuk lokal), Better Auth, Midtrans, OpenAI, Google Places API (New), Resend, penyimpanan S3, Vercel                                                   |
| Domain                 | `meracikweb.id` (platform), `<slug>.meracikweb.id` (`Storefront`), domain kustom per `Tenant`. Lokal: `localhost:3000` dan `<slug>.localhost:3000`                                                                                                                          |
| Zona waktu operasional | `Asia/Jakarta` (WIB)                                                                                                                                                                                                                                                        |
| Status dokumen         | **DISETUJUI** owner, 6 Desember 2026 (codename ditolak, §7.2 `KD-13`)                                                                                                                                                                                                       |
| Pemilik keputusan      | Pemilik proyek (owner)                                                                                                                                                                                                                                                      |

> [!IMPORTANT]
> Growfin Digital sudah berganti nama menjadi **MeracikWeb**. Mesin outreach Python (`/outreach_crew`, CrewAI) **dihentikan**. Semua pengembangan berfokus pada aplikasi Next.js di repositori ini. Blueprint Growfin v2.0/v2.1 tetap menjadi acuan **perilaku produk**. Arsitektur teknis mengikuti ADR 0001–0022 di repositori ini.

## Daftar Isi

- [1. Visi, identitas, dan batasan produk](#1-visi-identitas-dan-batasan-produk)
- [2. Tata kelola versi](#2-tata-kelola-versi)
- [3. Baseline aktual `v1.0`](#3-baseline-aktual-v10)
- [4. Prinsip arsitektur dan Aturan Emas](#4-prinsip-arsitektur-dan-aturan-emas)
- [5. Master roadmap](#5-master-roadmap)
- [6. Keluarga versi](#6-keluarga-versi)
- [7. Keputusan owner](#7-keputusan-owner)
- [8. Keamanan, privasi, dan kebijakan aksi](#8-keamanan-privasi-dan-kebijakan-aksi)
- [9. Quality assurance dan rilis](#9-quality-assurance-dan-rilis)
- [10. Peran dokumen dan sumber kebenaran](#10-peran-dokumen-dan-sumber-kebenaran)
- [Milestone berikutnya](#milestone-berikutnya)

---

## 1. Visi, identitas, dan batasan produk

MeracikWeb mengubah usaha mikro, kecil, dan menengah (UMKM) Indonesia menjadi toko digital yang bisa dipesan lewat WhatsApp (_WhatsApp Commerce / Micro-Store_).

**Strategi akuisisi: _Land and Expand_ tanpa hambatan.** Calon pelanggan langsung melihat pratinjau website usahanya tanpa memilih tema atau warna, lalu terdorong mengklaim dan membayar lewat psikologi FOMO dan IKEA Effect.

### 1.1 Pilar produk

| Pilar               | Nilai bagi merchant                                                                                                                                                   |
| :------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Generate instan     | Website pertama jadi dari data Google Maps atau deskripsi singkat, diracik AI, tanpa formulir panjang.                                                                |
| Toko WhatsApp       | Katalog, keranjang, dan checkout kontekstual (makan di tempat, bungkus, antar, pre-order, layanan ke rumah) yang menghasilkan `Order Summary` siap kirim ke WhatsApp. |
| Editor sederhana    | Formulir di satu sisi dan pratinjau langsung di sisi lain (Aturan Emas #3). Bukan _website builder_ drag-and-drop.                                                    |
| Aman sebelum terbit | Draft tidak pernah bocor ke situs publik sebelum dipublikasikan atau dibayar (Aturan Emas #4).                                                                        |
| Lisensi jelas       | Paket sekali bayar dan paket tahunan dengan masa aktif `siteActiveUntil` / `domainActiveUntil` yang transparan.                                                       |
| Data tidak hilang   | Tidak ada penghapusan permanen. Website yang kedaluwarsa dikunci, bukan dihapus.                                                                                      |

### 1.2 Batasan strategis

- MeracikWeb **bukan** marketplace. Setiap `Tenant` punya `Storefront` sendiri. Pesanan diteruskan ke WhatsApp merchant, dan pencatatan `Order` baru direncanakan untuk versi berikutnya (`GLOSSARY.md`).
- MeracikWeb tidak memproses pembayaran dari pembeli akhir. Midtrans hanya dipakai untuk pembayaran paket merchant ke MeracikWeb.
- AI hanya menghasilkan **data** (teks, harga, URL gambar dari daftar yang diizinkan, kode warna). AI tidak pernah menghasilkan HTML, kelas Tailwind, atau CSS (Aturan Emas #2).
- Tidak ada outreach massal, scraping leads, atau blast WhatsApp otomatis (keputusan A6).
- Tidak ada klaim integrasi yang belum diuji. Fitur seperti booking native dan payment gateway untuk pembeli tetap berstatus `PLANNED` sampai dirancang.

---

## 2. Tata kelola versi

### 2.1 Aturan penamaan

Versi memakai **angka saja**, tanpa codename (`KD-13`).

```text
MeracikWeb v<MAJOR>.<MINOR>.<PATCH> — <Sasaran rilis>
Contoh: MeracikWeb v1.1.0 — Arsip Katalog & Kebersihan Rebrand
Git tag: v1.1.0
```

| Komponen                     | Makna                                                                                                                                                                                                                                          |
| :--------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Major** (`1`)              | Era produk. `v1` = toko UMKM yang andal: siklus hidup blueprint, monetisasi, editor, tema, dan checkout WhatsApp. `v2` dicadangkan untuk operasional merchant (`Order`, pelanggan, promo, booking native) dan disusun lewat ADR saat waktunya. |
| **Minor** (`1.1`, `1.2`)     | Satu **keluarga** kemampuan. Setiap keluarga punya folder `docs/v<MAJOR>.<MINOR>/` berisi `blueprint.md`.                                                                                                                                      |
| **Patch** (`1.1.0`, `1.1.1`) | Satu paket pekerjaan dengan satu sasaran dominan yang bisa diuji, didokumentasikan, dan dirilis terpisah.                                                                                                                                      |

- Rilis yang sudah terbit tidak diberi nomor ulang. Tag tidak pernah ditimpa. Hotfix mendapat nomor patch kosong berikutnya.
- Nomor patch yang **belum dirilis** boleh disusun ulang lewat revisi dokumen ini (contoh: R2, 6 Desember 2026).
- `package.json` `version` disamakan dengan versi produk saat tag, mulai `v1.1.0` (`KD-11`).

### 2.2 Status lifecycle

| Status        | Makna                                                                     |
| :------------ | :------------------------------------------------------------------------ |
| `BASELINE`    | Kondisi kode yang menjadi titik awal penomoran.                           |
| `RELEASED`    | Sudah di-merge ke `main` dan di-tag setelah OK owner.                     |
| `VERIFIED`    | Owner menyatakan hasil uji valid. Hanya owner yang memberi status ini.    |
| `IN PROGRESS` | Rancangan disetujui dan implementasi berjalan.                            |
| `NEXT`        | Rilis berikutnya. Rancangan sudah ada dan disetujui, atau sedang disusun. |
| `PLANNED`     | Scope masa depan yang masih bisa disesuaikan. Rancangan belum ada.        |
| `BLOCKED`     | Menunggu keputusan owner atau rilis lain.                                 |
| `ARCHIVED`    | Tidak dilanjutkan, misalnya `outreach_crew`.                              |

Jangan menulis yang direncanakan seolah sudah selesai. Status `RELEASED` hanya dicatat berdasarkan tag yang benar-benar ada.

### 2.3 Disiplin scope

Setiap patch punya:

- satu sasaran dominan;
- dokumen rancangan (`docs/v<MAJOR>.<MINOR>/vX.Y.Z-design.md`) berisi kondisi saat ini, scope dan anti-scope, perubahan data, skenario uji, keputusan owner, dan rencana rollback;
- brief agen (`docs/v<MAJOR>.<MINOR>/agent-prompt-vX.Y.Z.md`);
- satu GitHub issue yang menautkan keduanya.

Perbaikan kecil di luar scope dicatat sebagai temuan (`F-xx`, bernomor global), tidak diselipkan. Pengecualiannya adalah "perbaikan bawaan" yang disebut eksplisit di rancangan.

---

## 3. Baseline aktual `v1.0`

Diverifikasi 6 Desember 2026 dari kode di `main` commit `e98476f`.

### 3.1 Kapabilitas aktual

| Area              | Kondisi                                                                                                                                                                                                                                                                                          |
| :---------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Struktur          | Satu aplikasi Next.js dengan _feature slices_ `src/features/*` dan route groups `(marketing)`, `(auth)`, `(dashboard)`, `(storefront)`, `api/` (ADR-0008).                                                                                                                                       |
| Data              | PostgreSQL + Drizzle (`src/db/schema/`, `migrations/`). `Tenant` = tabel Better Auth `organization`. Draft dan publish `Storefront` dipisah sebagai dua baris `storefront_configs`. Katalog relasional: `products`, `categories`, `product_variants`, `variant_options`.                         |
| Auth & onboarding | Email/password + Google (Better Auth; verifikasi email dikirim tetapi tidak wajib untuk login). **Daftar dulu**, lalu onboarding 2 langkah: impor link Google Maps atau isi manual. Konten awal dari OpenAI, dengan fallback katalog kosong bila AI gagal. Satu `Tenant` per akun (ADR-0007 §4). |
| Storefront        | Mesin blok 3 region (Header, Sections, Footer). **Satu tema aktif: Roast Craft.** Akses lewat `<slug>.meracikweb.id` (lokal `<slug>.localhost`), `/site/[slug]`, dan domain kustom. Pratinjau draft `/preview/[tenantSlug]` hanya untuk pemilik.                                                 |
| Editor            | `/dashboard/editor`: formulir + pratinjau iframe (`postMessage`), urutan blok naik/turun, undo/redo, autosave draft, Publish dan Discard.                                                                                                                                                        |
| Katalog           | Produk dengan status `active`/`draft`/`archived`, SKU, stok, varian dengan `+Rp`, galeri, spesifikasi, ekspor CSV. **Hapus produk dan kategori masih permanen.**                                                                                                                                 |
| Billing           | Tier `starter`/`growth`/`scale`/`enterprise`. Midtrans Snap dengan nominal dihitung server dan diverifikasi (webhook + `/api/checkout/verify`). `subscription_payments`. **Scale = Rp 2.460.000 seumur hidup** (berbeda dari blueprint).                                                         |
| Analitik          | 5 jenis event, `Visitor Hash` harian, atribusi UTM.                                                                                                                                                                                                                                              |
| i18n              | `Platform UI` dan `Storefront Chrome` dalam Indonesia (default) dan Inggris (next-intl). Bahasa diatur per `Tenant`.                                                                                                                                                                             |
| Kualitas          | `pnpm ci` = oxlint + knip + typecheck + Vitest (unit, integrasi PGlite, komponen browser). CI di GitHub Actions.                                                                                                                                                                                 |
| Lokal             | `pnpm dev` = server PGlite berkas (`.temp/db`) + migrasi otomatis + `next dev`. Semua env di `src/lib/env.ts` wajib terisi (boleh dummy untuk layanan yang tidak dipakai). Panduan: [menjalankan-lokal.md](menjalankan-lokal.md).                                                                |

### 3.2 Celah terhadap blueprint

Perbandingan lengkap blueprint vs `0ef9edd` vs `v1.0` ada di [v1.1/blueprint.md §2](v1.1/blueprint.md#2-hasil-diagnosis-6-desember-2026). Ringkasnya:

- **Tertinggal dari blueprint:**
  - generate tanpa akun, klaim, FOMO, dan lock;
  - harga Pro Advanced tahunan;
  - isolasi draft katalog;
  - multi-bisnis;
  - 20 tema dan warna AI;
  - checkout `PRE_ORDER` / `HOME_SERVICE`;
  - arsip, bukan hapus.
- **Lebih baik dari blueprint dan `0ef9edd`:**
  - keamanan billing;
  - skema relasional;
  - auth;
  - i18n;
  - CI;
  - routing domain;
  - analitik yang ramah privasi.

### 3.3 Status tag

Repositori belum punya git tag, `README.md`, atau `CHANGELOG.md`. Disetujui (`KD-12`): tag `v1.0.0` pada `e98476f` dibuat bersama penutupan rilis `v1.1.0`, setelah OK tag owner. `CHANGELOG.md` dibuat di rilis `v1.1.0`. `README.md` menyusul (`F-09`).

### 3.4 Perubahan setelah baseline (R3)

Pada 6 Desember 2026, branch `dev` milik kolaborator di-merge ke `main` (PR #230, lalu PR #231). `main` sekarang `ef8ef14`. Isinya (PR #169, #184, #193, #194, #202, #217, #229, ADR-0015–0021):

| Area          | Perubahan                                                                                                                                                                                                                                                                                              |
| :------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Onboarding    | _Business-first_ (ADR-0021): data usaha diisi sebelum daftar; cek link Maps dan slug tanpa login (rate limit IP); seed AI dan `Tenant` dibuat setelah daftar; layar `Draft Preview` → `Choose Plan & Pay` → `Published Storefront`; Publish editor untuk `Tenant` belum bayar diarahkan ke pembayaran. |
| Server Action | `next-safe-action` (`publicActionClient`, `authActionClient`, `tenantActionClient` di `src/lib/safe-action.ts`); hasil `SafeActionResult`, bukan `ActionResult<T>` (ADR-0019).                                                                                                                         |
| Form & editor | TanStack Form; store editor Zustand per provider (ADR-0018).                                                                                                                                                                                                                                           |
| Infrastruktur | Rate limit dan cache Upstash dengan fallback memori (ADR-0016); klien HTTP dan resolusi Maps yang diperkeras (ADR-0017); email React Email (ADR-0015).                                                                                                                                                 |
| Data          | Migrasi `organization.time_zone` (WIB/WITA/WIT, ADR-0020).                                                                                                                                                                                                                                             |
| Storefront    | Filter katalog lewat URL state (PR #184); event jendela `growfin:*` hilang.                                                                                                                                                                                                                            |
| Kualitas      | CI dipecah per job; `knip` mengabaikan biner `playwright`.                                                                                                                                                                                                                                             |

Perubahan ini dianggap bagian dari baseline `v1.1.0`. Tag `v1.0.0` tetap di `e98476f` (`KD-12`). `CHANGELOG.md` `v1.1.0` mencatatnya di bagian "Diwarisi dari `dev`" (R3-2).
---

## 4. Prinsip arsitektur dan Aturan Emas

### 4.1 Aturan Emas pengembangan (dari blueprint, tetap mengikat)

|  #  | Aturan                                    | Penerapan di arsitektur `v1`                                                                                                                                    |
| :-: | :---------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- |
|  1  | **Dilarang memindahkan data antar tabel** | Baris `organization` dibuat sekali lalu hanya di-`UPDATE`. Klaim menambah baris `member`. Publish memperbarui baris `storefront_configs` berstatus `published`. |
|  2  | **Kemurnian JSON**                        | Output AI dan JSON `storefront_configs` hanya berisi data mentah. `themeColor` adalah nilai hex tervalidasi, bukan kelas.                                       |
|  3  | **Editor berbasis formulir**              | Tidak ada page builder drag-and-drop. Tombol naik/turun diperbolehkan.                                                                                          |
|  4  | **Isolasi draft vs publish**              | Halaman publik hanya membaca data `published`, termasuk snapshot katalog (`v1.1.4`).                                                                            |

### 4.2 Prinsip teknik

1. **Porting perilaku, bukan kode.** Kode di commit `0ef9edd` hanya rujukan perilaku. Implementasinya mengikuti `CODING_STANDARDS.md`, design system, dan ADR.
2. **Server otoritatif.** Nominal pembayaran, batas paket, kepemilikan `Tenant`, dan status siklus hidup dihitung di server (`src/features/billing/policy.ts`, `requireActiveTenantContext()`).
3. **Evaluasi saat baca, cron hanya menyimpan.** Kedaluwarsa dan kunci dihitung saat permintaan. Cron hanya mempersistenkan status yang sudah disimpulkan kebijakan.
4. **Tidak ada hapus permanen** oleh aksi merchant atau pengunjung.
5. **Bisa dijalankan lokal.** Setiap fitur baru harus bisa diuji end-to-end di `pnpm dev` tanpa layanan berbayar wajib. Layanan eksternal punya mode lokal: kunci uji Turnstile, transport email `console`, Midtrans sandbox, dan fallback AI.
6. **Bahasa domain dari `GLOSSARY.md`** (istilah Inggris) dipakai di kode, uji, dan dokumen. Contoh: `Tenant`, `Storefront`, `Claim`, `Preview Window`.

---

## 5. Master roadmap

| Versi      | Sasaran                                                                                                          | Status                                               |
| :--------- | :--------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------- |
| `v1.0`     | Fondasi MeracikWeb version 1 (rebrand, arsitektur baru)                                                          | `BASELINE` (`e98476f`)                               |
| **`v1.1`** | **Restorasi blueprint: user journey (generate → klaim → kunci → publikasi), harga, isolasi draft, multi-bisnis** | **`NEXT`** ([blueprint keluarga](v1.1/blueprint.md)) |
| `v1.2`     | Tema, warna AI, checkout kontekstual, media                                                                      | `PLANNED` (§6.2)                                     |
| `v1.3`+    | Belum ditentukan (kandidat: `Order` tercatat, promo, booking)                                                    | `PLANNED`                                            |

---

## 6. Keluarga versi

### 6.1 🟡 `v1.1` — Restorasi Blueprint

Detail lengkap ada di [v1.1/blueprint.md](v1.1/blueprint.md). Urutan disusun agar **user journey blueprint bisa dijalankan lokal setelah `v1.1.2`**.

| Sub-versi    | Sasaran                                                                            | Status                                                                               | Bergantung pada    |
| :----------- | :--------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- | :----------------- |
| **`v1.1.0`** | **Arsip Katalog & Kebersihan Rebrand**                                             | **`NEXT`**: [rancangan](v1.1/v1.1.0-design.md) DISETUJUI, rebaseline R3 ke `ef8ef14` | —                  |
| `v1.1.1`     | Generate Tanpa Akun & Klaim _(journey fase 1–3)_                                   | `PLANNED` (rancangan disusun setelah `v1.1.0` di-tag **dan** keputusan `F-30`)       | `v1.1.0`           |
| `v1.1.2`     | Preview Window, Lock & Cron Siklus Hidup _(journey fase 4)_                        | `PLANNED`                                                                            | `v1.1.1`           |
| `v1.1.3`     | Harga Blueprint, Perpanjangan Tahunan & Kunci Paket Habis _(journey fase 5 penuh)_ | `PLANNED`                                                                            | `v1.1.2`           |
| `v1.1.4`     | Snapshot Katalog Terpublikasi (Aturan Emas #4)                                     | `PLANNED`                                                                            | `v1.1.0`, `v1.1.3` |
| `v1.1.5`     | Multi-Bisnis per Akun                                                              | `PLANNED`                                                                            | `v1.1.1`           |
| `v1.1.6`     | Paritas Impor Google Maps & Gambar Awal                                            | `PLANNED`                                                                            | `v1.1.1`           |

**Tonggak "journey lokal":** setelah `v1.1.2`, alur lengkap bisa dicoba di `pnpm dev` dengan harga yang ada sekarang:

```text
landing → generate tanpa akun → /demo/[slug] (hitung mundur 3 hari) → daftar + klaim (+7 hari)
→ edit di dashboard → kunci saat jendela habis → bayar (Midtrans sandbox) → published
```

Harga blueprint menyusul di `v1.1.3`.

**Gerbang keluarga `v1.1`:** verifikasi end-to-end [v1.1/blueprint.md §11](v1.1/blueprint.md#11-verifikasi-end-to-end-keluarga) lulus dan `0` temuan P0/P1 terbuka.

### 6.2 🟤 `v1.2` — Tema, Warna & Checkout (`PLANNED`)

Blueprint keluarga (`docs/v1.2/blueprint.md`) disusun saat `v1.1` mendekati selesai. Rancangan awalnya dicatat di sini supaya tidak hilang.

| Sub-versi | Sasaran                            | Isi awal                      | Bergantung pada   |
| :-------- | :--------------------------------- | :---------------------------- | :---------------- |
| `v1.2.0`  | Warna AI & pemilihan tema otomatis | Lihat rincian di bawah tabel. | `v1.1`            |
| `v1.2.1`  | Paritas `Fulfillment Mode`         | Lihat rincian di bawah tabel. | `KD-08`           |
| `v1.2.2`  | Pipeline media                     | Lihat rincian di bawah tabel. | `v1.1.4`, `KD-04` |
| `v1.2.3`+ | Port tema, satu per patch          | Lihat rincian di bawah tabel. | `v1.2.0`          |

**`v1.2.0` — Warna AI & pemilihan tema otomatis**

- `themeColor` (pola hex ketat) masuk skema JSON seed OpenAI.
- Palet diturunkan di lapisan tema dengan penjaga kontras WCAG AA (port niat `generateThemePalette` dari `0ef9edd`), dan bisa diubah di editor.
- Pemetaan deterministik `Business Type` / kategori / `googlePlaceTypes` → tema default (port `template-resolver.ts`).
- Label terminologi per jenis usaha ("Kapster", "Mekanik", "Dokter") sebagai `Storefront Chrome` i18n.

**`v1.2.1` — Paritas `Fulfillment Mode`**

- Tambah `PRE_ORDER` (tanggal dan jam ambil wajib, teks kartu ucapan opsional) dan `HOME_SERVICE` (alamat, waktu opsional).
- Merchant memilih mode aktif per `Tenant`.
- `Order Summary` WhatsApp memuat field baru.
- Hapus field lawas `fbType`.

**`v1.2.2` — Pipeline media**

- Batas 1 MB.
- Kompresi WebP di browser sebelum unggah.
- Penyajian AVIF/WebP lewat `next/image`.
- Gambar lama hanya dihapus bila tidak dirujuk snapshot terpublikasi.

**`v1.2.3`+ — Port tema**

- Setiap tema lama (FnB: classic, modern, premium, artisan, elegant, bold, vibrant; Retail: urban, editorial, tech, dark, fresh, artisan; Grooming; Service) di-port sebagai `ThemeManifest` mesin 3 region.
- Urutan: FnB classic/modern/premium → Retail urban/fresh/tech → sisanya.

---

## 7. Keputusan owner

### 7.1 Keputusan yang sudah diambil

| Id  | Tanggal    | Keputusan                                                                                                                                                                 |
| :-- | :--------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A1  | 6 Des 2026 | Siklus hidup website mengikuti blueprint: generate tanpa akun → Unclaimed (3 hari) → Claim (+7 hari) → Modifikasi → Locked → Published.                                   |
| A2  | 6 Des 2026 | Harga mengikuti blueprint: Rp 299rb seumur hidup; Rp 999rb seumur hidup + `.com` 1 tahun; Rp 2.490.000 per tahun; Enterprise mulai Rp 15 jt.                              |
| A3  | 6 Des 2026 | Aturan Emas #4 dipertahankan dan diperluas ke katalog.                                                                                                                    |
| A4  | 6 Des 2026 | Penguncian mengikuti blueprint (`LockedScreen`, tanpa hapus, pembayaran membuka kunci).                                                                                   |
| A5  | 6 Des 2026 | Produk dan kategori diarsipkan, tidak dihapus permanen (untuk saat ini).                                                                                                  |
| A6  | 6 Des 2026 | `outreach_crew` dihentikan. Tidak ada jalur ingest outreach.                                                                                                              |
| A7  | 6 Des 2026 | OpenAI Responses API sebagai penyedia LLM (sudah berjalan).                                                                                                               |
| A8  | 6 Des 2026 | Rebranding ke MeracikWeb (`meracikweb.id`). Penamaan Growfin dibersihkan.                                                                                                 |
| A9  | 6 Des 2026 | Dokumen pengembangan berbahasa Indonesia dengan versi angka (tanpa codename). Pelaksanaan lewat brief agen + satu GitHub issue per rilis. ADR tetap berbahasa Inggris.    |
| A10 | 6 Des 2026 | Semua usulan default `KD-01`–`KD-12` disetujui, kecuali `KD-13` (codename) yang ditolak. Rinciannya di [v1.1/blueprint.md §7.2](v1.1/blueprint.md#72-keputusan-keluarga). |
| A11 | 6 Des 2026 | Prioritas: user journey blueprint bisa dicoba **lokal** secepatnya. Keputusan teknis turunan didelegasikan ke penyusun dokumen dan dicatat sebagai R2 (§7.3).             |

### 7.2 Keputusan tingkat roadmap

| Id      | Pertanyaan                                                              | Hasil                                                            |
| :------ | :---------------------------------------------------------------------- | :--------------------------------------------------------------- |
| `KD-11` | Apakah `package.json` `version` disamakan dengan versi produk saat tag? | **Disetujui**, mulai `v1.1.0`.                                   |
| `KD-12` | Apakah commit `e98476f` di-tag `v1.0.0` sebagai baseline?               | **Disetujui**; dibuat bersama penutupan `v1.1.0` setelah OK tag. |
| `KD-13` | Codename per keluarga versi?                                            | **Ditolak.** Versi angka saja.                                   |

### 7.3 Revisi R2: keputusan turunan atas delegasi owner (A11)

| Id   | Keputusan                                                                                                                                                                                                                                                                              | Alasan                                                                                       |
| :--- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| R2-1 | Urutan `v1.1.x` disusun ulang (§6.1): generate + klaim (`v1.1.1`) dan lock (`v1.1.2`) didahulukan; harga (`v1.1.3`), snapshot (`v1.1.4`), multi-bisnis (`v1.1.5`) menyusul.                                                                                                            | Journey bisa dicoba lokal paling cepat. Harga sekarang sudah cukup untuk mencoba pembayaran. |
| R2-2 | `KD-05` direvisi: multi-bisnis **tidak lagi** wajib sebelum generate/klaim. Sampai `v1.1.5`, akun yang sudah memiliki `Tenant` **tidak bisa mengklaim** `Tenant` kedua; ia mendapat pesan jelas dan desainnya tetap aman sampai Preview Window habis.                                  | Journey utama (akun baru) tidak membutuhkan multi-bisnis.                                    |
| R2-3 | **Verifikasi _local-first_:** sesi uji owner dijalankan di `pnpm dev` lokal, bukan Vercel Preview. Push branch dan PR hanya dilakukan saat penutupan rilis setelah OK owner.                                                                                                           | Sesuai prioritas A11, dan menghindari risiko `F-08` selama pengembangan.                     |
| R2-4 | `F-03`: jadwal cron basi dihapus di `v1.1.0`; cron baru dibuat di `v1.1.2`. `F-05`: item arsip tidak dihitung ke batas paket (D1 rancangan `v1.1.0`). `F-08`: sebelum **push pertama**, owner memastikan env Vercel Preview memakai `DATABASE_URL` berbeda dari produksi (gerbang G4). | Keputusan temuan yang didelegasikan owner.                                                   |
| R2-5 | Email di lokal: transport `console` (tautan verifikasi dan klaim dicetak di log server), hanya di luar produksi. Dikerjakan sebagai perbaikan bawaan `v1.1.1` (`F-10`).                                                                                                                | Tanpa ini, klaim lintas perangkat dan email "website siap" tidak bisa dicoba lokal.          |

### 7.4 Revisi R3: rebaseline setelah merge `dev`

Atas permintaan owner (6 Desember 2026) untuk memperbarui rancangan dan brief ke `main` terbaru.

| Id   | Keputusan                                                                                                                                                                                                                                             | Alasan                                                                                                                 |
| :--- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| R3-1 | `v1.1.0` di-rebaseline ke `main` `ef8ef14`. Dua agen mengerjakan ulang di branch baru dari `main` terbaru. Branch putaran pertama (`feat/v1.1.0-arsip-katalog`, `feat/v1.1.0-rebrand`, basis `9655cc6`) dibekukan sebagai rujukan dan tidak di-merge. | Uji merge menghasilkan 38 file konflik, termasuk file yang dihapus di `main`. Arsitektur action dan form juga berubah. |
| R3-2 | Tag `v1.0.0` tetap di `e98476f`. Perubahan `dev` dicatat di `CHANGELOG.md` `v1.1.0` bagian "Diwarisi dari `dev`".                                                                                                                                     | Tag tidak ditulis ulang; riwayat tetap jujur.                                                                          |
| R3-3 | Setiap agen membandingkan `origin/main` dan `origin/dev` di preflight dan sebelum push. Bila ada perubahan baru yang menyentuh file miliknya: STOP dan lapor (`F-31`).                                                                                | Mencegah konflik besar terulang.                                                                                       |
| R3-4 | `F-30` (ADR-0021 vs ADR-0022) diputuskan owner sebelum rancangan `v1.1.1`. Sampai saat itu `v1.1.0` tetap berjalan.                                                                                                                                   | `v1.1.0` tidak menyentuh onboarding.                                                                                   |

---

## 8. Keamanan, privasi, dan kebijakan aksi

### 8.1 Kebijakan aksi minimum

| Tingkat          | Contoh                                                                      | Aturan                                                                                      |
| :--------------- | :-------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------ |
| R0 baca          | Melihat dashboard, pratinjau, situs publik                                  | Cek kepemilikan `Tenant` untuk data draft.                                                  |
| R1 ubah draft    | Edit produk, simpan draft editor                                            | Hanya pemilik `Tenant` aktif. `Tenant` terkunci menolak perubahan (mulai `v1.1.2`).         |
| R2 dampak publik | Publish, arsip/pulihkan produk, klaim                                       | Konfirmasi di UI untuk aksi massal. Hasil terlihat dan bisa dibatalkan (pulihkan).          |
| R3 uang          | Checkout paket, aktivasi, perpanjangan                                      | Nominal dihitung server. Verifikasi Midtrans (signature + `gross_amount`) wajib. Idempoten. |
| R4 terlarang     | Hapus permanen `Tenant`/produk/kategori; pembayaran otomatis tanpa merchant | Tidak ada jalur di kode.                                                                    |

### 8.2 Baseline privasi dan keamanan

- Data uji dan fixture **wajib sintetis**. Jangan memakai nama usaha, nomor WhatsApp, email, atau transaksi merchant asli di repo, PR, atau issue.
- PII tidak disimpan di JSON konten merchant (`storefront_configs`, metadata). Email kontak memakai kolom khusus; IP dan perangkat hanya disimpan dalam bentuk hash.
- Secret hanya di env (`src/lib/env.ts`, `.env.example` berisi placeholder; `.env.local` tidak di-commit). Tidak pernah di commit, log, atau pesan error ke klien.
- Transport email `console` dilarang aktif di produksi (divalidasi di `src/lib/env.ts`).
- Konten dari Google Places, AI, dan input pengunjung adalah **data tidak tepercaya**. Divalidasi Zod sebelum disimpan, dan tidak pernah dieksekusi sebagai instruksi.
- Domain kustom tidak menerima cookie sesi platform (ADR-0013).

---

## 9. Quality assurance dan rilis

### 9.1 Gerbang penerimaan (berlaku setiap rilis)

| Gerbang                   | Pemeriksaan                                                                                                                                                                                                                                                                                |
| :------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G0 — Scope & baseline     | Rancangan disetujui owner. Commit baseline, `pnpm ci` baseline, dan migrasi terakhir tercatat.                                                                                                                                                                                             |
| G1 — Fungsional           | Semua skenario uji di rancangan lulus di lokal, dengan bukti.                                                                                                                                                                                                                              |
| G2 — Regresi              | `pnpm ci` hijau, ditambah skenario regresi inti (§9.3).                                                                                                                                                                                                                                    |
| G3 — Keamanan & kegagalan | Akses lintas `Tenant`, input tidak valid, injeksi pada konten AI/Places, idempotensi webhook, batas paket, error tidak bocor.                                                                                                                                                              |
| G4 — Operasional          | Migrasi aditif + SQL rollback tertulis. Env baru ada di `.env.example`, `src/lib/env.ts`, dan [menjalankan-lokal.md](menjalankan-lokal.md). Dampak biaya API (OpenAI/Places/Resend) dicatat. **Sebelum push pertama:** owner memastikan `DATABASE_URL` Vercel Preview ≠ produksi (`F-08`). |
| G5 — Dokumentasi & rilis  | Status rancangan, blueprint keluarga, dokumen ini, spec dan `GLOSSARY.md` terkait diperbarui. OK owner untuk push, merge, dan tag.                                                                                                                                                         |

### 9.2 Severity dan keputusan rilis

| Severity | Makna                                                                                             | Keputusan                                        |
| :------- | :------------------------------------------------------------------------------------------------ | :----------------------------------------------- |
| P0       | Bypass keamanan, data hilang, pembayaran salah, akses lintas `Tenant`, draft bocor ke publik      | Blokir rilis.                                    |
| P1       | Alur inti tidak jalan (generate, klaim, editor, publish, checkout), perhitungan harga/batas salah | Blokir rilis.                                    |
| P2       | Fungsi sekunder terganggu, ada jalan keluar aman                                                  | Boleh rilis dengan catatan dan target perbaikan. |
| P3       | Kosmetik atau perbaikan kecil                                                                     | Backlog.                                         |

### 9.3 Skenario regresi inti

Wajib dijalankan sebelum menutup rilis, lewat uji otomatis bila ada; bila tidak, manual di `pnpm dev` lokal.

| Id     | Skenario                                                                                                                                                   |
| :----- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- |
| REG-01 | Registrasi email + onboarding (Maps dan manual) menghasilkan `Tenant` draft dengan katalog seed.                                                           |
| REG-02 | Edit di `/dashboard/editor`, simpan draft, Publish; situs publik berubah hanya setelah Publish.                                                            |
| REG-03 | CRUD produk dan kategori, filter, ekspor CSV.                                                                                                              |
| REG-04 | Checkout Midtrans sandbox untuk aktivasi; verifikasi (`/api/checkout/verify` di lokal, webhook di Preview/produksi) mengubah `Tenant` menjadi `published`. |
| REG-05 | `Storefront` publik: katalog, keranjang, `Order Summary` WhatsApp per `Fulfillment Mode`.                                                                  |
| REG-06 | Domain: subdomain (`<slug>.localhost` di lokal), `/site/[slug]`, `www` → apex, slug yang dicadangkan.                                                      |
| REG-07 | Analitik: event terekam, dashboard overview menampilkan angka.                                                                                             |
| REG-08 | Bahasa: ganti ID/EN di platform; `Storefront` mengikuti bahasa `Tenant`.                                                                                   |

### 9.4 Alur rilis (_local-first_)

1. **Rancangan → persetujuan owner → GitHub issue** (label `ready-for-agent`) yang menautkan rancangan dan brief.
2. **Pelaksana bekerja di worktree/branch terpisah** (`docs/agents/worktrees.md`), tidak pernah langsung di `main`.
3. **Migrasi** dibuat dengan `pnpm db:generate`, ditinjau manual, bersifat aditif, dan diuji di PGlite. SQL rollback ditulis di rancangan.
4. **`pnpm ci` hijau di lokal.**
5. **Sesi uji owner di lokal.** Owner menjalankan `pnpm dev` dari branch rilis ([menjalankan-lokal.md](menjalankan-lokal.md)) dan mengikuti satu daftar langkah dari agen. Agen memverifikasi hasilnya dari database lokal (PGlite di `127.0.0.1:5432`) dan log server, bukan hanya dari klaim.
6. **OK push dari owner.** Untuk push pertama, owner juga mengonfirmasi `F-08`. Agen lalu push branch dan membuka PR. Ingat: `pnpm build` menjalankan `db:migrate`, jadi setiap deploy Vercel (termasuk Preview) memigrasi database env tersebut. CI GitHub harus hijau.
7. **OK merge dari owner.** Merge ke `main` memicu deploy dan migrasi produksi. Smoke produksi dilakukan sesudahnya.
8. **OK tag dari owner**, lalu `git tag vX.Y.Z`, push tag, dan catat rilis di `CHANGELOG.md`.
9. **Rollback:** Vercel _Instant Rollback_ ke deployment sebelumnya, ditambah SQL rollback bila migrasi perlu dibalik. Data baru tidak dihapus tanpa rekonsiliasi.

---

## 10. Peran dokumen dan sumber kebenaran

### 10.1 Peran dokumen

```text
growfin-digital/
├── AGENTS.md                         # Pintu masuk agen: daftar dokumen wajib
├── CODING_STANDARDS.md               # Standar kode (Inggris)
├── GLOSSARY.md                       # Bahasa domain (Inggris, istilah dipakai apa adanya)
├── CHANGELOG.md                      # Riwayat rilis aktual (dibuat saat v1.1.0)
└── docs/
    ├── versioning.md                 # Roadmap & tata kelola versi (dokumen ini)
    ├── aturan-pengembangan.md        # SOP wajib manusia & agen
    ├── menjalankan-lokal.md          # Panduan menjalankan & menguji journey di lokal
    ├── TESTING_STANDARDS.md          # Standar uji (Inggris)
    ├── adr/                          # Keputusan arsitektur (Inggris), termasuk ADR-0022
    ├── specs/                        # Spesifikasi per area produk (Inggris)
    ├── agents/                       # Konvensi issue tracker, label, worktree
    ├── v1.1/                         # Keluarga v1.1: blueprint, rancangan & brief per rilis
    │   ├── blueprint.md
    │   ├── v1.1.0-design.md
    │   ├── agent-prompt-v1.1.0-a.md  # Agen A (integrator)
    │   └── agent-prompt-v1.1.0-b.md  # Agen B (paralel)
    └── v1.2/                         # Keluarga v1.2 (disusun nanti)
```

### 10.2 Aturan sumber kebenaran

1. **Fakta implementasi dan rilis:** kode di `main`, git tag, hasil CI, bukti uji, dan konfirmasi owner.
2. **Arah produk dan urutan rilis:** dokumen ini.
3. **Detail per keluarga dan rilis:** `docs/v<MAJOR>.<MINOR>/blueprint.md` dan `vX.Y.Z-design.md`. Bila berbeda dari roadmap, dicatat di rancangan dan diselaraskan di sini.
4. **Keputusan arsitektur:** `docs/adr/`. Bila rancangan bertentangan dengan ADR, rancangan harus menyebut ADR yang digantikan, dan status ADR diperbarui.
5. **Bahasa domain:** `GLOSSARY.md`. Istilah baru ditambahkan di sana sebelum dipakai di kode.
6. **Spesifikasi area** (`docs/specs/`) diperbarui oleh rilis yang mengubah area tersebut, dalam PR yang sama.
7. **Blueprint Growfin v2.0/v2.1** adalah acuan perilaku historis. Bila ada perbedaan, keputusan owner (§7) dan ADR-0022 yang berlaku.

---

## Milestone berikutnya

1. **`v1.1.0` — Arsip Katalog & Kebersihan Rebrand.** Rancangan disetujui dan di-rebaseline ke `ef8ef14` (R3); dikerjakan ulang dua agen paralel di branch baru (§8.1–§8.2 rancangan). Sesi agen putaran pertama dihentikan. Langkah owner: buka dua sesi Claude Code, satu dengan [brief Agen A](v1.1/agent-prompt-v1.1.0-a.md) dan satu dengan [brief Agen B](v1.1/agent-prompt-v1.1.0-b.md), memakai nomor issue `v1.1.0`; teruskan laporan selesai Agen B ke Agen A.
2. **`v1.1.1` — Generate Tanpa Akun & Klaim.** Owner memutuskan `F-30` (ADR-0021 vs ADR-0022) lebih dulu. Rancangan dan brief disusun setelah `v1.1.0` di-tag, mengikuti pola dokumen `v1.1.0`, dengan isi dari [v1.1/blueprint.md §6.2](v1.1/blueprint.md#62-v111--generate-tanpa-akun--klaim-a1).
