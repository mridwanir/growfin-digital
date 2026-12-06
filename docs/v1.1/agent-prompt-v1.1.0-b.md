# Prompt Eksekusi — MeracikWeb `v1.1.0` · Agen B: Kebersihan Rebrand

> Dokumen ini adalah **brief** yang dibaca agen. Owner tidak menyalinnya utuh; owner cukup mengetik perintah di bagian _Cara menjalankan_ (workspace `D:\Project\Meracik Web\growfin-digital`).
> Brief ini memuat persetujuan owner untuk semua langkah di bagian **Wewenang**. Hal di luar itu tetap harus ditanyakan.

> **Status per 6 Desember 2026 (R3):** rancangan [v1.1.0-design.md](v1.1.0-design.md) **DISETUJUI** owner (D1–D9, §10) dan sudah di-rebaseline ke `main` `ef8ef14` setelah merge `dev` (PR #230, #231). Putaran pertama (branch `feat/v1.1.0-rebrand`, basis `9655cc6`) **dihentikan** dan hanya menjadi rujukan (§8.2 rancangan). Rilis dikerjakan **dua agen paralel** (§8.1 rancangan). Kamu **Agen B**: kebersihan rebrand. Agen A ([agent-prompt-v1.1.0-a.md](agent-prompt-v1.1.0-a.md)) mengerjakan arsip katalog di worktree lain, lalu menggabungkan branch-mu, menjalankan sesi uji owner, dan merilis. **Kamu tidak push, tidak membuka PR, dan tidak merilis.** Mulai dari Fase 0.

## Cara menjalankan

Owner membuka sesi Claude Code **baru**, bersamaan dengan sesi Agen A. Sesi agen putaran pertama sudah dihentikan dan tidak dipakai lagi.

| Kapan                               | Ketik (sesi Agen B)                                                                                                                                                                   | Fungsi                                 |
| :---------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------- |
| **Pesan 1 (disarankan, mode plan)** | `Baca docs/v1.1/agent-prompt-v1.1.0-b.md beserta semua sumber kebenarannya, lalu susun rencana eksekusi Agen B per fase. Jangan mengubah apa pun.`                                    | Rencana dicek sekali sebelum eksekusi. |
| **Pesan 2 (inti)**                  | `Kerjakan MeracikWeb v1.1.0 (R3) sebagai Agen B sesuai brief docs/v1.1/agent-prompt-v1.1.0-b.md dari Fase 0 sampai Fase 4. Berhenti di Kondisi Berhenti dan setelah laporan selesai.` | Agen bekerja sampai tuntas.            |
| Setelah selesai                     | Owner menyalin **laporan selesai** Agen B ke sesi Agen A.                                                                                                                             | Agen A menggabungkan branch B.         |

---

Kamu adalah **Agen B** untuk **MeracikWeb `v1.1.0` — Arsip Katalog & Kebersihan Rebrand**. Bagianmu adalah sisa perbaikan bawaan rebrand (§6 rancangan). Setelah merge `dev`, sebagian sudah selesai di `main`:

| Temuan        | Isi                                                                | Status di `ef8ef14`                                                  |
| :------------ | :----------------------------------------------------------------- | :------------------------------------------------------------------- |
| `F-01`        | Fallback gambar OG                                                 | **Dikerjakan**                                                       |
| `F-02`        | Judul login MeracikWeb lewat i18n                                  | Sudah selesai (PR #202). **Hanya verifikasi**, tanpa perubahan kode. |
| `F-03`        | Hapus jadwal cron basi di `vercel.json`                            | **Dikerjakan**                                                       |
| `F-07` (sisa) | Key keranjang baru + shim migrasi; contoh di `CODING_STANDARDS.md` | **Dikerjakan**. Event `growfin:*` sudah hilang (PR #184).            |

Sasaranmu: REB-01, 03, 04, 05 tercakup uji otomatis; REB-02 dan REB-06 tetap lulus lewat uji yang ada; `pnpm ci` hijau; lalu satu laporan selesai yang bisa langsung diteruskan ke Agen A.

## 0. Sumber kebenaran (baca seluruhnya sebelum bertindak)

1. `docs/v1.1/v1.1.0-design.md`: §1 (baris `F-01`, `F-02`, `F-03`, `F-07`), §2, §6, §7, **§8.1 (kepemilikan file)**, **§8.2 (rebaseline dan rujukan putaran pertama)**, §9 (REB-01..06), §10 (D5, D6, D7, D9). **Mengikat.**
2. `docs/aturan-pengembangan.md`.
3. `docs/versioning.md` §4, §7.4 (R3), dan §9.
4. `AGENTS.md`, `CODING_STANDARDS.md`, `docs/TESTING_STANDARDS.md`, `GLOSSARY.md`, `docs/agents/worktrees.md`.
5. `docs/menjalankan-lokal.md`, untuk smoke `pnpm dev`.

Konflik antara brief ini dan rancangan: ikuti rancangan dan catat di laporan. Temuan baru Agen B memakai nomor **`F-21`–`F-29`** (`F-20` sudah terpakai).

## 1. Wewenang (sudah disetujui owner)

- Membuat worktree `../wt-v1.1.0-r3-rebrand` dengan branch **baru** `feat/v1.1.0-r3-rebrand` dari `main` terbaru:
  ```bash
  git fetch origin
  git worktree add -b feat/v1.1.0-r3-rebrand ../wt-v1.1.0-r3-rebrand origin/main
  ```
  Lalu memasang dependensi di sana dengan `pnpm install` (tanpa `--ignore-scripts`).
- Membaca branch putaran pertama `feat/v1.1.0-rebrand` sebagai rujukan (`git show`, `git diff`), dan `git cherry-pick -x` commit yang bersih sesuai §8.2 rancangan.
- Mengubah **hanya file milik Agen B** (§8.1 rancangan):
  - `src/features/storefront/utils/seo.ts` + `seo.spec.ts`
  - `vercel.json`
  - `src/features/storefront/cart/store.ts` + `store.spec.ts`
  - uji baru di samping file tersebut
  - `CODING_STANDARDS.md` (contoh key keranjang)
  - §11.B rancangan
- Membaca (tanpa mengubah) `src/features/auth/components/login-form.tsx` dan `login-form.spec.tsx` untuk verifikasi REB-02.
- Menjalankan `pnpm dev` di worktree sendiri untuk smoke test, dengan `.env.local` berisi nilai dummy/uji sesuai `docs/menjalankan-lokal.md`.
- Commit lokal dengan stage eksplisit di branch `feat/v1.1.0-r3-rebrand`.

**Tidak termasuk wewenang:**

- push, PR, merge, tag;
- push, merge, rebase, atau menghapus branch dan worktree putaran pertama;
- menyunting file milik Agen A atau file lain di luar daftar di atas, termasuk `login-form.tsx`, `auth.json`, file `src/features/storefront/catalog/**`, `blueprint.md`, `versioning.md`, §11.A rancangan, `package.json`, dan `CHANGELOG.md`;
- mengubah default bucket `growfin-media` (`src/lib/env.ts`, `src/lib/storage/s3.ts`, `src/features/catalog/storage-cleanup.ts`, D6);
- mengubah `CRON_SECRET` di `src/lib/env.ts` (tetap ada untuk `v1.1.2`);
- menambah dependensi npm;
- mengubah env/konfigurasi Vercel atau GitHub.

## 2. Aturan keras

- **Kompatibilitas keranjang (D7):**
  - key baru `meracikweb_cart_${tenantId}`;
  - shim migrasi satu kali saat hidrasi: bila key baru kosong dan key lama `growfin_cart_${tenantId}` ada, payload lama divalidasi lewat skema Zod yang ada (`PersistedCartStateSchema`, versi yang sama), disalin ke key baru, lalu key lama dihapus;
  - payload rusak → keranjang kosong, tanpa crash;
  - key lama hanya boleh muncul di shim dan ujinya.
- **Fallback OG** memakai aset yang ada (`/images/marketing/brand/mark-colored-trimmed.png`) sebagai URL absolut dengan pola yang sudah ada di `resolveStorefrontUrls` (`https://${baseDomain}` + path). Tambahkan uji bahwa path fallback merujuk file yang ada di `public/`.
- **`F-02` tidak diubah.** Bila uji login gagal atau masih ada teks Growfin di UI login, **STOP** dan lapor. Jangan menyunting file auth.
- **`vercel.json`:** hapus hanya entri `crons` yang basi (D5). Bila objek menjadi kosong, sisakan JSON valid (`{}`).
- **Rujukan putaran pertama:** commit `8ce07ca` hanya bagian `seo.ts`/`seo.spec.ts`; `bcce5f9` hanya bagian `cart/store.ts`, `store.spec.ts`, dan `CODING_STANDARDS.md`; `f3d987c` boleh di-cherry-pick bila bersih. Bagian event dan login **tidak dipakai**.
- **Kualitas:** tidak ada string hard-coded baru, tidak ada hex mentah, pre-commit hook tidak dilewati, uji tidak memanggil layanan asli, `pnpm fmt` dijalankan sebelum commit (CI menjalankan `fmt:check`, termasuk untuk Markdown).

## 3. Rencana kerja dan kriteria selesai per fase

Isi **§11.B** rancangan dengan ✅ dan bukti (commit, hasil uji `x/y`, tanggal absolut) setiap kali satu fase selesai. Jangan menyunting §11.A atau §11.0.

### Fase 0 — Preflight (G0)

- `git fetch`; buat worktree (§1); `pnpm install --frozen-lockfile`.
- `pnpm ci` baseline: catat jumlah uji lulus. Bila merah: **STOP** dan lapor.
- Catat commit baseline. Bandingkan `origin/main` dengan `origin/dev` (`git log --oneline origin/main..origin/dev`). Bila `dev` punya commit yang menyentuh file milik B: **STOP** dan lapor (R3-3).
- Verifikasi ulang baris `F-01`, `F-02`, `F-03`, `F-07` di §1 rancangan terhadap kode terbaru. Jalankan `grep -rni growfin src` dan catat daftar file. Hasil yang diharapkan: `seo.ts`, `cart/store.ts` + `store.spec.ts`, default bucket (D6), dan assertion negatif `billing.spec.ts`. Bila ada file lain, **STOP** dan lapor ke owner. Jangan menyunting file itu.
- **Selesai bila:** tabel preflight tercatat di §11.B.

### Fase 1 — `F-01` dan verifikasi `F-02`

- Fallback OG dan uji REB-01 (tingkat unit: metadata menghasilkan URL ke aset yang ada).
- Jalankan `login-form.spec.tsx` yang ada (REB-02: teks ID dan EN, tanpa kata "Growfin"). Catat hasilnya.
- **Selesai bila:** uji lulus.

### Fase 2 — `F-03`

- Bersihkan `vercel.json` (REB-03). Pastikan berkas tetap JSON valid.
- **Selesai bila:** dicatat.

### Fase 3 — `F-07` (sisa)

- Key keranjang + shim + uji REB-04 (migrasi payload valid) dan REB-05 (payload rusak). Perbarui uji `store.spec.ts` yang masih memakai key lama.
- Perbarui contoh key di `CODING_STANDARDS.md`.
- Jalankan `catalog-filter-shell.spec.tsx` dan uji filter katalog yang ada (REB-06, regresi).
- **Selesai bila:** uji lulus; `grep -rn "growfin:" src` kosong; `grep -rni growfin src` hanya menyisakan shim keranjang (+ ujinya), assertion negatif, dan default bucket (D6).

### Fase 4 — Uji lengkap, smoke, laporan selesai

- `pnpm ci` hijau. Catat jumlah uji vs baseline.
- `pnpm dev` di worktree B: buka `/login` (ID dan EN), satu `Storefront` (`<slug>.localhost:3000`; buat `Tenant` uji lewat `/onboarding` dengan mode manual bila perlu); coba filter kategori, pencarian, dan tambah ke keranjang. Log server harus bersih.
- Commit terakhir dengan stage eksplisit. Pastikan `git status` bersih.
- Kirim **laporan selesai** kepada owner, siap diteruskan ke Agen A. Isinya:
  - nama branch dan hash commit terakhir;
  - daftar file yang diubah;
  - hasil `pnpm ci` (`x/y`);
  - hasil grep `growfin`;
  - status REB-01..06;
  - temuan `F-21`+ bila ada;
  - catatan konflik yang mungkin muncul (seharusnya hanya di rancangan §11).
- **Selesai bila:** laporan terkirim. Agen B berhenti di sini. Perbaikan lanjutan hanya bila owner meneruskan permintaan dari Agen A.

## 4. Kondisi berhenti

- `pnpm ci` baseline merah.
- Perlu menyunting file di luar daftar milik B (termasuk bila `F-02` ternyata belum selesai).
- `origin/main` atau `origin/dev` berubah dan menyentuh file milik B.
- Rancangan tidak bisa diterapkan tanpa mengubah perilaku publik selain yang dirancang.
- Registry npm tidak bisa diakses setelah 2 percobaan berjarak.

## 5. Gaya laporan

Bahasa Indonesia. Setiap klaim "lulus" disertai output uji atau commit. Jangan menulis yang direncanakan seolah sudah jadi. Status `VERIFIED` hanya diberikan owner.
