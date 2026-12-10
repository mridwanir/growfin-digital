# Prompt Eksekusi — MeracikWeb `v1.1.1`: Media ke Cloudinary (Agen B)

> Dokumen ini adalah **brief** yang dibaca Agen B. Brief ini sudah memuat persetujuan owner untuk semua langkah di bagian **Wewenang**. Hal di luar itu tetap harus ditanyakan.

> **Status per 10 Desember 2026:** baseline kode `main` `4145fb1`. Dokumen acuan ada di PR `docs/reset-blueprint`. Pasangan brief ini adalah [agent-prompt-v1.1.0.md](agent-prompt-v1.1.0.md): Agen A mengerjakan paket, gating, dan arsip katalog secara paralel, dan menjadi integrator. Akun Cloudinary owner sudah siap (keputusan D-06).

## Cara menjalankan

Sesi Claude Code baru dengan worktree sendiri. Basisnya `main` terbaru bila PR `docs/reset-blueprint` sudah di-merge; bila belum, `origin/docs/reset-blueprint`. Nama branch: `feat/v1.1.1-cloudinary`.

| Pesan         | Ketik                                                                                                                                                                                        |
| :------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (mode plan) | `Baca docs/rilis/agent-prompt-v1.1.1.md beserta sumber kebenarannya, jalankan Fase 0 (hanya baca), lalu STOP dan laporkan. Jangan mengubah file apa pun selain docs/rilis/v1.1.1-design.md.` |
| 2 (inti)      | `Lanjutkan v1.1.1 sesuai brief mulai Fase 1. Berhenti di titik STOP dan Kondisi Berhenti.`                                                                                                   |

**Fase 0 adalah titik STOP wajib.** Jangan mengubah kode apa pun sebelum supervisor dan owner menyetujui laporan Fase 0.

---

## 1. Masalah

Media disimpan di storage kompatibel S3, bukan Cloudinary seperti blueprint §3.2 dan §10.3:

- `src/lib/storage/s3.ts` mengunggah dan menghapus objek lewat `@aws-sdk/client-s3`. Kuncinya `uploads/<tenantId>/media/<uuid>.<ext>`.
- `src/lib/storage/schemas.ts:3` membatasi ukuran **5 MB**, padahal blueprint 1 MB. Daftar MIME juga menerima `image/svg+xml` dan tipe `image/*` apa pun.
- Gambar disajikan apa adanya, tanpa konversi otomatis ke WebP/AVIF.
- Jalur unggah:
  - klien: `src/lib/storage/client.ts`, dipakai `src/features/catalog/products/media-gallery-field.tsx`;
  - server: `src/app/api/storage/upload/route.ts` dan `delete/route.ts`;
  - pembersihan: `src/features/catalog/storage-cleanup.ts`.
- Env S3 (`AWS_*`) wajib di `src/lib/env.ts`.

## 2. Sasaran

1. **Adapter media Cloudinary** menggantikan S3 di balik antarmuka yang sama, sehingga vendor bisa diganti lagi tanpa mengubah pemanggil (blueprint §3.3 dan §14 butir 11).
2. **Unggahan hanya lewat server atau bertanda tangan.**
   - Tidak ada unggahan unsigned dari browser (blueprint §9.2 butir 9, roadmap §5).
   - Setiap aset diberi ruang nama per website, agar tidak bisa dipakai lintas website.
3. **Batas dan format.**
   - Maks. **1 MB** per gambar, diperiksa di server.
   - Kompresi di browser sebelum unggah, supaya foto HP tetap bisa diunggah.
   - Sajian otomatis WebP/AVIF (`f_auto`, `q_auto` atau setara).
   - Perlakuan SVG diputuskan di Fase 0: ditolak, atau disanitasi.
4. **Simpan alamat + pengenal aset** (blueprint §10.3), sehingga aset lama bisa dihapus saat diganti.
   - Penghapusan hanya untuk aset yang tidak dirujuk versi live.
   - Penghapusan hanya oleh pemilik website (blueprint §9.2 butir 9).
5. **Pencabutan S3:** env `AWS_*`, dependensi `@aws-sdk/client-s3`, dan kode S3 dihapus setelah adapter Cloudinary terbukti lewat uji.
6. **Mode lokal dan uji:**
   - uji otomatis tidak pernah memanggil Cloudinary asli (mock MSW atau adapter);
   - `pnpm dev` tetap berjalan tanpa kunci Cloudinary asli (unggah gagal dengan pesan jelas; fitur lain berjalan).

## 3. Sumber kebenaran

