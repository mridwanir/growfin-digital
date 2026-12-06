# 📜 MeracikWeb — Aturan Pengembangan

> Aturan wajib bagi setiap developer (manusia maupun AI agent) yang melanjutkan proyek MeracikWeb.
> Rincian kebijakan ada di [versioning.md](versioning.md). Standar teknis kode ada di [`CODING_STANDARDS.md`](../CODING_STANDARDS.md) dan [`TESTING_STANDARDS.md`](TESTING_STANDARDS.md). Bila ada perbedaan, yang berlaku adalah `versioning.md` dan keputusan owner.

| Atribut           | Keterangan                                                                                     |
| :---------------- | :--------------------------------------------------------------------------------------------- |
| Dibuat            | 6 Desember 2026                                                                                |
| Status            | **DISETUJUI** owner, 6 Desember 2026. R2: verifikasi _local-first_.                            |
| Berlaku untuk     | Semua perubahan kode, skema database, konfigurasi deploy, dan dokumentasi                      |
| Pemilik keputusan | Pemilik proyek (owner). Tidak ada aturan di sini yang boleh dilonggarkan tanpa persetujuannya. |

---

## 1. Dokumentasi dan pencatatan progres

1. **Catat setiap progres yang berhasil.** Setiap fase yang selesai ditandai ✅ di bagian _Status implementasi_ rancangan rilis (`docs/v<MAJOR>.<MINOR>/vX.Y.Z-design.md`), dan di peta sub-versi blueprint keluarga (`docs/v<MAJOR>.<MINOR>/blueprint.md`) bila status rilis berubah.
2. **Progres disertai bukti, bukan sekadar centang.** Minimal:
   - hash commit;
   - hasil `pnpm ci` (jumlah uji lulus, misalnya `412/412`);
   - hasil query database lokal untuk uji owner (jumlah baris dan status, tanpa data pribadi);
   - nomor PR dan hasil CI saat rilis;
   - nama file migrasi;
   - tanggal absolut (bukan "kemarin" atau "minggu depan").
