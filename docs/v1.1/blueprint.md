# 🟡 MeracikWeb `v1.1` — Restorasi Blueprint di Atas Arsitektur `v1`

> **Implementation blueprint keluarga `v1.1.x`** (`docs/v1.1/blueprint.md`)
> _Baseline pendahulu: `v1.0` (commit `e98476f`, tag `v1.0.0` dibuat bersama penutupan `v1.1.0`). Diagnosis diperbarui R3 terhadap `main` `ef8ef14`._
> _Keputusan arsitektur: [ADR-0022](../adr/0022-blueprint-lifecycle-restoration-on-v1-architecture.md)_

| Atribut            | Keterangan                                                                                                                                                                                                                                                                                                                                                                                                 |
| :----------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status keluarga    | **`NEXT`**: `v1.1.0` punya [rancangan](v1.1.0-design.md) **DISETUJUI** (rebaseline R3 ke `ef8ef14`) dan dua brief paralel: [Agen A](agent-prompt-v1.1.0-a.md) (arsip katalog, integrator) dan [Agen B](agent-prompt-v1.1.0-b.md) (rebrand). Rilis berikutnya dirancang setelah `v1.1.0` di-tag. `v1.1.1` juga menunggu keputusan `F-30`.                                                                   |
| Acuan resmi        | Arah produk dan urutan rilis: [versioning.md §6.1](../versioning.md#61--v11--restorasi-blueprint). SOP: [aturan-pengembangan.md](../aturan-pengembangan.md). Menjalankan lokal: [menjalankan-lokal.md](../menjalankan-lokal.md). Perilaku produk: Blueprint Growfin v2.0/v2.1 dan commit `0ef9edd`.                                                                                                        |
| Tanggal penyusunan | 6 Desember 2026. R2 pada hari yang sama: tanpa codename, urutan rilis demi journey lokal, verifikasi _local-first_. Menggantikan rencana berbahasa Inggris `docs/specs/blueprint-restoration-plan.md` (dihapus). R3 pada hari yang sama: diagnosis diperbarui setelah merge `dev` → `main` (PR #230, #231), lihat §2 dan [versioning.md §7.4](../versioning.md#74-revisi-r3-rebaseline-setelah-merge-dev). |
| Pemilik keputusan  | Pemilik proyek (owner)                                                                                                                                                                                                                                                                                                                                                                                     |
| Urutan kerja       | `v1.1.0` → `v1.1.1` → `v1.1.2` (**tonggak journey lokal**) → `v1.1.3` → `v1.1.4` → `v1.1.5` → `v1.1.6`. Pekerjaan paralel hanya dengan OK owner dan bila file yang disentuh tidak beririsan (§5).                                                                                                                                                                                                          |

---

## 1. Visi, sasaran, dan batasan keluarga

### 1.1 Sasaran keluarga `v1.1.x`

`v1.1` mengembalikan mesin pertumbuhan dan aturan bisnis blueprint yang hilang saat penulisan ulang Growfin → MeracikWeb. Fondasi teknis `v1` tetap dipakai, karena terbukti lebih aman dan lebih rapi. Yang dikembalikan:

- **user journey** generate tanpa akun → klaim → Preview Window → lock → publish, yang **bisa dicoba lokal** (prioritas A11);
- harga blueprint, termasuk paket tahunan;
- isolasi draft yang mencakup katalog;
- arsip sebagai pengganti hapus permanen;
- multi-bisnis per akun;
- paritas impor Google Maps.

Kemewahan visual (tema, warna AI, checkout kontekstual, media) ditangani keluarga `v1.2`.

### 1.2 Batasan strategis dan anti-scope keluarga

- **Porting perilaku, bukan kode.** Kode `0ef9edd` hanya dibaca (`git show 0ef9edd:<path>`). Tidak di-checkout, cherry-pick, atau revert. Tidak ada Supabase client, tabel `business_demos`, pola service-role, hex mentah, atau string Indonesia hard-coded yang kembali.
- **Cacat lama dilarang ikut** (§8).
- **Tidak ada hapus permanen** `organization`, `products`, `categories`, maupun objek storage yang dirujuk snapshot terpublikasi.
- **Setiap rilis bisa diuji end-to-end di `pnpm dev`** tanpa layanan berbayar wajib ([menjalankan-lokal.md](../menjalankan-lokal.md)).
- **Bukan scope `v1.1`:**
  - tema tambahan, `themeColor`, `PRE_ORDER`/`HOME_SERVICE`, dan pipeline media (masuk `v1.2`);
  - `Order` tercatat, promo, dan booking native;
  - outreach (A6).

---

## 2. Hasil diagnosis (6 Desember 2026, diperbarui R3)

Dibandingkan empat kondisi: Blueprint v2.0/v2.1, commit `0ef9edd` (sebelum rebranding), `v1.0` (`e98476f`), dan `main` `ef8ef14` (`v1.0` + merge `dev` lewat PR #230 dan #231: PR #169, #184, #193, #194, #202, #217, #229, ADR-0015–0021).

**Arti label (perubahan dari `0ef9edd` ke `main` `ef8ef14`):**

- 🟢 **Membaik**: `main` lebih baik dari `0ef9edd`.
- 🔴 **Regresi**: dulu ada, sekarang hilang atau melemah.
- 🟡 **Campuran**: ada yang membaik, ada yang melemah.
- ⚪ **Netral**: tidak berubah berarti, atau berubah sesuai keputusan owner.

| Aspek                                 | Blueprint                                                                           | `0ef9edd`                                                               | `v1.0` (`e98476f`)                              | `main` (`ef8ef14`)                                                                                                                                                                               |                   Penilaian                    |
| :------------------------------------ | :---------------------------------------------------------------------------------- | :---------------------------------------------------------------------- | :---------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------: |
| Database & auth                       | Supabase                                                                            | Supabase, service-role key melewati RLS                                 | PostgreSQL + Drizzle, Better Auth               | Sama                                                                                                                                                                                             |                       🟢                       |
| Keamanan billing                      | —                                                                                   | Nominal dari klien, `gross_amount` tidak dicek, lifetime diberi 1 tahun | Nominal dihitung server + diverifikasi          | Sama; tombol Publish editor untuk `Tenant` belum bayar diarahkan ke `Choose Plan & Pay` (ADR-0021)                                                                                               |                       🟢                       |
| Keamanan action & HTTP                | —                                                                                   | Route handler + service-role                                            | Server Action dengan helper manual              | `next-safe-action` (`tenantActionClient`, ADR-0019); rate limit Upstash dengan fallback memori (ADR-0016); klien HTTP aman SSRF (ADR-0017)                                                       |                       🟢                       |
| i18n, CI, analitik                    | —                                                                                   | `localStorage` lang, `bun test` tanpa CI, `visitor_id` permanen         | next-intl, CI, hash harian + UTM                | Ditambah zona waktu `Tenant` WIB/WITA/WIT (ADR-0020); CI dipecah per job                                                                                                                         |                       🟢                       |
| LLM                                   | Gemini                                                                              | OpenAI (+ fallback Gemini)                                              | OpenAI, JSON schema ketat                       | Sama                                                                                                                                                                                             |                    ⚪ (A7)                     |
| Jalur akuisisi                        | Generate tanpa akun → demo publik                                                   | ✅ + Turnstile + rate limit                                             | ❌ wajib daftar dulu                            | _Business-first_: data usaha diisi sebelum daftar (cek link Maps dan slug tanpa login), tetapi seed AI dan `Tenant` baru dibuat setelah daftar. Pratinjau publik tanpa akun **ditolak** ADR-0021 |      🟡, bertentangan dengan A1 (`F-30`)       |
| Pratinjau → bayar → terbit            | Demo → "Simpan Desain" → bayar                                                      | ✅                                                                      | Dashboard → Settings › Billing                  | Layar `Draft Preview` → `Choose Plan & Pay` → `Published Storefront` (`/onboarding/preview`, `/onboarding/publish`)                                                                              |                       🟢                       |
| Klaim, FOMO 3→7 hari, cron pengingat  | Ya                                                                                  | ✅                                                                      | ❌ (kolom dihapus ADR-0006)                     | ❌                                                                                                                                                                                               |                       🔴                       |
| `locked` + `LockedScreen`             | Ya                                                                                  | ✅ dievaluasi saat baca                                                 | ❌ status ada di tipe saja                      | ❌                                                                                                                                                                                               |                       🔴                       |
| Paket 3                               | Rp 2.490.000 per tahun                                                              | ✅ sesuai                                                               | Scale Rp 2.460.000 seumur hidup                 | Sama dengan `v1.0`                                                                                                                                                                               |                       🔴                       |
| Fitur per paket                       | Varian +Rp, galeri, spesifikasi di Pro Advanced; promo dan harga coret di Pro Basic | ✅ `PACKAGE_LIMITS` + `tier-sanitizer`                                  | Varian +Rp dan harga coret aktif di semua paket | Sama dengan `v1.0`                                                                                                                                                                               | 🔴 (belum diputuskan; bahan `v1.1.3`/`v1.1.4`) |
| Isolasi draft katalog                 | Ya                                                                                  | ✅ (katalog di JSON draft)                                              | ❌ edit produk langsung live                    | ❌ (hanya Publish editor yang di-gate)                                                                                                                                                           |                       🔴                       |
| Tanpa hapus permanen                  | Ya                                                                                  | ✅ untuk website                                                        | Produk dan kategori dihapus permanen            | Sama dengan `v1.0`                                                                                                                                                                               |                 🔴 (`v1.1.0`)                  |
| Multi-bisnis                          | Ya                                                                                  | ✅                                                                      | ❌ dibatasi satu `Tenant`                       | ❌, kini ditegakkan eksplisit di onboarding (`already_has_tenant`), sejalan dengan R2-2                                                                                                          |                 🔴 (`v1.1.5`)                  |
| Tema & warna AI                       | 13 tema + `themeColor`                                                              | 20 tema + `themeColor`                                                  | 1 tema, tanpa warna AI                          | Sama                                                                                                                                                                                             |                  🔴 (`v1.2`)                   |
| Checkout `PRE_ORDER` / `HOME_SERVICE` | Ya                                                                                  | ✅                                                                      | ❌                                              | ❌                                                                                                                                                                                               |                  🔴 (`v1.2`)                   |
| Impor Maps                            | Text search + fuzzy                                                                 | Unfurl + `searchText` + ulasan ≥ 4                                      | Link → Place ID, aman SSRF, tanpa ulasan        | Resolusi link lebih kuat; jam buka diimpor otomatis; tetap tanpa ulasan dan pencarian nama                                                                                                       |                 🟡 (`v1.1.6`)                  |
| Gambar awal                           | Aset lokal + Unsplash                                                               | ✅                                                                      | ❌; fallback OG rusak                           | Sama                                                                                                                                                                                             |                       🔴                       |
| Editor                                | Formulir + preview                                                                  | Drawer di halaman demo                                                  | Editor 3 region, undo/redo, autosave            | Ditambah store Zustand per provider (ADR-0018) dan TanStack Form (ADR-0019)                                                                                                                      |                       🟢                       |
| Form onboarding                       | Singkat                                                                             | Dua tab (Maps / manual)                                                 | Satu kartu padat, jam buka 7 hari               | Split 50/50, field ringkas, zona waktu dan jam buka diisi otomatis                                                                                                                               |                       🟢                       |

**Kesimpulan:**

- Fondasi `main` makin kuat, jadi strategi tetap: perilaku blueprint diporting ke atasnya.
- Tiga hasil `dev` bisa dipakai ulang:
  - layar `Choose Plan & Pay` untuk CTA "Aktifkan sekarang" di `v1.1.2`;
  - rate limit Upstash (`src/lib/rate-limit.ts`, sudah punya kebijakan `generate`) untuk `v1.1.1`;
  - onboarding _business-first_ sebagai jalur daftar-dulu.
- Satu konflik arah harus diputuskan owner sebelum `v1.1.1` dirancang: ADR-0021 vs ADR-0022 (`F-30`).

---

## 3. Siklus hidup `Tenant` target

### 3.1 Status

| Status                     | Owner `member` | `status`    | `fomoExpiresAt` | `packageTier` | Siapa yang melihat draft                                                                  | `Storefront` publik             |
| :------------------------- | :------------- | :---------- | :-------------- | :------------ | :---------------------------------------------------------------------------------------- | :------------------------------ |
| **Unclaimed**              | tidak ada      | `draft`     | dibuat + 3 hari | `null`        | Siapa pun yang punya link `/demo/[slug]` (`KD-06`)                                        | 404                             |
| **Claimed draft**          | ada            | `draft`     | klaim + 7 hari  | `null`        | Owner (`/demo/[slug]`, `/dashboard/editor`)                                               | 404                             |
| **Locked (preview habis)** | ada / tidak    | `locked`    | sudah lewat     | `null`        | Owner: `LockedScreen` + thumbnail dashboard. Pengunjung demo unclaimed: layar klaim/kunci | 404                             |
| **Published**              | ada            | `published` | `null`          | terisi        | Owner                                                                                     | Live                            |
| **Locked (paket habis)**   | ada            | `locked`    | `null`          | terisi        | Owner: `LockedScreen` perpanjangan                                                        | `ExpiredSiteScreen` (sudah ada) |

### 3.2 Transisi

| Dari                      | Peristiwa                                 | Ke                                                                                 | Pelaku / seam                                          |
| :------------------------ | :---------------------------------------- | :--------------------------------------------------------------------------------- | :----------------------------------------------------- |
| —                         | Generate tanpa akun                       | Unclaimed                                                                          | `POST /api/generate` (`v1.1.1`)                        |
| —                         | Onboarding daftar-dulu                    | Claimed draft (`fomoExpiresAt` = sekarang + 7 hari)                                | `createStoreOnboardingAction` (`v1.1.1`)               |
| Unclaimed                 | Klaim oleh akun tanpa `Tenant`            | Claimed draft                                                                      | `claimTenantAction` (`v1.1.1`)                         |
| Unclaimed                 | Klaim oleh akun yang sudah punya `Tenant` | Ditolak dengan pesan (R2-2), sampai `v1.1.5`                                       | `claimTenantAction`                                    |
| Unclaimed / Claimed draft | `fomoExpiresAt <= now`                    | Locked                                                                             | Kebijakan saat baca + cron harian (`v1.1.2`)           |
| Locked (unclaimed)        | Klaim                                     | Claimed draft (jendela +7 hari, `status` → `draft`)                                | `claimTenantAction`, sama seperti `0ef9edd` (`v1.1.2`) |
| Claimed draft / Locked    | Aktivasi berbayar                         | Published (`fomoExpiresAt` dikosongkan; snapshot katalog dibekukan mulai `v1.1.4`) | `activateSubscriptionPayment` (`v1.1.2`)               |
| Published (tahunan)       | `siteActiveUntil <= now`                  | Locked, atau tier cadangan (`KD-02`)                                               | Kebijakan saat baca + cron (`v1.1.3`)                  |
| Locked (paket habis)      | Perpanjangan dibayar                      | Published                                                                          | `activateSubscriptionPayment` (`v1.1.3`)               |

Evaluasi saat baca bersifat otoritatif. Cron hanya menyimpan kesimpulan kebijakan, sehingga draft yang sudah kedaluwarsa tidak pernah tampil bisa diedit di sela waktu sebelum cron berjalan.

---

## 4. Konsolidasi perubahan skema

Setiap perubahan dikirim di sub-versi pemiliknya sebagai migrasi Drizzle aditif (§6 [aturan-pengembangan.md](../aturan-pengembangan.md#6-prosedur-mengubah-skema-database)).

| Tabel / tipe                        | Perubahan                                                                                                                                           | Sub-versi |
| :---------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- | :-------- |
| `categories`                        | `archivedAt timestamptz null`                                                                                                                       | `v1.1.0`  |
| `organization`                      | `fomoExpiresAt timestamptz null`, `contactEmail text null`                                                                                          | `v1.1.1`  |
| Tabel baru `generation_attempts`    | `id`, `deviceHash`, `ipHash`, `createdAt` (hash bergaram harian). **R3:** kemungkinan diganti rate limit Upstash yang sudah ada (§6.2)              | `v1.1.1`  |
| `organization`                      | `fomoReminderSentAt`, `lockedAt timestamptz null`, `lockReason text null` (`'preview_expired' \| 'plan_expired'`), indeks `(status, fomoExpiresAt)` | `v1.1.2`  |
| `subscription_payments.paymentKind` | Tambah `'tier_renewal'`; indeks `organization(status, siteActiveUntil)`                                                                             | `v1.1.3`  |
| `storefront_configs`                | `catalog jsonb null` (Published Catalog Snapshot, hanya berarti di baris `published`) dan `publishedAt timestamptz null`                            | `v1.1.4`  |

---

## 5. Peta progresi sub-versi (`v1.1.0`–`v1.1.6`)

| Sub-versi    | Fokus                                                                                   |                                                                   Status                                                                    | Dependensi / catatan                                                                                                           |
| :----------- | :-------------------------------------------------------------------------------------- | :-----------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------- |
| **`v1.1.0`** | **Arsip Katalog & Kebersihan Rebrand**                                                  | **`NEXT`**: [rancangan](v1.1.0-design.md) DISETUJUI, brief [A](agent-prompt-v1.1.0-a.md) + [B](agent-prompt-v1.1.0-b.md) (dua agen paralel) | Prasyarat `v1.1.4` (URL gambar di snapshot harus tetap hidup).                                                                 |
| `v1.1.1`     | Generate Tanpa Akun & Klaim _(journey fase 1–3)_                                        |                                                    `PLANNED` (menunggu keputusan `F-30`)                                                    | Membalik ADR-0013 §5 (`/demo`) dan bertentangan dengan ADR-0021 (`F-30`). Perbaikan bawaan `F-10` (transport email `console`). |
| `v1.1.2`     | Preview Window, Lock & Cron Siklus Hidup _(journey fase 4)_ — **tonggak journey lokal** |                                                                  `PLANNED`                                                                  | Butuh `v1.1.1`. Lock `plan_expired` belum termasuk. CTA "Aktifkan sekarang" memakai ulang `Choose Plan & Pay` (ADR-0021).      |
| `v1.1.3`     | Harga Blueprint, Perpanjangan Tahunan & Kunci Paket Habis                               |                                                                  `PLANNED`                                                                  | Butuh `v1.1.2` (memperluas kebijakan lock dan cron).                                                                           |
| `v1.1.4`     | Snapshot Katalog Terpublikasi                                                           |                                                                  `PLANNED`                                                                  | Butuh `v1.1.0` dan `v1.1.3` (aktivasi dan perpanjangan wajib membekukan snapshot). Menutup `F-06`.                             |
| `v1.1.5`     | Multi-Bisnis per Akun                                                                   |                                                                  `PLANNED`                                                                  | Butuh `v1.1.1`. Mencabut pembatasan klaim R2-2.                                                                                |
| `v1.1.6`     | Paritas Impor Google Maps & Gambar Awal                                                 |                                                                  `PLANNED`                                                                  | Berpasangan dengan form landing `v1.1.1`.                                                                                      |

---

## 6. Rincian sub-versi

Rincian ini adalah bahan baku rancangan. Setiap rilis tetap harus punya `vX.Y.Z-design.md` sendiri yang memverifikasi ulang kondisi kode saat dikerjakan.

### 6.1 `v1.1.0` — Arsip Katalog & Kebersihan Rebrand

Lihat [v1.1.0-design.md](v1.1.0-design.md). Ringkasan:

- **Arsip produk:** "Hapus" diganti "Arsipkan" + "Pulihkan", tunggal maupun massal.
- **Arsip kategori:** kolom `categories.archivedAt`, tampilan "Diarsipkan", dan pulihkan.
- **Gambar:** tidak dihapus saat diarsipkan.
- **Batas paket:** tidak menghitung item arsip.
- **Perbaikan bawaan:** `F-01`, `F-03`, dan sisa `F-07` (key keranjang). `F-02` dan event `growfin:*` sudah selesai di `main` (R3).
- **Rebaseline R3:** dikerjakan ulang dari `main` `ef8ef14` di branch baru; branch putaran pertama hanya rujukan (rancangan §8.2).

### 6.2 `v1.1.1` — Generate Tanpa Akun & Klaim (A1)

> [!WARNING]
> **Catatan R3 (`F-30`):** ADR-0021 (diterima saat merge `dev`) menempatkan seed AI dan pembuatan `Tenant` **setelah** autentikasi dan menolak pratinjau publik tanpa akun. Rincian di bawah ini masih mengikuti A1/ADR-0022. Rancangan `v1.1.1` tidak boleh disusun sebelum owner memutuskan arah. Apa pun keputusannya, rancangan `v1.1.1` wajib:
>
> - memakai ulang rate limit Upstash yang sudah ada (`src/lib/rate-limit.ts`, kebijakan `generate`, fallback memori di lokal), alih-alih membuat tabel `generation_attempts` baru, kecuali ada alasan yang dicatat;
> - memakai ulang form _business-first_ (`/onboarding`, `resolve-maps-link`, `slug-availability`) sebagai dasar form generate;
> - memverifikasi ulang semua lokasi kode di bawah terhadap `main` terbaru.

- **Sumber:**
  - Blueprint §1, §4 Jalur 1, §5 fase 1–3, §8 "Dual Input Mode".
  - Rujukan `0ef9edd`:

    | File `0ef9edd`                                          | Perilaku yang diporting                                                                                                                                        |
    | :------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
    | `frontend/app/api/generate/route.ts`                    | Turnstile; dedupe via URL Maps atau telepon + nama; mode Maps/manual; fuzzy `needsConfirmation`; `fomo_expires_at` +3 hari; email "website siap" via `after()` |
    | `frontend/app/api/demo/claim/route.ts`                  | Klaim bersyarat hanya bila belum diklaim; +7 hari                                                                                                              |
    | `frontend/components/main-landing/onboarding-modal.tsx` | Form landing dua tab                                                                                                                                           |
    | `frontend/app/demo/[slug]/page.tsx`                     | Demo publik, guard owner setelah klaim                                                                                                                         |
    | `frontend/components/demo/CountdownTimer.tsx`           | Hitung mundur Preview Window                                                                                                                                   |

- **Lokasi:**
  - `src/app/api/generate/route.ts` (menjadi endpoint publik)
  - `src/features/generator/` (memakai ulang `places-client`, `maps-url`, `openai`, `persistence`)
  - `src/features/auth/` (action klaim, penanganan `?claim=`)
  - route baru `src/app/(storefront)/demo/[slug]/`
  - `src/features/marketing/` (form landing)
  - `src/lib/config/routing.ts` (`demo` ke `RESERVED_SLUGS`, `/demo` ke `ROOT_PLATFORM_PREFIXES`)
  - `src/proxy.ts`
  - `src/lib/email/` + `src/lib/env.ts` (transport email, `F-10`)
- **Kebutuhan:**
  1. **Endpoint `POST /api/generate`:**
     - Body divalidasi Zod: link Maps (pencarian nama menyusul di `v1.1.6`) atau `businessDescription` manual, nama usaha, telepon, kota, email + persetujuan (`KD-07`), dan `turnstileToken`.
     - Verifikasi Turnstile di server. Env baru `TURNSTILE_SECRET_KEY` dan `NEXT_PUBLIC_TURNSTILE_SITE_KEY`. Di lokal memakai kunci uji resmi Cloudflare yang selalu lulus ([menjalankan-lokal.md](../menjalankan-lokal.md)).
     - Terapkan rate limit (kebutuhan 7).
     - Dedupe via `googlePlaceId`, atau telepon ternormalisasi + nama; bila cocok, kembalikan slug yang sudah ada.
     - Dalam satu transaksi, buat `Tenant` **tanpa baris `member`**: `status: 'draft'`, `packageTier: null`, `fomoExpiresAt: now + 3 hari`, `contactEmail`, `storefront_configs` draft + published, dan seed katalog AI (fallback katalog kosong bila AI gagal, seperti onboarding sekarang). Gunakan ulang `persistence.ts`.
     - Kirim slug dan pasang Claim Receipt.
     - Email "website siap" dwibahasa dengan link klaim dikirim setelah respons.
  2. **Re-seed terautentikasi** yang sekarang ada di `POST /api/generate` dipindah ke Server Action (misalnya `reseedTenantCatalogAction`), sesuai `CODING_STANDARDS.md`.
  3. **Claim Receipt:**
     - cookie httpOnly, `SameSite=Lax`, bertanda tangan HMAC, berisi `tenantId` dan masa berlaku;
     - token yang sama dipakai di link email (`/demo/[slug]?claim=<token>`);
     - slug saja **tidak pernah** cukup untuk mengklaim.
  4. **Route `/demo/[slug]`:**
     - merender draft `Storefront` (mesin yang sama dengan `/preview`), dengan header `noindex` dan `frame-ancestors 'self'`;
     - visibilitas sesuai `KD-06`;
     - menampilkan hitung mundur dan CTA "Simpan Desain", yang mengarah ke `/register?claim=<token>`;
     - pemilik diarahkan ke `/dashboard/editor` untuk mengedit (Aturan Emas #3; jangan membangun ulang drawer lama).
     - Kedaluwarsa jendela di rilis ini hanya ditampilkan sebagai hitung mundur yang habis; penguncian penuh ada di `v1.1.2`.
  5. **`claimTenantAction`:**
     - autentikasi pengguna dan verifikasi receipt;
     - dalam satu transaksi: `SELECT … FOR UPDATE` baris `organization`; tolak bila sudah punya owner; **tolak bila akun sudah memiliki `Tenant` lain (R2-2)**, dengan pesan dan saran memakai email lain atau menunggu fitur multi-bisnis; sisipkan `member` owner; `fomoExpiresAt = now + 7 hari`;
     - hapus cookie, set _active organization_, kembalikan `ActionResult`;
     - setelah daftar/login dengan receipt tertunda, klaim berjalan otomatis lalu masuk `/dashboard`.
  6. **`/onboarding` daftar-dulu tetap ada.**
     - `Tenant` yang dibuat di sana diberi `fomoExpiresAt = now + 7 hari`.
     - `DashboardGuard` tidak mengalihkan pengguna yang punya receipt tertunda ke `/onboarding`.
  7. **Rate limit:**
     - burst 3 per 15 detik per perangkat + IP;
     - harian 3 per perangkat dan 20 per IP per 24 jam;
     - disimpan di `generation_attempts` dalam bentuk hash bergaram harian (pola `src/features/analytics/visitor-hash.ts`);
     - IP diambil dari header yang dipercaya platform, bukan hop pertama `x-forwarded-for`;
     - _fail closed_ bila Turnstile gagal; _fail open_ hanya bila store rate limit error setelah Turnstile lulus;
     - di lokal, batas bisa dilonggarkan lewat env khusus non-produksi supaya uji berulang tidak terblokir.
  8. **Landing:** CTA utama "Daftar" diganti form generate dua tab ("Bisnis ada di Google Maps" / "Belum ada di Maps"), dengan tautan sekunder "Sudah punya akun".
  9. **Perbaikan bawaan `F-10`:**
     - env `EMAIL_TRANSPORT` (`resend` | `console`); nilai `console` ditolak saat `NODE_ENV=production`;
     - transport `console` mencetak penerima, subjek, dan tautan (verifikasi, reset, klaim) ke log server tanpa memanggil Resend;
     - semua pengirim email (`src/lib/auth/server.ts`, `src/lib/email/`) lewat satu adapter.
- **Selesai bila:**
  - pengunjung tanpa akun sampai ke `/demo/[slug]` di lokal;
  - klaim berhasil di perangkat yang sama (cookie) maupun berbeda (link dari log `console`);
  - klaim kedua gagal;
  - akun yang sudah punya `Tenant` ditolak dengan pesan jelas.
- **Uji:**
  - integrasi: generate dengan Turnstile/Places/OpenAI di-mock MSW, dedupe, rate limit, balapan klaim (dua klaim serentak → satu berhasil), receipt dimanipulasi, transport email;
  - komponen: form landing dan CTA klaim;
  - uji proxy untuk `/demo`.
- **Spec diperbarui:** `onboarding-and-ai-seeding.md`, `proxy-and-auth-boundary.md`, `marketing-and-public-pages.md`. Catatan ADR-0007 dan ADR-0013. [menjalankan-lokal.md](../menjalankan-lokal.md).

### 6.3 `v1.1.2` — Preview Window, Lock & Cron Siklus Hidup (A4) — tonggak journey lokal

- **Sumber:**
  - Blueprint §3, §5 fase 4.
  - Rujukan `0ef9edd`:

    | File `0ef9edd`                                 | Perilaku yang diporting                                                                 |
    | :--------------------------------------------- | :-------------------------------------------------------------------------------------- |
    | `frontend/app/demo/[slug]/page.tsx` ~L86–108   | Aturan kunci saat baca                                                                  |
    | `frontend/components/demo/LockedScreen.tsx`    | Varian `fomo_expired`; CTA klaim atau checkout                                          |
    | `frontend/app/api/demo/claim/route.ts`         | Klaim membuka kunci ke `draft`                                                          |
    | `frontend/app/api/cron/fomo-reminder/route.ts` | Bearer `CRON_SECRET`; pengingat 24 jam sebelum habis; tandai terkirim hanya bila sukses |
    | `vercel.json` (`0 9 * * *`)                    | Jadwal harian                                                                           |
    | `frontend/lib/email.ts`                        | Email pengingat                                                                         |

- **Lokasi:**
  - `src/features/billing/policy.ts`: tambah `isPreviewExpired`; `isLocked` benar bila `status = 'locked'` atau preview habis.
  - `src/features/storefront/`: `LockedScreen` baru di samping `ExpiredSiteScreen`.
  - `src/features/dashboard/`: `tenant-badges.tsx` sudah mengenal `locked`.
  - route baru `src/app/api/cron/lifecycle/route.ts`, `vercel.json`, `src/lib/email/`.
- **Kebutuhan:**
  1. **Penegakan saat baca.** Semua Server Action yang mengubah data `Tenant` terkunci mengembalikan error `ActionResult`:
     - simpan, publish, dan discard editor;
     - buat, ubah, dan arsip katalog;
     - settings, kecuali billing.
       `/dashboard/editor` dan `/demo/[slug]` menampilkan `LockedScreen`.
  2. **Varian `LockedScreen`:**
     - `preview_expired` + unclaimed → "Klaim website ini";
     - `preview_expired` + claimed → "Aktifkan sekarang" (checkout paket yang ada).
       Semua memakai token design system dan next-intl.
  3. **Klaim `Tenant` terkunci yang belum diklaim** membuka kunci ke `draft` dan memberi +7 hari, mengikuti perilaku `0ef9edd`.
  4. **Cron `GET /api/cron/lifecycle`** (Bearer `CRON_SECRET`, dibandingkan constant-time), harian dan idempoten:
     - (a) pengingat Preview Window untuk `draft` yang habis dalam 24 jam dan `fomoReminderSentAt is null`, dikirim ke email owner atau `contactEmail`; `fomoReminderSentAt` diisi hanya bila kirim sukses;
     - (b) persistenkan `locked` + `lockedAt` + `lockReason = 'preview_expired'`;
     - kembalikan hasil per item tanpa alamat email;
     - di lokal dipicu dengan `curl` ([menjalankan-lokal.md](../menjalankan-lokal.md)).
  5. **Pembayaran dari `locked`** (CTA memakai ulang layar `Choose Plan & Pay` dari ADR-0021) → `published`, kosongkan `fomoExpiresAt`, `lockedAt`, dan `lockReason` (memperluas `activateSubscriptionPayment`).
  6. **Dashboard** tetap menampilkan `Tenant` terkunci beserta thumbnail dan CTA. Tidak ada yang disembunyikan atau dihapus.
  7. **Uji lokal tanpa menunggu 3 hari:** owner menggeser `fomoExpiresAt` lewat Drizzle Studio (`pnpm db:studio`). Tidak ada endpoint "majukan jam" di aplikasi.
- **Selesai bila:**
  - dengan jam beku (uji) dan `fomoExpiresAt` yang digeser (lokal), draft kedaluwarsa tidak bisa diedit sebelum cron jalan, dan cron lalu menyimpan `locked`;
  - pembayaran sandbox membuka kunci;
  - pengingat tidak terkirim dua kali;
  - **journey lengkap bisa dicoba lokal** (§11 langkah 1–4 dan 5 dengan harga sekarang).
- **Spec diperbarui:** `billing-and-tier-architecture.md`, `dashboard-and-analytics.md`, `storefront-engine-and-editor.md`.

### 6.4 `v1.1.3` — Harga Blueprint, Perpanjangan Tahunan & Kunci Paket Habis (A2)

- **Sumber:**
  - Blueprint §1.
  - `0ef9edd`: `frontend/lib/site-config.ts` (harga dan `PACKAGE_LIMITS`).
  - `0ef9edd`: `frontend/app/api/checkout/verify/route.ts` dan `frontend/app/api/midtrans/notification/route.ts`. Perpanjangan dihitung dari tanggal kedaluwarsa saat ini bila masih di masa depan.
  - `0ef9edd`: `LockedScreen` varian `subscription_expired`.
- **Lokasi:**
  - `src/features/billing/{plans,policy,activation,checkout}.ts`
  - `src/db/schema/subscription-payments.ts`
  - cron `lifecycle` (`v1.1.2`)
  - halaman harga dan bantuan marketing, Settings › Plan & Billing, email invoice, i18n
- **Kebutuhan:**
  1. Ubah `PLAN_DEFINITIONS`:
     - `starter` 299000 seumur hidup dan `growth` 999000 seumur hidup + `.com` 1 tahun (tidak berubah);
     - `scale` **2490000**, `durationDays: 365`, `includedDomainYears: 1`, `.com`/`.id`; domain diperpanjang bersama paket;
     - `enterprise` tampil "Mulai Rp 15 jt" / "From Rp 15M", tetap tanpa self-serve;
     - nama tampilan mengikuti `KD-01`: Template Instan / Pro Basic / Pro Advanced / Enterprise; key kanonik tetap.
  2. `calculateCheckoutAmount()`:
     - izinkan **perpanjangan** paket yang sama untuk paket berwaktu, dengan `paymentKind: 'tier_renewal'`;
     - upgrade dari paket seumur hidup ke `scale` dihitung harga penuh (`KD-03`);
     - selisih harga antar paket seumur hidup tetap;
     - downgrade dan Enterprise tetap HTTP 400.
  3. `activateSubscriptionPayment()`:
     - perpanjangan menambah `siteActiveUntil` dan `domainActiveUntil` dari `max(now, tanggal saat ini)` memakai `computeExtendedDate` yang sudah ada;
     - tier cadangan `KD-02` = paket seumur hidup tertinggi yang pernah dibayar. Diturunkan lewat query `subscription_payments`; kolom baru hanya bila query terbukti mahal.
  4. `resolveTenantEntitlements()`: `scale` yang habis menghasilkan hak tier cadangan atau `isLocked`, tidak pernah keduanya.
  5. **Kunci paket habis:**
     - `LockedScreen` varian `plan_expired` → "Perpanjang" (checkout `tier_renewal`);
     - cron menyimpan `lockReason = 'plan_expired'`;
     - cron mengirim pengingat perpanjangan 7 hari sebelum `siteActiveUntil`.
  6. Matriks kapabilitas tetap seperti sekarang kecuali owner meminta mengembalikan flag lama. Perbedaannya dicatat di PR: `pro-basic` lama punya `bookingSystem` dan `promoFeatures`; `pro-advanced` lama punya `advancedVariants` dan `paymentGateway`.
  7. Perbarui `GLOSSARY.md` `Subscription Tier` (nama tampilan dan daftar `_Avoid_`).
- **Selesai bila:**
  - halaman harga, Settings, total checkout, dan invoice menampilkan harga blueprint;
  - perpanjangan memperpanjang kedua tanggal;
  - paket tahunan yang habis terkunci atau turun ke tier cadangan.
- **Uji:** unit `policy.ts` (perpanjangan, tier cadangan, nominal upgrade); integrasi aktivasi (perpanjangan saat aktif dan saat sudah habis) dan cron `plan_expired`.
- **Spec diperbarui:** `billing-and-tier-architecture.md`, `marketing-and-public-pages.md`.

### 6.5 `v1.1.4` — Snapshot Katalog Terpublikasi (A3, Aturan Emas #4)

- **Sumber:**
  - Blueprint §3 dan Aturan Emas #4.
  - Di `0ef9edd`, `/api/dashboard/save` menulis `draft_metadata`, dan promosi ke `metadata` hanya terjadi saat publish atau pembayaran terverifikasi, disertai sanitasi tier.
  - Rujukan: `frontend/app/api/dashboard/save/route.ts`, `frontend/app/api/demo/save/route.ts`, `frontend/lib/tier-sanitizer.ts`, `frontend/app/api/checkout/verify/payment-verification.ts`.
- **Lokasi:**
  - `src/db/schema/storefront.ts`
  - `src/features/editor/actions.ts` (`publishStorefrontDraftAction`)
  - `src/features/billing/activation.ts`
  - `src/features/storefront/loader.ts`: loader publik sekarang membaca `products` berstatus `active` langsung, di sekitar L106 dan L256.
  - `src/features/catalog/actions.ts` (`F-06`)
- **Kebutuhan:**
  1. Tambah `storefront_configs.catalog` (JSONB) dan `publishedAt`. Snapshot berisi kategori tidak terarsip (berurutan) dan produk `active` beserta varian dan opsi, dalam bentuk ternormalisasi yang sudah dipakai komponen `Storefront`.
  2. Bekukan snapshot di transaksi yang sama dengan publish draft config, yaitu di `publishStorefrontDraftAction` dan di `activateSubscriptionPayment` (aktivasi, perpanjangan, upgrade).
  3. Sanitasi tier saat pembekuan, memporting niat `tier-sanitizer.ts` lewat kapabilitas `resolveTenantEntitlements()`:
     - buang `+Rp`, harga coret, atau galeri yang tidak diizinkan tier;
     - potong pada `maxProducts` / `maxCategories`.
  4. Halaman publik `/site/[slug]` dan domain kustom **hanya** membaca snapshot.
     - `/preview`, `/demo`, dan `/dashboard/editor` tetap membaca tabel live (draft).
     - Migrasi mengisi snapshot untuk `Tenant` `published` lama dari katalog live, supaya situs yang sudah ada tidak berubah.
  5. **Keamanan storage (`F-06`):** key objek yang dirujuk snapshot terpublikasi tidak boleh dihapus.
     - `updateProductAction` (`src/features/catalog/actions.ts` ~L842) sekarang langsung menghapus gambar yang diganti; ini harus diubah.
     - Pembersihan ditunda sampai publish berikutnya menghasilkan snapshot yang tidak lagi merujuknya.
  6. Indikator "Ada perubahan yang belum dipublikasi", diturunkan dari `updatedAt` vs `publishedAt`.
  7. Referensi `productId` di analitik tetap bisa diselesaikan untuk produk terarsip (dijamin `v1.1.0`).
- **Selesai bila:**
  - ubah harga produk → `/preview` langsung berubah, `/site` baru berubah setelah Publish;
  - pembayaran aktivasi ikut mempublikasikan draft.
- **Uji:** integrasi PGlite (beku saat publish, beku saat aktivasi, back-fill, sanitasi per tier, key yang dirujuk tidak terhapus); unit pembentuk snapshot.
- **Spec diperbarui:** `storefront-engine-and-editor.md`, `catalog-and-products.md`, `billing-and-tier-architecture.md`.

### 6.6 `v1.1.5` — Multi-Bisnis per Akun (`KD-05`, direvisi R2-2)

- **Sumber:**
  - Blueprint §3 "Relasi Multi-Bisnis".
  - `0ef9edd`: `frontend/app/dashboard/page.tsx` dan `frontend/components/dashboard/BusinessCard.tsx`.
  - Sekarang: `getMerchantTenants()` di `src/features/auth/server.ts` dan switcher statis (ADR-0007 §4).
- **Lokasi:** `src/features/auth/server.ts`, `src/features/dashboard/components/sidebar/`, `DashboardGuard`, `/onboarding` ("Tambah usaha lain"), `claimTenantAction`.
- **Kebutuhan:**
  1. Switcher `Tenant` live yang mengganti _active organization_ Better Auth. Semua query dashboard tetap membaca `Tenant` aktif saja.
  2. Ringkasan "Usaha saya": kartu dengan badge status, hitung mundur Preview Window atau masa paket, dan thumbnail.
  3. Membuat atau mengklaim `Tenant` tambahan diperbolehkan. **Cabut pembatasan klaim R2-2.** Hak dan billing per `Tenant`.
  4. Uji otorisasi lintas `Tenant` untuk setiap action.
- **Selesai bila:** pengguna dengan dua `Tenant` bisa berpindah tanpa kebocoran data, dan klaim `Tenant` kedua berhasil.
- **Spec diperbarui:** `dashboard-and-analytics.md`. Catatan ADR-0007.

### 6.7 `v1.1.6` — Paritas Impor Google Maps & Gambar Awal (`KD-09`, `KD-10`)

- **Sumber:**
  - `0ef9edd` `generate/route.ts` ~L160–330: `places:searchText`, fuzzy `needsConfirmation`, 404 bila tidak ketemu, ulasan rating ≥ 4, tanpa foto.
  - Aset `public/image/...` lama, dilihat dengan:
    ```bash
    git ls-tree -r --name-only 0ef9edd -- frontend/public
    ```
- **Lokasi:**
  - `src/features/generator/places-client.ts`
  - `places-mapper.ts` (`ENTERPRISE_PLACE_FIELD_MASK` belum punya `rating`, `userRatingCount`, `reviews`)
  - `persistence.ts`
  - form landing `v1.1.1`
  - `public/images/storefront/<businessType>/`
- **Kebutuhan:**
  1. Pencarian nama + kota sebagai alternatif link, dengan fuzzy check.
  2. Tambah `rating`, `userRatingCount`, dan `reviews` ke field mask (`KD-10`). Ulasan asli (maks 3, rating ≥ 4) mengisi blok `reviews`. Mode manual: AI membuat 3 ulasan contoh lokal yang positif.
  3. Jangan pernah meminta `photos`.
  4. Gambar awal per `Business Type` dari aset lokal berlisensi jelas. URL Unsplash hanya dari daftar tetap di kode, bukan karangan AI.
- **Spec diperbarui:** `onboarding-and-ai-seeding.md`, `docs/research/google-maps-import.md` (catatan biaya SKU).

---

## 7. Keputusan keluarga

### 7.1 Keputusan owner yang berlaku

Lihat [versioning.md §7](../versioning.md#7-keputusan-owner) (A1–A11, R2-1–R2-5).

### 7.2 Keputusan keluarga

Semua disetujui owner 6 Desember 2026 sesuai usulan (A10), kecuali yang direvisi R2.

| Id      | Pertanyaan                               | Hasil                                                                                                                                                                     | Berlaku di         |
| :------ | :--------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :----------------- |
| `KD-01` | Nama paket                               | Nama blueprint (Template Instan / Pro Basic / Pro Advanced / Enterprise) di `Platform UI`; key kanonik `starter/growth/scale/enterprise` tetap; `GLOSSARY.md` diperbarui. | `v1.1.3`           |
| `KD-02` | Paket tahunan habis                      | Kunci, **kecuali** merchant pernah membayar paket seumur hidup: turun ke paket itu dan situs tetap hidup.                                                                 | `v1.1.3`           |
| `KD-03` | Harga upgrade seumur hidup → tahunan     | Harga penuh; paket seumur hidup jadi cadangan (`KD-02`).                                                                                                                  | `v1.1.3`           |
| `KD-04` | Media                                    | Tetap S3 (`src/lib/storage/`), batas 1 MB, kompresi WebP di browser, sajian `next/image`.                                                                                 | `v1.2.2`           |
| `KD-05` | Multi-bisnis per akun                    | Ya. **Direvisi R2-2:** dikerjakan di `v1.1.5`, setelah journey; sementara itu klaim oleh akun yang sudah punya `Tenant` ditolak dengan pesan.                             | `v1.1.5`           |
| `KD-06` | Visibilitas `/demo/[slug]` belum diklaim | Siapa pun dengan link (`noindex`). Setelah diklaim hanya owner; selain itu dialihkan ke situs publik atau 404.                                                            | `v1.1.1`           |
| `KD-07` | Email saat generate tanpa akun           | Wajib, dengan checkbox persetujuan.                                                                                                                                       | `v1.1.1`, `v1.1.2` |
| `KD-08` | `Fulfillment Mode`                       | Tambah `PRE_ORDER` dan `HOME_SERVICE`; buang `fbType`.                                                                                                                    | `v1.2.1`           |
| `KD-09` | Input Maps                               | Link tetap; pencarian nama + fuzzy ditambah sebagai alternatif.                                                                                                           | `v1.1.6`           |
| `KD-10` | Ulasan dan rating Google asli            | Ya: maks 3 ulasan rating ≥ 4, plus `rating` dan `userRatingCount`.                                                                                                        | `v1.1.6`           |

---

## 8. Cacat lama yang dilarang diporting

| Perilaku `0ef9edd`                                                                                           | Masalah                                                                        | Cara `v1` yang benar                                                  |
| :----------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------- | :-------------------------------------------------------------------- |
| `/api/demo/claim` menerima `slug` dan `user_id` dari body, lalu update dengan service-role key               | Siapa pun bisa mengklaim website orang lain atas nama akun lain                | Sesi + Claim Receipt bertanda tangan + transaksi bersyarat (`v1.1.1`) |
| `checkRateLimit` memuat semua baris 24 jam lalu membandingkan IP dan device ID mentah di `metadata`          | Full scan, PII di JSON merchant, hop pertama `x-forwarded-for` bisa dipalsukan | Hash di `generation_attempts`, IP dari header platform (`v1.1.1`)     |
| Flag cron `fomo_reminder_sent` ditulis ke `metadata`                                                         | Mencampur state sistem ke konten merchant (Aturan Emas #2)                     | Kolom `fomoReminderSentAt` (`v1.1.2`)                                 |
| `/api/checkout` percaya `slug`/`amount` klien; `gross_amount` tidak dicek; paket seumur hidup diberi 1 tahun | Sudah diperbaiki ADR-0011                                                      | Pertahankan modul billing sekarang, hanya diperluas (`v1.1.3`)        |
| Upload Cloudinary unsigned dari klien                                                                        | Siapa pun bisa mengunggah ke akun                                              | Upload lewat server atau signed (`v1.2.2`)                            |
| `LockedScreen`, `ExpiredSiteScreen`, dan email dengan hex mentah + string Indonesia hard-coded               | Melanggar design system dan i18n                                               | Token + next-intl (`v1.1.2`)                                          |
| `metadata` hasil generate menyimpan `userEmail`, `deviceId`, `clientIp`                                      | PII di konten `Storefront`                                                     | Kolom `contactEmail`; tabel attempts ber-hash                         |
| Reserved path `/demo`, `/checkout`, dan default `growfin.my.id` di proxy                                     | Digantikan routing ADR-0013                                                    | Hanya `/demo` dikembalikan lewat `src/lib/config/routing.ts`          |
| Fallback ke `GEMINI_API_KEY`                                                                                 | Penyedia dihentikan (A7)                                                       | OpenAI saja                                                           |

---

## 9. Indeks rujukan `0ef9edd`

| Hal                                          | Path `0ef9edd`                                                                                                                                                                                                                                                  |
| :------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Blueprint saat itu                           | `blueprint.md`                                                                                                                                                                                                                                                  |
| Generate, Turnstile, dedupe, Maps, AI, email | `frontend/app/api/generate/route.ts`                                                                                                                                                                                                                            |
| Rate limit                                   | `frontend/lib/rate-limit.ts`                                                                                                                                                                                                                                    |
| Klaim                                        | `frontend/app/api/demo/claim/route.ts`                                                                                                                                                                                                                          |
| Halaman demo dan aturan kunci                | `frontend/app/demo/[slug]/page.tsx`                                                                                                                                                                                                                             |
| Gating situs publik                          | `frontend/app/site/[slug]/page.tsx`                                                                                                                                                                                                                             |
| Layar kunci dan kedaluwarsa                  | `frontend/components/demo/{LockedScreen,ExpiredSiteScreen,CountdownTimer}.tsx`                                                                                                                                                                                  |
| Editor di halaman demo                       | `frontend/components/demo/editor/*.tsx`                                                                                                                                                                                                                         |
| Simpan draft                                 | `frontend/app/api/{demo,dashboard}/save/route.ts`                                                                                                                                                                                                               |
| Sanitasi tier                                | `frontend/lib/tier-sanitizer.ts`, `frontend/app/api/checkout/verify/payment-verification.ts`                                                                                                                                                                    |
| Harga dan batas                              | `frontend/lib/site-config.ts`                                                                                                                                                                                                                                   |
| Hitungan tanggal perpanjangan                | `frontend/app/api/checkout/verify/route.ts`, `frontend/app/api/midtrans/notification/route.ts`                                                                                                                                                                  |
| Cron FOMO dan email                          | `frontend/app/api/cron/fomo-reminder/route.ts`, `frontend/lib/email.ts`, `vercel.json`                                                                                                                                                                          |
| Palet warna                                  | `frontend/lib/color-utils.ts`, `frontend/components/demo/DynamicThemeProvider.tsx`                                                                                                                                                                              |
| Arketipe dan terminologi                     | `frontend/lib/template-resolver.ts`, `frontend/lib/themes.ts`                                                                                                                                                                                                   |
| Tema                                         | `frontend/components/demo/{fnb,retail,grooming,service}/**`                                                                                                                                                                                                     |
| Mode checkout                                | `frontend/components/demo/fnb/universal/CheckoutModal.tsx`, `frontend/components/demo/retail/universal/RetailCartModal.tsx`, `frontend/components/demo/grooming/universal/GroomingBookingModal.tsx`, `frontend/components/demo/service/ServiceBookingModal.tsx` |
| Media                                        | `frontend/components/dashboard/CloudinaryUploader.tsx`, `frontend/supabase/functions/delete-cloudinary-image/index.ts`                                                                                                                                          |
| Dashboard multi-bisnis                       | `frontend/app/dashboard/page.tsx`, `frontend/components/dashboard/BusinessCard.tsx`                                                                                                                                                                             |
| Form generate landing                        | `frontend/components/main-landing/onboarding-modal.tsx`                                                                                                                                                                                                         |

---

## 10. Temuan dan backlog

Temuan bernomor global (`F-xx`). Diagnosis 6 Desember 2026 pada `e98476f`, diperbarui R3 pada `ef8ef14`. Rentang nomor: `F-11`–`F-19` Agen A, `F-20`–`F-29` Agen B, `F-30`+ penyusun dokumen.

| Id     |    Severity    | Temuan                                                                                                                                                                                                                                                                                     | Status / target                                                                                                                                                                                         |
| :----- | :------------: | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `F-01` |       P2       | Fallback gambar OG `'/image/landing/growfin-logo-icon.png'` di `src/features/storefront/utils/seo.ts` (`resolveStorefrontUrls`, ~L337 pada `ef8ef14`) merujuk file yang tidak ada; preview link rusak untuk toko tanpa logo atau hero.                                                     | `open` → `v1.1.0`                                                                                                                                                                                       |
| `F-02` |       P3       | `src/features/auth/components/login-form.tsx` ~L129 menampilkan "Sign in to Growfin Digital" hard-coded, tanpa i18n.                                                                                                                                                                       | `resolved` di `main` oleh PR #202 (`664c843`): judul login memakai `auth.login.signInTitle`. `v1.1.0` hanya memverifikasi (REB-02).                                                                     |
| `F-03` |       P3       | `vercel.json` menjadwalkan cron `/api/cron/fomo-reminder` yang tidak ada (404 harian). `CRON_SECRET` wajib di `src/lib/env.ts` tapi tidak dipakai kode mana pun.                                                                                                                           | `open` → `v1.1.0` (hapus jadwal, R2-4); route baru di `v1.1.2`                                                                                                                                          |
| `F-04` |       P1       | Produk dan kategori dihapus permanen (`deleteProductAction`, `bulkDeleteProductsAction`, `deleteProductCategoryAction`), melanggar A5.                                                                                                                                                     | `open` → `v1.1.0`                                                                                                                                                                                       |
| `F-05` |       P2       | Batas paket menghitung semua produk, termasuk `archived` (`getTenantCatalogCounts`, `src/features/catalog/queries.ts` ~L37).                                                                                                                                                               | `open` → `v1.1.0` (item arsip tidak dihitung, R2-4)                                                                                                                                                     |
| `F-06` |       P2       | `updateProductAction` langsung menghapus objek storage gambar yang diganti (`deleteProductStorageKeysBestEffort`, ~L608 pada `ef8ef14`). Akan merusak snapshot terpublikasi.                                                                                                               | `open` → `v1.1.4`                                                                                                                                                                                       |
| `F-07` |       P3       | Penamaan internal Growfin: event `growfin:*`, key keranjang `growfin_cart_`, default bucket `growfin-media`, contoh di `CODING_STANDARDS.md`.                                                                                                                                              | Event `growfin:*`: `resolved` di `main` oleh PR #184 (`5c99238`, filter katalog pindah ke URL state). Key keranjang dan contoh `CODING_STANDARDS.md`: `open` → `v1.1.0`. Bucket ditunda (D6 rancangan). |
| `F-08` |  P1 (risiko)   | `pnpm build` menjalankan `db:migrate`. Bila Vercel Preview memakai database produksi, push branch akan memigrasi produksi.                                                                                                                                                                 | `deferred` (R2-3/R2-4): pengembangan _local-first_; owner memastikan `DATABASE_URL` Preview ≠ produksi sebelum push pertama (G4)                                                                        |
| `F-09` |       P3       | Belum ada `README.md`, `CHANGELOG.md`, maupun git tag.                                                                                                                                                                                                                                     | `open` → `CHANGELOG.md` dan tag di `v1.1.0`; README menyusul                                                                                                                                            |
| `F-10` |       P2       | Tidak ada transport email untuk pengembangan. Tanpa kunci Resend asli, tautan verifikasi, reset, dan klaim tidak bisa dilihat di lokal.                                                                                                                                                    | `open` → `v1.1.1` (R2-5)                                                                                                                                                                                |
| `F-20` |       P3       | `knip --cache` gagal: biner `playwright` dipakai di `.github/workflows/ci.yml` tetapi tidak terdaftar (dicatat Agen B putaran pertama).                                                                                                                                                    | `resolved` di `main` (`knip.json` `ignoreBinaries: ["playwright"]`).                                                                                                                                    |
| `F-30` | P1 (keputusan) | ADR-0021 (diterima lewat merge `dev`) menetapkan seed AI dan pembuatan `Tenant` hanya setelah autentikasi, dan menolak pratinjau publik sebelum daftar. ADR-0022 dan rencana `v1.1.1` justru membuat `Tenant` tanpa akun dengan `/demo/[slug]` publik (A1). Keduanya berstatus _Accepted_. | `open` → keputusan owner **sebelum** rancangan `v1.1.1`. Tidak memblokir `v1.1.0`.                                                                                                                      |
| `F-31` |  P2 (proses)   | Pekerjaan paralel di branch `dev` di-merge ke `main` (PR #230, 530 file) saat `v1.1.0` sedang dikerjakan. Branch putaran pertama `v1.1.0` (dari `9655cc6`) menjadi 38 file konflik dan harus dikerjakan ulang (rebaseline R3).                                                             | `open` → mitigasi R3: preflight dan sebelum push, agen membandingkan `origin/main` dan `origin/dev`; owner menyepakati jadwal merge dengan kolaborator.                                                 |

---

## 11. Verifikasi end-to-end keluarga

Langkah 1–4 dan 6 bisa dicoba lokal setelah `v1.1.2`. Langkah 5 dengan harga blueprint setelah `v1.1.3`, dan dengan snapshot setelah `v1.1.4`. Diulang penuh setelah `v1.1.6`.

1. Pengunjung tanpa akun men-generate dari landing dan melihat `/demo/[slug]` dengan hitung mundur 3 hari.
2. Pengunjung mendaftar lewat "Simpan Desain". `Tenant` diklaim, hitung mundur menjadi 7 hari, dan `Tenant` muncul di dashboard (bersama usaha lain milik akun itu, setelah `v1.1.5`).
3. Edit katalog terlihat di pratinjau, bukan di situs publik. Tidak ada yang live sebelum pembayaran.
4. `fomoExpiresAt` digeser ke masa lalu: `Tenant` terkunci saat baca, cron menyimpan status, dan tidak ada pengingat ganda.
5. Membayar paket apa pun (Midtrans sandbox) membuka kunci dan mempublikasikan; mulai `v1.1.4` juga membekukan snapshot. Paket tahunan habis menjadi kunci atau tier cadangan (`KD-02`), dan perpanjangan menambah kedua tanggal.
6. Mengarsipkan dan memulihkan produk/kategori tidak pernah merusak situs live maupun gambarnya.
