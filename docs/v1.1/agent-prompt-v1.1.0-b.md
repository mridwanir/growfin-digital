# Prompt Eksekusi — MeracikWeb `v1.1.0` · Agen B: Kebersihan Rebrand

> Dokumen ini adalah **brief** yang dibaca agen. Owner tidak menyalinnya utuh; owner cukup mengetik perintah di bagian _Cara menjalankan_ (workspace `D:\Project\Meracik Web\growfin-digital`).
> Brief ini memuat persetujuan owner untuk semua langkah di bagian **Wewenang**. Hal di luar itu tetap harus ditanyakan.

> **Status per 6 Desember 2026:** rancangan [v1.1.0-design.md](v1.1.0-design.md) **DISETUJUI** owner (D1–D8, §10). Rilis dikerjakan **dua agen paralel** (§8.1 rancangan). Kamu **Agen B**: kebersihan rebrand. Agen A ([agent-prompt-v1.1.0-a.md](agent-prompt-v1.1.0-a.md)) mengerjakan arsip katalog di worktree lain, lalu menggabungkan branch-mu, menjalankan sesi uji owner, dan merilis. **Kamu tidak push, tidak membuka PR, dan tidak merilis.** Mulai dari Fase 0.

## Cara menjalankan

Owner membuka sesi Claude Code kedua, bersamaan dengan sesi Agen A.

| Kapan                               | Ketik (sesi Agen B)                                                                                                                                                              | Fungsi                                 |
| :---------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------- |
| **Pesan 1 (disarankan, mode plan)** | `Baca docs/v1.1/agent-prompt-v1.1.0-b.md beserta semua sumber kebenarannya, lalu susun rencana eksekusi Agen B per fase. Jangan mengubah apa pun.`                               | Rencana dicek sekali sebelum eksekusi. |
| **Pesan 2 (inti)**                  | `Kerjakan MeracikWeb v1.1.0 sebagai Agen B sesuai brief docs/v1.1/agent-prompt-v1.1.0-b.md dari Fase 0 sampai Fase 4. Berhenti di Kondisi Berhenti dan setelah laporan selesai.` | Agen bekerja sampai tuntas.            |
| Setelah selesai                     | Owner menyalin **laporan selesai** Agen B ke sesi Agen A.                                                                                                                        | Agen A menggabungkan branch B.         |

---

Kamu adalah **Agen B** untuk **MeracikWeb `v1.1.0` — Arsip Katalog & Kebersihan Rebrand**. Bagianmu adalah perbaikan bawaan rebrand (§6 rancangan):

| Temuan            | Isi                                                                                              |
| :---------------- | :----------------------------------------------------------------------------------------------- |
| `F-01`            | Fallback gambar OG                                                                               |
| `F-02`            | Judul login MeracikWeb lewat i18n                                                                |
| `F-03`            | Hapus jadwal cron basi di `vercel.json`                                                          |
| `F-07` (sebagian) | Ganti nama event `growfin:*`; key keranjang baru + shim migrasi; contoh di `CODING_STANDARDS.md` |

Sasaranmu: semua **REB-01..06** tercakup uji otomatis, `pnpm ci` hijau, lalu satu laporan selesai yang bisa langsung diteruskan ke Agen A.

## 0. Sumber kebenaran (baca seluruhnya sebelum bertindak)

1. `docs/v1.1/v1.1.0-design.md`: §1 (baris `F-01`, `F-02`, `F-03`, `F-07`), §2, §6, §7, **§8.1 (kepemilikan file)**, §9 (REB-01..06), §10 (D5, D6, D7). **Mengikat.**
2. `docs/aturan-pengembangan.md`.
3. `docs/versioning.md` §4 dan §9.
4. `AGENTS.md`, `CODING_STANDARDS.md`, `docs/TESTING_STANDARDS.md`, `GLOSSARY.md`, `docs/agents/worktrees.md`.
5. `docs/menjalankan-lokal.md`, untuk smoke `pnpm dev`.

Konflik antara brief ini dan rancangan: ikuti rancangan dan catat di laporan. Temuan baru Agen B memakai nomor **`F-20`–`F-29`**.

## 1. Wewenang (sudah disetujui owner)

- Membuat worktree `../wt-v1.1.0-rebrand` dengan branch `feat/v1.1.0-rebrand` dari `main` terbaru:
  ```bash
  git worktree add -b feat/v1.1.0-rebrand ../wt-v1.1.0-rebrand origin/main
  ```
  Lalu memasang dependensi di sana dengan `pnpm install` (tanpa `--ignore-scripts`).
- Mengubah **hanya file milik Agen B** (§8.1 rancangan):
  - `src/features/storefront/utils/seo.ts`
  - `src/features/auth/components/login-form.tsx`
  - `src/lib/i18n/messages/{id,en}/auth.json`
  - `vercel.json`
  - `src/features/storefront/catalog/{filter-shell,featured-category-trigger,root}.tsx`
  - `src/features/storefront/blocks/header-nav-triggers.tsx`
  - `src/features/storefront/intent/action-trigger.tsx`
  - `src/features/storefront/cart/store.ts`
  - spec masing-masing file itu (termasuk `catalog-filter-shell.spec.tsx`, `cart/store.spec.ts`, `login-form.spec.tsx`)
  - uji baru di samping file tersebut
  - `CODING_STANDARDS.md` (contoh key keranjang)
  - §11.B rancangan
- Menjalankan `pnpm dev` di worktree sendiri untuk smoke test, dengan `.env.local` berisi nilai dummy/uji sesuai `docs/menjalankan-lokal.md`.
- Commit lokal dengan stage eksplisit di branch `feat/v1.1.0-rebrand`.

**Tidak termasuk wewenang:**