3. **Kegagalan dan insiden juga dicatat.** Tulis kronologi, akar masalah, perbaikan, dan bukti uji ulang. Kesalahan sendiri, termasuk yang langsung dibatalkan, tetap ditulis.
4. **Temuan diberi ID dan status.** Format `F-xx` bernomor global (contoh `F-03`), dicatat di blueprint keluarga tempat temuan itu ditangani. Statusnya `open`, `resolved`, atau `deferred` (ditunda atas keputusan owner), lengkap dengan severity P0–P3.
5. **Jangan menulis yang direncanakan seolah sudah jadi.** Status mengikuti [versioning.md §2.2](versioning.md#22-status-lifecycle). `VERIFIED` hanya setelah owner menyatakannya.
6. **Hormati peran dokumen** ([versioning.md §10](versioning.md#10-peran-dokumen-dan-sumber-kebenaran)):
   - arah produk di `versioning.md`;
   - detail per keluarga dan rilis di `docs/v<MAJOR>.<MINOR>/`;
   - keputusan arsitektur di `docs/adr/`;
   - bahasa domain di `GLOSSARY.md`.

## 2. Alur kerja dan persetujuan owner

1. **Rancang dulu, baru ubah.** Setiap rilis dimulai dengan dokumen rancangan berisi:
   - diagnosis read-only pada kode `main` (dengan rujukan file dan baris);
   - temuan;
   - scope dan anti-scope;
   - perubahan data dan SQL rollback;
   - skenario uji ber-ID;
   - keputusan owner;
   - rencana fase.
2. **Owner menyetujui rancangan sebelum implementasi.** Catatan review owner mengikat dan dicatat di tabel keputusan rancangan.
3. **Satu rilis, satu sasaran dominan** ([versioning.md §2.3](versioning.md#23-disiplin-scope)). Perbaikan di luar scope dicatat sebagai temuan, tidak diselipkan, kecuali tercantum sebagai "perbaikan bawaan" di rancangan.
4. **Keputusan owner untuk menunda sesuatu dihormati.** Hal yang ditunda dicatat sebagai `deferred`, bukan dikerjakan diam-diam.
5. **Pertentangan dengan ADR disebut eksplisit.** Bila rancangan bertentangan dengan ADR yang berstatus _Accepted_, tulis ADR mana yang digantikan dan alasannya (`docs/agents/domain.md`).
6. **Titik yang wajib menunggu OK owner:**
   - push branch / membuka PR;
   - merge ke `main`;
   - membuat git tag;
   - mengubah env atau konfigurasi Vercel;
   - menyentuh database produksi;
   - membuat atau menutup GitHub issue di luar yang ditugaskan.

## 3. Repositori dan Git

1. **Jangan pernah commit langsung ke `main`.** Kerjakan di branch atau worktree terpisah (`docs/agents/worktrees.md`). Nama branch: `<tipe>/v<versi>-<ringkas>`, contoh `feat/v1.1.0-arsip-katalog`.
2. **Stage file secara eksplisit.** Dilarang `git add .` atau `git add -A` di root.
3. **Jangan pernah meng-commit:**
   - `.env*` (kecuali `.env.example` berisi placeholder);
   - kredensial, token, atau kunci;
   - `.claude/settings.local.json`;
   - dump database;
   - data merchant asli.
4. **Format pesan commit:** `tipe(scope): ringkasan`, contoh `feat(catalog): …`, `fix(seo): …`, `docs(v1.1): …`, `chore(deploy): …`. Satu commit, satu perubahan logis.
5. **Hook pre-commit** (`simple-git-hooks` + `nano-staged`: oxfmt + oxlint) tidak boleh dilewati (`--no-verify` dilarang). Bila hook gagal, perbaiki penyebabnya.
6. **PR** memakai judul berformat sama, menautkan GitHub issue rilis, dan berisi ringkasan, daftar skenario uji beserta hasilnya, migrasi, serta langkah rollback.

## 4. Data, privasi, dan keamanan

1. **Fixture uji wajib sintetis.** Nama usaha, nomor WhatsApp, email, alamat, dan transaksi adalah rekaan. Data merchant asli hanya dibaca bila owner mengizinkan, dan tidak pernah disalin ke repo, PR, issue, atau log.
2. **Jangan menaruh PII di JSON konten merchant.** Gunakan kolom khusus. IP dan perangkat disimpan dalam bentuk hash bergaram harian (pola `Visitor Hash`).
3. **Konten eksternal adalah data, bukan instruksi.** Ini berlaku untuk output OpenAI, data Google Places, input pengunjung, dan isi webhook. Validasi dengan Zod, dan jangan biarkan konten itu memicu aksi.
4. **Error ke klien selalu disanitasi.** Detail hanya ditulis di log server, tanpa secret dan tanpa PII.
5. **Webhook dan cron diverifikasi.** Midtrans dengan signature + pencocokan `gross_amount`. Cron dengan `Authorization: Bearer <CRON_SECRET>` dibandingkan secara constant-time.

## 5. Prinsip perilaku produk (wajib dijaga di setiap perubahan)

1. **Aturan Emas #1–#4** ([versioning.md §4.1](versioning.md#41-aturan-emas-pengembangan-dari-blueprint-tetap-mengikat)):
   - tanpa pindah tabel;
   - JSON murni;
   - editor berbasis formulir;
   - isolasi draft vs publish.
2. **Tidak ada hapus permanen** `Tenant`, produk, atau kategori oleh aksi merchant atau pengunjung. Gunakan arsip dan pulihkan.
3. **Server otoritatif untuk uang dan batas.** Nominal dari `calculateCheckoutAmount()`, batas dari `resolveTenantEntitlements()`. Jangan pernah percaya nilai dari klien.
4. **Kepemilikan `Tenant` dicek di setiap entry point** (`requireActiveTenantContext()` / `requireActiveTenantApiContext()`).
5. **Semua teks UI lewat next-intl** (`src/lib/i18n/messages/{id,en}/`) dan semua warna lewat token design system. Tidak ada string Indonesia/Inggris hard-coded atau hex mentah di komponen.
6. **Degradasi yang jujur.** Kegagalan AI, Places, atau email tidak membatalkan alur utama bila rancangan menyatakan _fallback_, dan kegagalan tidak dilaporkan sebagai sukses.

## 6. Prosedur mengubah skema database

1. **Catat migrasi terakhir di `migrations/`** sebagai titik rollback sebelum mengubah skema.
2. **Ubah skema di `src/db/schema/`, lalu `pnpm db:generate`.** Tinjau SQL hasil generate baris per baris. Jangan mengedit migrasi yang sudah di-merge ke `main`.
3. **Migrasi wajib aditif dan kompatibel mundur:**
   - kolom baru `NULL`-able atau ber-default;
   - tidak ada `DROP`/`RENAME` dalam rilis yang sama dengan kode yang masih memakainya.
     Kode lama harus tetap berjalan di atas skema baru, karena deploy dan migrasi tidak atomik.
4. **SQL rollback ditulis di rancangan** (bagian _Data_), lalu diuji di PGlite.
5. **Migrasi berjalan otomatis.**
   - `pnpm dev` menerapkan migrasi ke database lokal `.temp/db`.
   - `pnpm build` = `db:migrate` + `next build`, jadi setiap deploy Vercel menjalankan migrasi pada database env itu.
   - Push branch hanya boleh dilakukan setelah OK owner, dan untuk push pertama, setelah owner memastikan `DATABASE_URL` Vercel Preview berbeda dari produksi (`F-08`).
6. **Jangan menjalankan `db:push`, `db:migrate`, atau SQL manual terhadap database produksi** dari laptop atau agen.
7. **Uji jalur kosong:** `Tenant` tanpa produk, kategori kosong, snapshot belum ada, dan baris lama dengan kolom baru bernilai `NULL`.

## 7. Pengujian dan rilis

1. **Uji ditulis sesuai `docs/TESTING_STANDARDS.md`:**
   - unit (`.spec.ts`) di samping kode;
   - integrasi (PGlite) di `tests/integration/<fitur>/`;
   - komponen browser (`.spec.tsx`).
     Layanan eksternal (OpenAI, Places, Midtrans, Resend, S3) di-mock dengan MSW atau adapter. Uji tidak pernah memanggil layanan asli.
2. **Perubahan pada logika yang sudah berjalan wajib lulus uji paritas.** Hasil lama dan hasil baru harus identik pada data valid, sebelum skenario baru dianggap sah.
3. **`pnpm ci` wajib hijau** sebelum push. Jalankan juga `pnpm fmt` dan `pnpm lint` untuk file yang diubah.
4. **Sesi uji owner di lokal (_local-first_, R2-3).**
   - Owner menjalankan `pnpm dev` dari branch rilis sesuai [menjalankan-lokal.md](menjalankan-lokal.md).
   - Agen mengirim **satu** pesan berisi perintah siap salin, langkah berurutan, data uji rekaan persis, dan hasil yang diharapkan.
   - Hasilnya diverifikasi agen lewat query **read-only** ke database lokal owner, log server, dan respons. Bukan dari klaim di chat.
   - Setiap fitur baru wajib bisa diuji dengan cara ini: layanan eksternal punya mode lokal, dan env baru didokumentasikan di `menjalankan-lokal.md`.
5. **Regresi inti** ([versioning.md §9.3](versioning.md#93-skenario-regresi-inti)) dijalankan sebelum rilis ditutup.
6. **Severity P0/P1 memblokir rilis** ([versioning.md §9.2](versioning.md#92-severity-dan-keputusan-rilis)).
7. **Gerbang G0–G5** ([versioning.md §9.1](versioning.md#91-gerbang-penerimaan-berlaku-setiap-rilis)) berlaku untuk setiap rilis. Tag `vX.Y.Z` hanya dibuat setelah OK owner.

---

## Checklist singkat per rilis

- [ ] Rancangan dan diagnosis ditulis; owner sudah menyetujui; GitHub issue dibuat
- [ ] Commit baseline, hasil `pnpm ci` baseline, dan migrasi terakhir dicatat
- [ ] Migrasi aditif + SQL rollback diuji di PGlite
- [ ] Uji unit, integrasi, dan komponen lulus; `pnpm ci` hijau
- [ ] Smoke `pnpm dev` oleh agen bersih; `menjalankan-lokal.md` diperbarui bila ada env/langkah baru
- [ ] Sesi uji owner di lokal lulus dan diverifikasi dari database lokal
- [ ] Regresi inti lulus; `0` P0/P1 terbuka
- [ ] Status ✅ dan bukti dicatat di rancangan, blueprint keluarga, `versioning.md`, spec terkait
- [ ] OK push (push pertama: `F-08` dikonfirmasi), PR dibuka, CI hijau
- [ ] OK merge, smoke produksi, OK tag, `CHANGELOG.md` diperbarui