1. [`docs/blueprint.md`](../blueprint.md): §3.2, §3.3, §9.2 (butir 7, 9, 10), §10.3, §14.
2. [`docs/roadmap.md`](../roadmap.md): §3.2 `v1.1.1`, §4 (D-06, D-07), §5 larangan.
3. [`docs/aturan-pengembangan.md`](../aturan-pengembangan.md): §4 kerja paralel, §6, §9 gerbang kualitas.
4. [`docs/retensi-data.md`](../retensi-data.md): baris gambar (aset yang diganti dihapus dalam 30 hari).
5. `CODING_STANDARDS.md`: bagian infrastruktur `src/lib/` dan HTTP client. `docs/TESTING_STANDARDS.md`: mock layanan eksternal.
6. Kode:
   - `src/lib/storage/**`;
   - `src/app/api/storage/**`;
   - `src/features/catalog/storage-cleanup.ts`;
   - `src/features/catalog/products/media-gallery-field.tsx`;
   - `src/lib/env.ts`;
   - `next.config.ts` (`images.remotePatterns`);
   - `src/lib/rate-limit.ts` (kebijakan `storage`, hanya dibaca).
7. Dokumentasi resmi Cloudinary untuk signed upload, transformasi `f_auto`/`q_auto`, dan penghapusan aset. Catat versi dan tautan yang dipakai di rancangan.

## 4. Wewenang (sudah disetujui owner)

- **Membuat** `docs/rilis/v1.1.1-design.md`, berisi diagnosis Fase 0, keputusan, skenario uji, status implementasi, dan bukti. Commit lokal di branch sendiri.
- **Mengubah kode** di daftar file milik Agen B (§5) setelah Fase 0 disetujui, termasuk uji.
- **Menambah dependensi** SDK Cloudinary resmi (atau memakai REST API lewat `@/lib/http/client`, pilih di Fase 0), dan **mencabut** `@aws-sdk/client-s3`.
- **Menambah env Cloudinary** di `src/lib/env.ts`, `.env.example` (placeholder), dan `.env.test`.
- **Menjalankan** `pnpm dev` dan `pnpm ci` di lokal.
- **Tidak termasuk (wajib tanya):**
  - file milik Agen A (§5);
  - **migrasi database** (bila pengenal aset butuh kolom baru: STOP dan laporkan usulan);
  - memakai kunci Cloudinary asli di uji otomatis;
  - mengubah env Vercel;
  - memindahkan gambar yang sudah ada di S3 (belum ada pelanggan, D-11; cukup catat di rancangan);
  - push, membuka PR, merge, tag;
  - menulis ke `docs/findings.md`, `docs/roadmap.md`, `docs/blueprint.md`, atau `docs/menjalankan-lokal.md` (usulkan teksnya di laporan).

## 5. Daftar file

