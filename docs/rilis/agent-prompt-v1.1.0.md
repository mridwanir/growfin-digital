# Prompt Eksekusi — MeracikWeb `v1.1.0`: Paket, Gating & Arsip Katalog (Agen A)

> Dokumen ini adalah **brief** yang dibaca Agen A. Brief ini sudah memuat persetujuan owner untuk semua langkah di bagian **Wewenang**. Hal di luar itu tetap harus ditanyakan.

> **Status per 10 Desember 2026:** baseline kode `main` `4145fb1`. Dokumen acuan (blueprint v3.0, roadmap, aturan pengembangan) ada di PR `docs/reset-blueprint`. Pasangan brief ini adalah [agent-prompt-v1.1.1.md](agent-prompt-v1.1.1.md): Agen B memindahkan media ke Cloudinary secara paralel. Agen A adalah **integrator** `v1.1.0`.

## Cara menjalankan

Sesi Claude Code baru dengan worktree sendiri. Basisnya `main` terbaru bila PR `docs/reset-blueprint` sudah di-merge; bila belum, `origin/docs/reset-blueprint`. Nama branch: `feat/v1.1.0-paket-arsip`.

| Pesan         | Ketik                                                                                                                                                                                        |
| :------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (mode plan) | `Baca docs/rilis/agent-prompt-v1.1.0.md beserta sumber kebenarannya, jalankan Fase 0 (hanya baca), lalu STOP dan laporkan. Jangan mengubah file apa pun selain docs/rilis/v1.1.0-design.md.` |
| 2 (inti)      | `Lanjutkan v1.1.0 sesuai brief mulai Fase 1. Berhenti di titik STOP dan Kondisi Berhenti.`                                                                                                   |

**Fase 0 adalah titik STOP wajib.** Jangan mengubah kode apa pun sebelum supervisor dan owner menyetujui laporan Fase 0.

---

## 1. Masalah

Konfigurasi paket, gating fitur, dan penghapusan katalog di kode belum sesuai blueprint:

- **Pengenal paket lama.** Kode memakai `starter | growth | scale | enterprise` (`src/features/billing/plans.ts:1`). Website baru menyimpan `packageTier = null`, dan masa pratinjau memakai `DRAFT_PREVIEW_CAPABILITIES` (`plans.ts:32`) yang tidak terdaftar sebagai paket.
- **Paket ketiga salah.** `scale` dihargai Rp 2.460.000 seumur hidup. Blueprint §2.1 menetapkan Pro Advanced Rp 2.490.000 per tahun, dengan masa aktif website dan domain +365 hari.
- **Jenis transaksi tidak lengkap.**
  - `PaymentKind` hanya `tier_activation | tier_upgrade | domain_renewal` (`src/db/schema/subscription-payments.ts:7`).
  - `calculateCheckoutAmount()` hanya menghasilkan aktivasi dan upgrade (`src/features/billing/policy.ts:186`, `:220`).
  - Belum ada perpanjangan paket yang sama.
- **Gating tidak sesuai tabel blueprint §2.2.**
  - `variantPriceModifiers` dan `compareAtPricing` menyala di semua paket, termasuk Instan.
  - Saat uji coba, fitur promo dan katalog marketplace tidak dipamerkan secara lengkap.
- **Hapus permanen.** Produk, varian, dan kategori dihapus dengan `db.delete` (`src/features/catalog/actions.ts:358`, `:574`, `:630`, `:824`). Selain itu `organization` memakai `onDelete: 'cascade'` ke `subscription_payments`, katalog, storefront, dan analitik (F-06 di [findings.md](../findings.md)).
- **Cron basi.** `vercel.json` menjadwalkan `/api/cron/fomo-reminder`, padahal route-nya tidak ada (F-01).

## 2. Sasaran

1. **Paket mengikuti blueprint §2.1.**
   - Pengenal paket: `trial | instan | pro_basic | pro_advanced | enterprise`, dengan nama tampilan Uji Coba, Template Instan, Pro Basic, Pro Advanced, dan Enterprise.
   - Konfigurasi `trial` menjadi bagian `PLAN_DEFINITIONS` dan menggantikan `DRAFT_PREVIEW_CAPABILITIES`.
   - Website baru disimpan dengan `packageTier = 'trial'`.
   - Data lama dimigrasikan. Belum ada pelanggan (keputusan D-11), jadi tidak perlu masa transisi.
2. **Pro Advanced tahunan.**
   - Harga Rp 2.490.000. Masa aktif website dan domain +365 hari.
   - Perpanjangan dihitung dari tanggal kedaluwarsa bila masih berjalan, atau dari tanggal bayar bila sudah lewat.
   - Jenis transaksi `activation | upgrade | renewal`. `renewal` hanya ditawarkan untuk paket yang sama:
     - Pro Advanced: website + domain;
     - Pro Basic: domain saja;
     - Instan: tidak ada perpanjangan.
