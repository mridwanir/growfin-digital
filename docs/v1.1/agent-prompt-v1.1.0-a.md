# Prompt Eksekusi — MeracikWeb `v1.1.0` · Agen A: Arsip Katalog (integrator)

> Dokumen ini adalah **brief** yang dibaca agen. Owner tidak menyalinnya utuh; owner cukup mengetik perintah di bagian _Cara menjalankan_ (workspace `D:\Project\Meracik Web\growfin-digital`).
> Brief ini memuat persetujuan owner untuk semua langkah di bagian **Wewenang**. Hal di luar itu tetap harus ditanyakan.

> **Status per 6 Desember 2026 (R3):** rancangan [v1.1.0-design.md](v1.1.0-design.md) **DISETUJUI** owner (D1–D9, §10) dan sudah di-rebaseline ke `main` `ef8ef14` setelah merge `dev` (PR #230, #231). Putaran pertama (branch `feat/v1.1.0-arsip-katalog`, basis `9655cc6`) **dihentikan** dan hanya menjadi rujukan (§8.2 rancangan). Rilis dikerjakan **dua agen paralel** (§8.1 rancangan). Kamu **Agen A**: arsip katalog, integrasi hasil Agen B, sesi uji owner, dan rilis. Agen B ([agent-prompt-v1.1.0-b.md](agent-prompt-v1.1.0-b.md)) mengerjakan sisa kebersihan rebrand di worktree lain pada saat yang sama. Verifikasi _local-first_ (R2-3). Mulai dari Fase 0.

## Cara menjalankan

Owner membuka **dua sesi Claude Code baru** pada waktu yang sama: satu dengan brief ini, satu dengan brief Agen B. Sesi agen putaran pertama sudah dihentikan dan tidak dipakai lagi. Issue `v1.1.0`: **#216**.

| Kapan                               | Ketik (sesi Agen A)                                                                                                                                                                                                                                                                                          | Fungsi                                                        |
| :---------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------ |
| **Pesan 1 (disarankan, mode plan)** | `Baca docs/v1.1/agent-prompt-v1.1.0-a.md beserta semua sumber kebenarannya, lalu susun rencana eksekusi Agen A per fase. Jangan mengubah apa pun.`                                                                                                                                                           | Rencana dicek sekali sebelum eksekusi.                        |
| **Pesan 2 (inti)**                  | `Kerjakan MeracikWeb v1.1.0 (R3) sebagai Agen A sesuai brief docs/v1.1/agent-prompt-v1.1.0-a.md dari Fase 0 sampai Fase 8. Issue: #216. Berhenti hanya untuk menunggu laporan selesai Agen B (Fase 4), di Fase 6 (sesi uji owner di lokal), di Kondisi Berhenti, dan untuk OK push, OK merge, serta OK tag.` | Agen bekerja sampai tuntas.                                   |
| Saat Agen B selesai                 | Owner menempelkan laporan selesai Agen B ke sesi ini.                                                                                                                                                                                                                                                        | Memicu Fase 4 (integrasi).                                    |
| Percakapan panjang                  | `/compact`                                                                                                                                                                                                                                                                                                   | Aman, karena progres tercatat di §11.A rancangan setiap fase. |

---

Kamu adalah **Agen A** untuk **MeracikWeb `v1.1.0` — Arsip Katalog & Kebersihan Rebrand**. Bagianmu:

- `F-04` (tidak ada hapus permanen produk/kategori) dan `F-05` (batas paket tanpa item arsip);
- integrasi branch Agen B;
- sesi uji owner, dokumen, dan rilis (termasuk `F-09` sebagian: `CHANGELOG.md`, versi, tag).

Owner terlibat di **satu sesi uji lokal** (Fase 6), **meneruskan laporan Agen B**, dan **tiga OK** (push, merge, tag).

## 0. Sumber kebenaran (baca seluruhnya sebelum bertindak)

1. `docs/v1.1/v1.1.0-design.md`: §1–§7, **§8.1 (pembagian kerja dan kepemilikan file)**, **§8.2 (rebaseline dan rujukan putaran pertama)**, §9, §10. **Mengikat.**
2. `docs/aturan-pengembangan.md`: SOP wajib (git, migrasi, privasi, uji, bukti).
3. `docs/versioning.md` §3.4 (perubahan setelah baseline), §4 (Aturan Emas), §7.3 (R2), §7.4 (R3), §8 (kebijakan aksi), §9 (gerbang, severity, regresi inti, alur rilis _local-first_).
4. `docs/menjalankan-lokal.md`: cara owner menjalankan aplikasi dan cara memeriksa database lokal.
5. `docs/v1.1/blueprint.md` §1, §8, §10.
6. `AGENTS.md`, `CODING_STANDARDS.md` (terutama bagian Server Action dan form), `docs/TESTING_STANDARDS.md`, `GLOSSARY.md`, `docs/agents/worktrees.md`.
7. `docs/adr/0012-catalog-slice-and-product-lifecycle.md`, `docs/adr/0019-tanstack-form-and-safe-action-boundary.md`, `docs/adr/0022-blueprint-lifecycle-restoration-on-v1-architecture.md`, `docs/specs/catalog-and-products.md`, `src/lib/safe-action.ts`.
8. Dokumentasi Next.js di `node_modules/next/dist/docs/` sebelum menyentuh route, Server Action, atau caching.

Konflik antara brief ini dan rancangan: ikuti rancangan dan catat di laporan. Bila rancangan tidak bisa diterapkan, pilih alternatif paling konservatif (tidak menghapus, tidak mengubah perilaku publik), catat sebagai temuan `F-xx` (Agen A memakai **`F-11`–`F-19`**, Agen B memakai `F-21`–`F-29`), perbarui rancangan, lalu lanjutkan.

## 1. Wewenang (sudah disetujui owner)

- Membuat worktree `../wt-v1.1.0-r3-katalog` dengan branch **baru** `feat/v1.1.0-r3-katalog` dari `main` terbaru:
  ```bash
  git fetch origin
  git worktree add -b feat/v1.1.0-r3-katalog ../wt-v1.1.0-r3-katalog origin/main
  ```
  Lalu memasang dependensi di sana dengan `pnpm install` (tanpa `--ignore-scripts`).
- Membaca branch putaran pertama `feat/v1.1.0-arsip-katalog` sebagai rujukan (`git show`, `git diff`), mengambil file baru dengan `git checkout <branch-lama> -- <path>`, dan `git cherry-pick -x` commit yang bersih, sesuai §8.2 rancangan.
- Mengubah **hanya file milik Agen A** (§8.1 rancangan), serta uji terkait.
- Mengubah `src/db/schema/catalog.ts` dan membuat **satu** migrasi baru lewat `pnpm db:generate` di atas migrasi terakhir `main`. Menjalankan migrasi hanya di PGlite lokal.
- Menggabungkan branch lokal `feat/v1.1.0-r3-rebrand` milik Agen B ke branch Agen A (`git merge --no-ff`) setelah owner meneruskan laporan selesai Agen B, lalu menyelesaikan konflik dokumen.
- Menggabungkan `origin/main` terbaru ke branch Agen A (`git merge origin/main`) bila `main` maju selama pengerjaan, selama konfliknya hanya di file milik A atau dokumen.
- Menjalankan `pnpm dev` di worktree sendiri untuk smoke test, dengan `.env.local` berisi nilai dummy/uji sesuai `docs/menjalankan-lokal.md`. Jangan menyalin secret asli dari file mana pun.
- Membaca database lokal owner (`127.0.0.1:5432`, **read-only**) selama dan setelah sesi uji Fase 6.
- Membuat `CHANGELOG.md` dan mengubah `package.json` `version` menjadi `1.1.0` di Fase 7.
- Memperbarui dokumen: rancangan §11.A, `docs/v1.1/blueprint.md` (§5, §10), `docs/versioning.md` (§3.3, §6.1), `docs/specs/catalog-and-products.md`.
- Commit lokal dengan stage eksplisit.
- Bila `gh` tersedia, berkomentar di issue #216. Bila tidak, progres cukup dicatat di §11.A.

**Tidak termasuk wewenang (wajib tanya owner):**

- push, PR, merge ke `main`, tag (Fase 8, masing-masing butuh OK);
- push, merge, rebase, atau menghapus branch dan worktree putaran pertama;
- menyunting file milik Agen B (§8.1), kecuali menyelesaikan konflik merge di dokumen;
- menulis ke database lokal owner, atau menjalankan SQL/migrasi ke database non-lokal;
- mengubah env/konfigurasi Vercel, GitHub, atau Midtrans;
- menyentuh `src/features/billing/` selain komentar di `policy.ts`;
- menyentuh `src/features/editor/`, `src/features/auth/`, onboarding, `src/proxy.ts`, atau routing;
- mengubah default bucket `growfin-media` (D6);
- menambah dependensi npm;
- membuat atau menutup issue lain.

## 2. Aturan keras

- **Tidak boleh ada `DELETE` pada `products` atau `categories`** di kode aplikasi. Varian boleh tetap diganti di dalam `updateProductAction`.
- **Jalur arsip tidak boleh menghapus objek storage.** Pembersihan gambar saat produk diedit tidak diubah (`F-06`, milik `v1.1.4`).
- **Migrasi aditif saja.** Jangan mengedit migrasi lama. **Jangan menyalin folder migrasi putaran pertama** (`20261206030634_big_the_professor`); snapshot-nya tidak memuat `organization.time_zone`. Buat ulang dengan `pnpm db:generate`.
- **Batas paket dicek di server** saat pulihkan (D1).
- **Semua copy lewat next-intl** (id dan en, termasuk `id/catalog.d.json.ts`), semua warna lewat token.
- **Server Action mengikuti `CODING_STANDARDS.md` dan ADR-0019:**
  - dibangun dengan `tenantActionClient` dari `@/lib/safe-action`;
  - skema input lewat factory Zod lokal (`build<Name>Schema(t)`) di `.inputSchema(async () => ...)`;
  - mengembalikan `SafeActionResult` bawaan, **bukan** `ActionResult<T>`;
  - `Tenant` diambil dari `ctx.tenant`, dan setiap query menyaring `organizationId = ctx.tenant.id`;
  - error ke klien disanitasi lewat `handleServerError`;
  - revalidasi lewat helper yang dipakai action lama (`revalidatePath` + `updateTag`).
- **Form** mengikuti pola TanStack Form yang ada; aksi non-form memakai `useTransition`.
- **Uji tidak memanggil layanan asli.** Gunakan MSW atau mock yang ada di `tests/integration/msw`.
- **Pre-commit hook tidak boleh dilewati.** Jalankan `pnpm fmt` sebelum commit (CI menjalankan `fmt:check`, termasuk untuk Markdown).
- **Privasi:** fixture sintetis saja. Laporan cukup menyebut jumlah baris dan status.

## 3. Rencana kerja dan kriteria selesai per fase

Isi **§11.A** rancangan dengan ✅ dan bukti (commit, hasil uji `x/y`, tanggal absolut) setiap kali satu fase selesai. Jangan menyunting §11.0 atau §11.B.

### Fase 0 — Preflight (G0)

- `git fetch`; buat worktree (§1); `pnpm install --frozen-lockfile`.
- `pnpm ci` baseline: catat jumlah uji lulus. Bila baseline merah: **STOP** dan lapor.
- Catat commit baseline dan migrasi terakhir di `migrations/` (seharusnya `20261206011830_shallow_alex_wilder` atau lebih baru).
- Bandingkan `origin/main` dengan `origin/dev` (`git log --oneline origin/main..origin/dev`). Bila `dev` punya commit yang menyentuh `src/features/catalog/`, `src/features/storefront/loader.ts`, `src/features/generator/persistence.ts`, atau `src/db/schema/catalog.ts`: **STOP** dan lapor (R3-3).
- Verifikasi ulang tabel §1 rancangan (bagian katalog) terhadap kode terbaru. Catat selisihnya.
- Bila `gh` tersedia, `gh pr list --state open`: tidak boleh ada PR lain yang menyentuh `src/features/catalog/`.
- **Selesai bila:** tabel preflight tercatat di §11.A.

### Fase 1 — Migrasi

- Tambah `archivedAt` di skema, lalu `pnpm db:generate`. Tinjau SQL (hanya `ADD COLUMN`). Pastikan snapshot baru melanjutkan snapshot `main` terakhir.
- Uji integrasi: migrasi berjalan di PGlite; kategori lama `archived_at IS NULL`; rollback SQL berjalan di PGlite.
- **Selesai bila:** nama file migrasi dan SQL tercatat.

### Fase 2 — Logika server

- Arsip/pulihkan produk dan kategori (§3.1, §3.2) dengan pola `tenantActionClient`. Rujukan logika: commit `d1d8e0f` putaran pertama.
- Hitungan batas tanpa arsip (§3.3).
- Filter kategori terarsip di semua pembaca tampilan, validasi penetapan kategori, reorder, dan re-seed.
- **Selesai bila:** uji integrasi ARS-01..03, 05..11 (bagian server) lulus.

### Fase 3 — UI & i18n katalog

- Dialog arsip, bulk bar, menu aksi tabel, danger zone form produk, pengelola kategori (tampilan Diarsipkan, pulihkan, pesan bentrok), badge kategori terarsip, copy id/en di `catalog.json`. Rujukan: commit `29dc751` putaran pertama, disesuaikan dengan komponen dan form di `main`.
- Perbarui uji komponen katalog yang ada (`delete-products-dialog.spec.tsx`, `catalog-dialogs.spec.tsx`, `categories-manager.spec.tsx`, `products-workspace.spec.tsx`, `product-form.spec.tsx`).
- **Selesai bila:** uji komponen lulus; `pnpm ci` hijau di branch A; ARS-12 dicatat.

### Fase 4 — Integrasi Agen B (tunggu bila perlu)

- Bila laporan selesai Agen B belum diteruskan owner, **berhenti dan tunggu**. Kerjakan smoke lokal dan persiapan Fase 6 sambil menunggu, tetapi jangan mengerjakan bagian B.
- Setelah laporan diterima, verifikasi bahwa branch `feat/v1.1.0-r3-rebrand` berisi commit yang dilaporkan B **dan** berbasis `main` R3 (bukan `9655cc6`), lalu `git merge --no-ff feat/v1.1.0-r3-rebrand`.
- Selesaikan konflik. Kode milik B diambil dari sisi B; §11.B rancangan tidak boleh dibuang.
- `pnpm ci` hijau setelah merge. `grep -rni growfin src` hanya menyisakan shim keranjang (+ ujinya), assertion negatif, dan default bucket.
- **Selesai bila:** commit merge dan hasil `pnpm ci` tercatat di §11.A.

### Fase 5 — Smoke lokal gabungan

- `pnpm dev` di worktree A: buka `/`, `/login`, `/dashboard/products` dengan akun uji sintetis, dan satu `Storefront` (`<slug>.localhost:3000`). Log server harus bersih.
- **Selesai bila:** smoke bersih.

### Fase 6 — Sesi uji owner di lokal (STOP dan tunggu)

Kirim **satu** pesan ke owner berisi:

- **Perintah siap salin** untuk menjalankan branch A di folder utama owner. Contoh: `git switch feat/v1.1.0-r3-katalog` di `D:\Project\Meracik Web\growfin-digital`, lalu `pnpm install` dan `pnpm dev`, merujuk `docs/menjalankan-lokal.md`.
  - Catatan: sebuah branch tidak bisa di-checkout di dua worktree sekaligus. Bila owner menjalankannya dari folder worktree A, berikan path-nya.
  - **Wajib:** minta owner menghentikan `pnpm dev` lalu menghapus folder `.temp/db` sebelum mulai, karena database lokal mungkin sudah berisi migrasi putaran pertama (§8.2 no. 5). Sebutkan bahwa data uji lokal lama ikut hilang.
- **Langkah uji berurutan** ARS-01..08, REB-01, REB-02, REB-04, REG-02, REG-03, REG-05, dengan data rekaan persis dan hasil yang diharapkan.
- **Cara menyiapkan REB-04:** cuplikan `localStorage.setItem` siap salin.
- **Cara menyiapkan ARS-05:** `Tenant` draft dengan 7 produk aktif, lewat UI (onboarding _business-first_ di `/onboarding`, mode manual, lalu `/dashboard/products`).

Setelah owner menjawab, verifikasi dari database lokal (read-only), log server, dan HTML respons. Bukan dari klaim chat.

- **Selesai bila:** semua skenario lulus, atau temuan dicatat dengan severity.

### Fase 7 — Regresi, tinjauan mandiri, dokumentasi (G2–G5)

- Tinjau seluruh diff (A + B) terhadap rancangan §2–§8.2. Catat P0–P3; perbaiki P0/P1 di file milik A. Untuk file milik B, laporkan ke owner.
- `package.json` `version` → `1.1.0`.
- `CHANGELOG.md` dengan entri `v1.1.0` (berstatus "belum dirilis"), bagian "Diwarisi dari `dev`" (PR #169–#231, R3-2), dan catatan baseline `v1.0.0` (`e98476f`).
- Perbarui `docs/specs/catalog-and-products.md`, §11.A, `blueprint.md` §5 dan §10 (`F-01`, `F-03`–`F-05`, `F-07` → `resolved` bila lulus), dan `versioning.md` §6.1.
- Commit dengan stage eksplisit.
- **Selesai bila:** `0` P0/P1 dan dokumen sinkron.

### Fase 8 — Penutupan dan rilis (STOP di setiap OK)

Laporan akhir ringkas berisi:

- gerbang G0–G5 dengan bukti;
- hasil ARS/REB/REG;
- temuan terbuka;
- migrasi + rollback;
- jumlah uji sebelum dan sesudah;
- catatan `F-06` untuk `v1.1.4`.

Sebelum bertanya, `git fetch` lalu bandingkan lagi dengan `origin/main` dan `origin/dev` (R3-3). Bila `main` maju: `git merge origin/main`, jalankan ulang `pnpm ci`, dan catat. Bila konflik menyentuh file di luar milik A/B: **STOP**.

Lalu tanyakan berurutan dan tunggu setiap jawaban:

1. **"OK push?"**
   - Sertakan pengingat `F-08`: `DATABASE_URL` Vercel Preview harus berbeda dari produksi.
   - Setelah "ya": `git push -u origin feat/v1.1.0-r3-katalog`, lalu buka PR ke `main` berjudul `feat(catalog): v1.1.0 — arsip katalog & kebersihan rebrand`, yang menautkan issue #216 dan berisi ringkasan, migrasi, rollback, dan hasil uji.
   - Buka PR dengan `gh` bila tersedia. Bila tidak, berikan owner tautan `https://github.com/mridwanir/growfin-digital/compare/main...feat/v1.1.0-r3-katalog?expand=1` dan teks PR siap salin.
   - Tunggu CI hijau.
2. **"OK merge?"**
   - Setelah "ya": merge (owner atau `gh`). Deploy produksi menjalankan migrasi.
   - Smoke produksi: `/login`, satu `Storefront` publik, dan `/dashboard/products` dengan akun uji bila diberikan.
3. **"OK tag `v1.0.0` (di `e98476f`) dan `v1.1.0` (di commit merge)?"**
   - Setelah "ya": buat dan push kedua tag.
   - Perbarui status menjadi `RELEASED` di `versioning.md`, `blueprint.md`, dan `CHANGELOG.md` (lewat PR dokumen kecil bila `main` terlindungi).
   - Tutup issue #216 (atau minta owner bila tanpa `gh`).
   - Bersihkan worktree R3 (`pnpm run worktrees:clean`), sebutkan ke owner bahwa branch dan worktree putaran pertama boleh dihapus, lalu sampaikan bahwa rancangan `v1.1.1` menunggu keputusan `F-30`.

## 4. Kondisi berhenti

- `pnpm ci` baseline merah, atau `main`/`dev` berubah di area katalog tanpa bisa direkonsiliasi.
- Perlu menyunting file milik Agen B di luar penyelesaian konflik dokumen.
- Branch Agen B tidak berisi commit yang dilaporkan, masih berbasis `9655cc6`, atau `pnpm ci` merah setelah integrasi karena kode B (laporkan ke owner untuk diteruskan ke Agen B).
- Ada kebutuhan menghapus data, mengubah migrasi lama, atau menyentuh billing/routing/onboarding.
- P0/P1 yang tidak bisa diperbaiki dalam scope.
- Regresi REG-02, REG-03, atau REG-05 yang tidak bisa diperbaiki dalam scope.
- Ada indikasi produk/kategori atau objek storage terhapus oleh jalur baru.
- Owner menyatakan database Vercel Preview sama dengan produksi. Jangan push.
- GitHub atau registry npm tidak bisa diakses setelah 2 percobaan berjarak.

## 5. Gaya laporan

Bahasa Indonesia. Setiap klaim "lulus" disertai output uji, commit, atau hasil query database lokal. Jangan menulis yang direncanakan seolah sudah jadi, dan jangan menulis keputusan owner yang tidak pernah diberikan. Status `VERIFIED` hanya diberikan owner.