| Milik Agen B (boleh diubah)                                                                                          | Milik Agen A (dilarang disentuh)                                                                                                                                      |
| :------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/storage/**`                                                                                                 | `src/features/billing/**`, `src/db/schema/**`, `migrations/**`                                                                                                        |
| `src/app/api/storage/**`                                                                                             | `src/features/catalog/**`, **kecuali** dua baris di kolom kiri                                                                                                        |
| `src/features/catalog/storage-cleanup.ts`, `storage-cleanup.spec.ts`                                                 | `src/features/editor/**`, `src/features/storefront/**`, `src/features/dashboard/**`, `src/features/marketing/**`, `src/features/generator/**`, `src/features/auth/**` |
| `src/features/catalog/products/media-gallery-field.tsx`, `media-gallery-field.spec.tsx`                              | `src/app/(storefront)/**`, `src/app/(dashboard)/**`, `src/app/(marketing)/**`, `src/app/api/checkout/**`, `src/app/api/midtrans/**`                                   |
| `src/lib/env.ts`, `src/lib/env.spec.ts`, `.env.example`, `.env.test`                                                 | `src/lib/i18n/messages/{id,en}/{billing,catalog,dashboard,editor,marketing,storefront}.json`                                                                          |
| `src/lib/i18n/messages/{id,en}/common.json` beserta `.d.json.ts` (hanya untuk teks unggah)                           | `vercel.json`                                                                                                                                                         |
| `package.json`, `pnpm-lock.yaml` (hanya dependensi media), `next.config.ts` (hanya `images`), `knip.json` bila perlu | —                                                                                                                                                                     |
| `tests/integration/**` untuk storage                                                                                 | —                                                                                                                                                                     |

File yang tidak tercantum di kedua kolom: **STOP dan tanya** sebelum mengubahnya. Teks untuk pengguna yang dibutuhkan `media-gallery-field.tsx` diletakkan di `common.json`.

## 6. Aturan keras

- **Antarmuka stabil.** Pemanggil (`media-gallery-field`, `storage-cleanup`, route storage) hanya bergantung pada fungsi di `src/lib/storage/`. Tidak ada impor SDK Cloudinary di luar `src/lib/storage/`.
- **Rahasia hanya di server.** `API secret` Cloudinary tidak pernah terkirim ke browser. Tanda tangan dibuat di server untuk tenant milik sesi.
- **Kepemilikan dicek sebelum hapus.** Aset hanya dihapus bila pengenalnya berada di ruang nama website milik sesi. Pertahankan logika `isTenantStorageKey` atau padanannya.
- **Arsip tidak menghapus gambar.** Agen A mengubah aksi hapus katalog menjadi arsip. `storage-cleanup.ts` tidak boleh dipanggil dari jalur arsip.
- **Rate limit `storage`** tetap berlaku di route unggah dan hapus.
- **Tidak mengikuti URL bebas dari pengguna.** Unggah menerima berkas, bukan URL untuk diambil server.
- **i18n dan design system** untuk setiap teks dan tampilan baru.
- **Data uji sintetis.** Tidak ada kunci, cloud name asli, atau URL produksi di repo.

## 7. Fase

### Fase 0 — Diagnosis read-only (**STOP**)

Tulis di `docs/rilis/v1.1.1-design.md`:

- peta lengkap jalur unggah, sajian, dan hapus gambar saat ini (file dan baris), termasuk semua tempat URL gambar disimpan (kolom, JSON blok) dan dirender (`next/image`, `<img>`);
- pilihan: SDK resmi vs REST API, dan unggahan lewat server vs signed upload dari browser. Sertakan alasan, dampak ke batas 1 MB, dan dampak ke Vercel (batas ukuran body route);
- cara menyimpan pengenal aset **tanpa migrasi**. Bila tidak mungkin: STOP dengan usulan migrasi;
- perlakuan SVG dan tipe MIME yang diizinkan;
- strategi kompresi di browser;
- rencana pencabutan S3;
- skenario uji ber-ID (§8), rencana fase, dan daftar file yang akan diubah, dicek terhadap §5;
- kandidat temuan baru.

Lalu **STOP**.

### Fase 1 — Adapter Cloudinary dan route

Adapter, env, route unggah dan hapus, kepemilikan, rate limit. Uji unit dan integrasi dengan mock.

### Fase 2 — Klien dan sajian

Kompresi dan batas 1 MB di `media-gallery-field`, sajian `f_auto`/`q_auto`, dan `next.config.ts`.

### Fase 3 — Pencabutan S3

Hapus kode, env, dan dependensi S3. Jalankan `knip` dan `pnpm ci`.

### Fase 4 — Uji owner (**STOP**)

Siapkan **satu** pesan uji owner dengan kunci Cloudinary milik owner di `.env.local`. Pesan itu berisi langkah unggah, ganti, dan hapus gambar produk, serta hasil yang diharapkan (termasuk memeriksa format WebP/AVIF di tab Network browser).

### Fase 5 — Penutupan

Isi bukti di `v1.1.1-design.md`. Laporkan kandidat temuan untuk `findings.md` (ditulis supervisor) dan teks usulan untuk `docs/menjalankan-lokal.md`. Commit lokal. Serahkan branch ke Agen A untuk integrasi (lewat supervisor). Tanpa push, merge, atau tag.

## 8. Skenario uji minimal

| #   | Skenario                                                                                                | Harapan                                                                                  |
| :-- | :------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------- |
| M1  | Unggah JPEG 3 MB dari HP lewat form produk                                                              | Dikompresi di browser ≤ 1 MB, terunggah, tampil di pratinjau                             |
| M2  | Unggah berkas > 1 MB yang lolos dari klien (panggil route langsung)                                     | Ditolak server dengan pesan jelas                                                        |
| M3  | Unggah berkas bukan gambar, atau SVG                                                                    | Sesuai keputusan Fase 0; tidak ada skrip yang bisa dieksekusi                            |
| M4  | Gambar disajikan di storefront                                                                          | URL memakai transformasi otomatis; browser modern menerima WebP/AVIF                     |
| M5  | Ganti gambar produk                                                                                     | Aset lama dihapus bila tidak dirujuk versi live; aset baru tersimpan beserta pengenalnya |
| M6  | Hapus aset milik website lain lewat route                                                               | Ditolak (cek kepemilikan)                                                                |
| M7  | Arsip produk (setelah integrasi dengan Agen A)                                                          | Gambar tidak dihapus                                                                     |
| M8  | `pnpm dev` tanpa kunci Cloudinary asli                                                                  | Aplikasi berjalan; unggah gagal dengan pesan jelas                                       |
| M9  | Rate limit `storage`                                                                                    | Permintaan berlebih ditolak `429`                                                        |
| M10 | Kunci rahasia tidak ada di bundle klien                                                                 | `API secret` tidak ditemukan di keluaran build klien                                     |
| R1  | Regresi REG-03, REG-07 ([aturan-pengembangan §9.4](../aturan-pengembangan.md#94-skenario-regresi-inti)) | Tidak berubah                                                                            |

## 9. Kondisi berhenti

- Pengenal aset tidak bisa disimpan tanpa migrasi database.
- Perlu mengubah file milik Agen A, atau file di luar kedua kolom §5.
- Batas ukuran body route Vercel atau Next.js membuat unggahan lewat server tidak mungkin, dan signed upload butuh keputusan owner.
- Uji membutuhkan kunci Cloudinary asli.
- `origin/main` berubah pada file milik Agen B sejak branch dibuat.

## 10. Gaya laporan

Bahasa Indonesia, ringkas: apa yang dikerjakan, bukti (hash commit, hasil `pnpm ci`), kandidat temuan `F-11` dan seterusnya (sebut bahwa nomor final ditetapkan supervisor), dan satu pertanyaan bila butuh keputusan.