3. **Gating sesuai tabel blueprint §2.2.** Fitur dikelompokkan menjadi promo, katalog marketplace, booking, payment gateway, domain kustom, watermark, dan batas jumlah. Penegakannya di tiga titik:
   - **saat menulis:** server menolak atau menyanitasi data di luar paket;
   - **saat menampilkan storefront:** gating ulang, sehingga data tersimpan tidak membuka fitur di luar paket;
   - **di tampilan editor dan dashboard:** petunjuk batas dan ajakan upgrade.

   Paket `trial` memamerkan promo, katalog marketplace, dan booking. Fitur yang belum ada di kode (booking, payment gateway storefront, flash sale) cukup didefinisikan di konfigurasi. **Jangan membangun fiturnya.**

4. **Arsip menggantikan hapus.**
   - Aksi "hapus" produk dan kategori di dashboard menjadi **arsip**, dan ada aksi **pulihkan**.
   - Tidak ada `DELETE` SQL dari aksi pengguna terhadap `products`, `product_variants`, `categories`, `organization`, maupun `subscription_payments`.
   - Item arsip tidak dihitung ke batas paket (blueprint §2.2 butir 5) dan tidak tampil di storefront.
   - Gambar produk yang diarsipkan **tidak** dihapus dari storage.
   - FK `onDelete: 'cascade'` dari `organization` diganti agar penghapusan website tidak menghapus transaksi (F-06). Bentuk persisnya diusulkan di Fase 0.
5. **Perbaikan bawaan:** jadwal cron basi dihapus dari `vercel.json` (F-01).

## 3. Sumber kebenaran

1. [`docs/blueprint.md`](../blueprint.md): §2.1, §2.2, §5.3, §5.5, §8.4, §10.1, §11.4.
2. [`docs/roadmap.md`](../roadmap.md): §3.2 `v1.1.0`, §4 log keputusan (terutama D-03, D-04, D-05, D-11, D-18), §5 larangan.
3. [`docs/aturan-pengembangan.md`](../aturan-pengembangan.md): §4 kerja paralel, §6, §7, §8 skema database, §9 gerbang kualitas.
4. [`docs/findings.md`](../findings.md): F-01, F-06.
5. [`GLOSSARY.md`](../../GLOSSARY.md), `CODING_STANDARDS.md`, `docs/TESTING_STANDARDS.md`.
6. Kode:
   - `src/features/billing/` (`plans.ts`, `policy.ts`, `checkout.ts`, `activation.ts`, `billing.spec.ts`);
   - `src/db/schema/`;
   - `src/features/catalog/actions.ts`;
   - `src/features/editor/actions.ts` (`resolveSanitizedBlocks`);
   - `src/app/(storefront)/site/[slug]/page.tsx`;
   - `src/features/marketing/components/pricing-section.tsx`;
   - `src/features/dashboard/components/settings/plan-billing-tab.tsx`.

## 4. Wewenang (sudah disetujui owner)

- **Membuat** `docs/rilis/v1.1.0-design.md`, berisi diagnosis Fase 0, keputusan, skenario uji, SQL rollback, status implementasi, dan bukti. Commit lokal di branch sendiri.
- **Mengubah kode** di daftar file milik Agen A (§5) setelah Fase 0 disetujui, termasuk uji unit, integrasi, dan komponen.
- **Membuat migrasi Drizzle** (`pnpm db:generate`) untuk:
  - penggantian pengenal paket dan jenis transaksi;
  - kolom arsip kategori;
  - perubahan FK.

  Migrasi wajib ditinjau baris per baris, punya SQL rollback, dan diuji di PGlite.

- **Menjalankan** `pnpm dev`, `pnpm ci`, dan `pnpm db:studio` terhadap database lokal `.temp/db`.
- **Tidak termasuk (wajib tanya):**
  - file milik Agen B (§5);
  - membangun fitur baru (booking, flash sale, payment gateway storefront);
  - mengubah siklus hidup (klaim, masa uji, lock) yang menjadi scope `v1.2.0`/`v1.3.0`;
  - menambah dependensi;
  - mengubah env;
  - menyentuh database selain lokal;
  - push, membuka PR, merge, tag;
  - menulis ke `docs/findings.md`, `docs/roadmap.md`, atau `docs/blueprint.md` (usulkan di laporan).

## 5. Daftar file