- push, PR, merge, tag;
- menyunting file milik Agen A atau file lain di luar daftar di atas, termasuk `blueprint.md`, `versioning.md`, §11.A rancangan, `package.json`, dan `CHANGELOG.md`;
- mengubah default bucket `growfin-media` (`src/lib/env.ts`, `src/lib/storage/s3.ts`, `src/features/catalog/storage-cleanup.ts`, D6);
- mengubah `CRON_SECRET` di `src/lib/env.ts` (tetap ada untuk `v1.1.2`);
- menambah dependensi npm;
- mengubah env/konfigurasi Vercel atau GitHub.

## 2. Aturan keras

- **Kompatibilitas keranjang (D7):**
  - key baru `meracikweb_cart_${tenantId}`;
  - shim migrasi satu kali saat hidrasi: bila key baru kosong dan key lama `growfin_cart_${tenantId}` ada, payload lama divalidasi lewat skema Zod versi yang sama, disalin ke key baru, lalu key lama dihapus;
  - payload rusak → keranjang kosong, tanpa crash;
  - key lama hanya boleh muncul di shim dan ujinya.
- **Event jendela:** awalan `growfin:` → `meracikweb:` di **semua** pengirim dan pendengar sekaligus. Setelah selesai, `grep -rn "growfin:" src` harus kosong.
- **Fallback OG** memakai aset yang ada (`/images/marketing/brand/mark-colored-trimmed.png`) sebagai URL absolut lewat `metadataBase` yang sudah dipakai. Tambahkan uji bahwa path fallback merujuk file yang ada di `public/`.
- **Judul login** lewat key i18n baru, mengikuti pola key di `auth.json`, dengan teks "Masuk ke MeracikWeb" / "Sign in to MeracikWeb". Periksa string hard-coded lain di `login-form.tsx` dan pindahkan ke i18n bila ada.
- **`vercel.json`:** hapus hanya entri `crons` yang basi (D5). Bila objek menjadi kosong, sisakan JSON valid (`{}`).
- **Kualitas:** tidak ada string hard-coded baru, tidak ada hex mentah, pre-commit hook tidak dilewati, uji tidak memanggil layanan asli.

## 3. Rencana kerja dan kriteria selesai per fase

Isi **§11.B** rancangan dengan ✅ dan bukti (commit, hasil uji `x/y`, tanggal absolut) setiap kali satu fase selesai. Jangan menyunting §11.A.

### Fase 0 — Preflight (G0)

- `git fetch`; buat worktree (§1); `pnpm install --frozen-lockfile`.
- `pnpm ci` baseline: catat jumlah uji lulus. Bila merah: **STOP** dan lapor.
- Verifikasi ulang baris `F-01`, `F-02`, `F-03`, `F-07` di §1 rancangan terhadap kode terbaru. Jalankan `grep -rni growfin src` dan catat daftar file. Bila ada file ber-`growfin` di luar daftar milik B (selain default bucket), **STOP** dan lapor ke owner. Jangan menyunting file itu.
- **Selesai bila:** tabel preflight tercatat di §11.B.

### Fase 1 — `F-01` dan `F-02`

- Fallback OG dan uji REB-01 (tingkat unit: metadata menghasilkan URL ke aset yang ada).
- Judul login i18n dan uji REB-02 (komponen: teks ID dan EN, tanpa kata "Growfin").
- **Selesai bila:** uji lulus.

### Fase 2 — `F-03`

- Bersihkan `vercel.json` (REB-03). Pastikan berkas tetap JSON valid.
- **Selesai bila:** dicatat.

### Fase 3 — `F-07`

- Ganti nama event di semua file milik B. Perbarui `catalog-filter-shell.spec.tsx` dan uji terkait (REB-06).
- Key keranjang + shim + uji REB-04 (migrasi payload valid) dan REB-05 (payload rusak).
- Perbarui contoh key di `CODING_STANDARDS.md`.
- **Selesai bila:** uji lulus; `grep -rn "growfin:" src` kosong; `grep -rni growfin src` hanya menyisakan shim keranjang dan default bucket (D6).

### Fase 4 — Uji lengkap, smoke, laporan selesai

- `pnpm ci` hijau. Catat jumlah uji vs baseline.
- `pnpm dev` di worktree B: buka `/login` (ID dan EN), satu `Storefront` (`<slug>.localhost:3000`; buat `Tenant` uji lewat onboarding manual bila perlu); coba filter kategori, pencarian, dan tambah ke keranjang. Log server harus bersih.
- Commit terakhir dengan stage eksplisit. Pastikan `git status` bersih.
- Kirim **laporan selesai** kepada owner, siap diteruskan ke Agen A. Isinya:
  - nama branch dan hash commit terakhir;
  - daftar file yang diubah;
  - hasil `pnpm ci` (`x/y`);
  - hasil grep `growfin`;
  - status REB-01..06;
  - temuan `F-20`+ bila ada;
  - catatan konflik yang mungkin muncul (seharusnya hanya di rancangan §11).
- **Selesai bila:** laporan terkirim. Agen B berhenti di sini. Perbaikan lanjutan hanya bila owner meneruskan permintaan dari Agen A.

## 4. Kondisi berhenti

- `pnpm ci` baseline merah.
- Perlu menyunting file di luar daftar milik B.
- Rancangan tidak bisa diterapkan tanpa mengubah perilaku publik selain yang dirancang.
- Registry npm tidak bisa diakses setelah 2 percobaan berjarak.

## 5. Gaya laporan

Bahasa Indonesia. Setiap klaim "lulus" disertai output uji atau commit. Jangan menulis yang direncanakan seolah sudah jadi. Status `VERIFIED` hanya diberikan owner.