| Milik Agen A (boleh diubah)                                                                                                                                                                                                              | Milik Agen B (dilarang disentuh)                                 |
| :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------- |
| `src/features/billing/**`                                                                                                                                                                                                                | `src/lib/storage/**`                                             |
| `src/db/schema/**`, `migrations/**`                                                                                                                                                                                                      | `src/app/api/storage/**`                                         |
| `src/features/catalog/**`, **kecuali** `storage-cleanup.ts`, `storage-cleanup.spec.ts`, `products/media-gallery-field*.tsx`                                                                                                              | `src/features/catalog/storage-cleanup*.ts`                       |
| `src/features/editor/**`, `src/features/storefront/**`, `src/features/dashboard/**`, `src/features/marketing/**`, `src/features/generator/persistence.ts` (nilai awal `packageTier`), `src/features/auth/**` bila perlu nilai awal paket | `src/features/catalog/products/media-gallery-field*.tsx`         |
| `src/app/(storefront)/**`, `src/app/(dashboard)/**`, `src/app/(marketing)/**`, `src/app/api/checkout/**`, `src/app/api/midtrans/**`                                                                                                      | `src/lib/env.ts`, `.env.example`, `.env.test`                    |
| `src/lib/i18n/messages/{id,en}/{billing,catalog,dashboard,editor,marketing,storefront}.json` beserta `.d.json.ts`                                                                                                                        | `src/lib/i18n/messages/{id,en}/common.json` beserta `.d.json.ts` |
| `vercel.json`, `tests/integration/**` milik area di atas                                                                                                                                                                                 | `package.json`, `pnpm-lock.yaml`, `next.config.ts`               |

File yang tidak tercantum di kedua kolom: **STOP dan tanya** sebelum mengubahnya. `docs/menjalankan-lokal.md` dipegang supervisor; usulkan perubahan teksnya di laporan.

## 6. Aturan keras

- **Satu sumber kebenaran paket.** Harga, durasi, batas, dan fitur hanya berasal dari `PLAN_DEFINITIONS`. Halaman harga, checkout, editor, dashboard, dan storefront membaca konfigurasi yang sama. Tidak ada string pengenal paket lama yang tersisa (cek dengan `grep`).
- **Server otoritatif.** Nominal dan jenis transaksi tetap dihitung di server. Keamanan billing yang sudah ada tidak boleh melemah:
  - identitas dari sesi;
  - verifikasi tanda tangan dan nominal Midtrans;
  - idempotensi aktivasi;
  - paket dibekukan di transaksi.
- **Uji paritas dulu.** Sebelum mengubah `policy.ts` dan `activation.ts`, pastikan uji yang ada di `billing.spec.ts` lulus. Setiap perubahan perilaku dicatat sebagai skenario baru, bukan dengan mengubah ekspektasi lama secara diam-diam.
- **Tanpa `DELETE` dari aksi pengguna.** Penghapusan file gambar dari storage juga tidak boleh dipicu oleh arsip.
- **Migrasi aditif, kecuali penggantian nilai pengenal** yang diizinkan D-11. SQL rollback wajib ditulis untuk semua migrasi.
- **i18n dan design system.** Semua teks baru lewat next-intl (id dan en). Tidak ada hex mentah.
- **Data uji sintetis.** Tidak ada data merchant asli, kunci, atau URL produksi di repo.

## 7. Fase

### Fase 0 — Diagnosis read-only (**STOP**)

Tulis di `docs/rilis/v1.1.0-design.md`:

- semua tempat yang memakai pengenal paket, `DRAFT_PREVIEW_CAPABILITIES`, `paymentKind`, dan setiap kapabilitas (file dan baris);
- peta kapabilitas lama → kelompok fitur blueprint §2.2, beserta tabel nilai per paket yang diusulkan;
- semua jalur penghapusan katalog dan FK `cascade`, beserta bentuk perbaikan FK yang diusulkan;
- rancangan migrasi dan SQL rollback;
- perubahan aturan checkout dan aktivasi untuk `renewal`;
- skenario uji ber-ID (§8), rencana fase, dan daftar file yang akan diubah, dicek terhadap §5;
- kandidat temuan baru.

Lalu **STOP**.

### Fase 1 — Paket, harga, dan jenis transaksi

Konfigurasi paket, migrasi pengenal, checkout, aktivasi, renewal, dan tampilan nama paket. Uji unit dan integrasi.

### Fase 2 — Gating fitur

Penegakan saat menulis, saat menampilkan storefront, serta petunjuk dan ajakan upgrade di editor dan dashboard. Uji per paket.

### Fase 3 — Arsip katalog dan FK

Arsip dan pulihkan produk dan kategori, batas paket tanpa item arsip, perbaikan FK, dan penghapusan cron basi.

### Fase 4 — Integrasi Agen B

Rebase atau merge branch Agen B (`feat/v1.1.1-cloudinary`) setelah supervisor meninjaunya. Selesaikan konflik hanya di file milik Agen A. Bila konflik ada di file milik Agen B: STOP. Lalu jalankan `pnpm ci`.

### Fase 5 — Uji owner (**STOP**)

Siapkan **satu** pesan uji owner: perintah siap salin, langkah berurutan, data uji rekaan, dan hasil yang diharapkan, untuk skenario §8 yang bisa dicoba di `pnpm dev`.

### Fase 6 — Penutupan

Isi bukti di `v1.1.0-design.md`: hash commit, hasil `pnpm ci`, nama migrasi, dan hasil query lokal. Laporkan kandidat temuan untuk `findings.md` (ditulis supervisor). Commit lokal. Tanpa push, merge, atau tag.

## 8. Skenario uji minimal

| #   | Skenario                                                                                                                        | Harapan                                                                                                   |
| :-- | :------------------------------------------------------------------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------- |
| P1  | Halaman harga dan dashboard tagihan                                                                                             | Lima paket dengan nama, harga, dan tipe sesuai blueprint §2.1; Enterprise tanpa checkout                  |
| P2  | Website baru (onboarding saat ini)                                                                                              | `packageTier = 'trial'`, kapabilitas paket Uji Coba                                                       |
| P3  | Aktivasi Pro Advanced dari Uji Coba (Midtrans sandbox)                                                                          | `paymentKind = activation`, website published, `siteActiveUntil` dan `domainActiveUntil` +365 hari        |
| P4  | Perpanjangan Pro Advanced sebelum kedaluwarsa                                                                                   | `renewal`, +365 hari dari tanggal kedaluwarsa lama                                                        |
| P5  | Perpanjangan Pro Advanced sesudah kedaluwarsa                                                                                   | +365 hari dari tanggal bayar                                                                              |
| P6  | Upgrade Instan → Pro Basic                                                                                                      | `upgrade`, harga penuh Pro Basic, website tetap selamanya, domain +1 tahun                                |
| P7  | Checkout paket lebih rendah, Enterprise, atau Uji Coba                                                                          | Ditolak server                                                                                            |
| P8  | Notifikasi atau verifikasi yang sama datang dua kali                                                                            | Aktivasi hanya sekali (regresi idempotensi)                                                               |
| G1  | Paket Instan: simpan varian beda harga atau harga coret lewat aksi server                                                       | Ditolak atau disanitasi; storefront tidak menampilkannya                                                  |
| G2  | Uji Coba: varian beda harga, harga coret, label tombol kustom                                                                   | Boleh dan tampil di pratinjau                                                                             |
| G3  | Turun dari data Uji Coba ke paket Instan (aktivasi)                                                                             | Storefront publik tidak menampilkan fitur di luar Instan walau datanya masih tersimpan                    |
| G4  | Batas produk: 20 produk aktif di Instan                                                                                         | Produk ke-21 ditolak; produk arsip tidak dihitung                                                         |
| G5  | Watermark                                                                                                                       | Tampil di Uji Coba dan Instan, tidak tampil di Pro Basic ke atas                                          |
| A1  | Arsip produk, lalu pulihkan                                                                                                     | Baris tetap ada, `status` berubah; storefront menyembunyikan lalu menampilkan lagi; gambar tidak terhapus |
| A2  | Arsip kategori berisi produk                                                                                                    | Perilaku sesuai rancangan Fase 0; tidak ada baris terhapus                                                |
| A3  | Aksi massal "hapus" produk                                                                                                      | Menjadi arsip massal; 0 baris terhapus                                                                    |
| A4  | Hapus `organization` lewat SQL di PGlite (uji integrasi)                                                                        | Transaksi tidak ikut terhapus sesuai perbaikan FK                                                         |
| R1  | Regresi REG-03, REG-07, REG-08, REG-09, REG-10 ([aturan-pengembangan §9.4](../aturan-pengembangan.md#94-skenario-regresi-inti)) | Tidak berubah                                                                                             |

## 9. Kondisi berhenti

- Perlu mengubah file milik Agen B, atau file di luar kedua kolom §5.
- Perubahan pengenal paket atau FK ternyata membutuhkan perubahan siklus hidup (klaim, masa uji, lock).
- Uji paritas billing yang ada gagal sebelum perubahan, atau keamanan billing melemah di uji mana pun.
- Migrasi tidak bisa dibuat aditif dan di luar pengecualian D-11.
- `origin/main` berubah pada file milik Agen A sejak branch dibuat.
- Blueprint bertentangan dengan dirinya sendiri atau dengan log keputusan.

## 10. Gaya laporan

Bahasa Indonesia, ringkas: apa yang dikerjakan, bukti (hash commit, hasil `pnpm ci`, nama migrasi), kandidat temuan `F-11` dan seterusnya, dan satu pertanyaan bila butuh keputusan.
