# 📜 MeracikWeb — Aturan Pengembangan

> Aturan wajib bagi setiap pelaksana (manusia maupun agen AI) yang mengerjakan MeracikWeb.
> Perilaku produk: [`blueprint.md`](blueprint.md). Urutan rilis dan log keputusan: [`roadmap.md`](roadmap.md). Standar teknis: [`CODING_STANDARDS.md`](../CODING_STANDARDS.md) dan [`TESTING_STANDARDS.md`](TESTING_STANDARDS.md).

| Atribut           | Keterangan                                                                   |
| :---------------- | :--------------------------------------------------------------------------- |
| Disusun ulang     | 10 Desember 2026                                                             |
| Status            | **DISETUJUI** owner, 10 Desember 2026                                        |
| Berlaku untuk     | Semua perubahan kode, skema database, konfigurasi deploy, dan dokumentasi    |
| Pemilik keputusan | Owner. Tidak ada aturan di sini yang boleh dilonggarkan tanpa persetujuannya |

---

## 1. Hierarki dokumen

Bila dua dokumen berbeda, yang lebih atas berlaku:

1. **Keputusan owner** yang tercatat di [roadmap.md §4](roadmap.md#4-log-keputusan).
2. **[`blueprint.md`](blueprint.md)**: perilaku produk yang wajib dipenuhi.
3. **[`roadmap.md`](roadmap.md)**: urutan rilis, log keputusan, larangan.
4. **Brief agen dan rancangan rilis** `docs/rilis/agent-prompt-vX.Y.Z.md` dan `docs/rilis/vX.Y.Z-design.md`: instruksi agen dan detail satu rilis.
5. **Standar teknis**: `CODING_STANDARDS.md`, `docs/TESTING_STANDARDS.md`.
6. **Glosarium** [`GLOSSARY.md`](../GLOSSARY.md): istilah dan pemetaannya ke kode.

Fakta implementasi selalu diambil dari kode di `main`, hasil CI, dan bukti uji, bukan dari dokumen.

Bila implementasi perlu berbeda dari blueprint, **blueprint diperbarui lebih dulu** dengan persetujuan owner (versi naik, dicatat di riwayat perubahan blueprint), baru kode diubah.

## 2. Dokumentasi dan pencatatan progres

1. **Catat setiap progres yang berhasil** di bagian _Status implementasi_ rancangan rilis, dan perbarui status rilis di [roadmap.md §3](roadmap.md#3-peta-rilis).
2. **Progres disertai bukti**, minimal:
   - hash commit;
   - hasil `pnpm ci` (jumlah uji lulus);
   - hasil query database lokal untuk uji owner (jumlah baris dan status, tanpa data pribadi);
   - nomor PR dan hasil CI saat rilis;
   - nama file migrasi;
   - tanggal absolut.
3. **Kegagalan dan insiden juga dicatat**: kronologi, akar masalah, perbaikan, dan bukti uji ulang.
4. **Temuan dicatat di [`findings.md`](findings.md)**, bukan di roadmap atau rancangan saja. Setiap temuan diberi ID global `F-xx`, severity P0–P3, status (`open`, `resolved`, `deferred`, `perlu verifikasi`), versi asal, versi penutup, dan bukti. Baris diperbarui pada commit yang sama dengan perbaikannya; rincian panjang boleh tetap di rancangan rilis dan ditautkan dari kolom bukti.
5. **Jangan menulis yang direncanakan seolah sudah jadi.** Status `DONE` hanya setelah semua gerbang lulus dan owner menyetujui tag.
6. **Keputusan baru** (produk atau arsitektur) dicatat di log keputusan roadmap sebelum dipakai di kode.

## 3. Alur kerja dan persetujuan owner

1. **Rancang dulu, baru ubah.** Setiap rilis dimulai dengan brief agen dari supervisor (§4.1). Fase 0 agen menghasilkan rancangan `docs/rilis/vX.Y.Z-design.md` berisi:
   - diagnosis read-only pada `main` (dengan rujukan file dan baris);
   - temuan;
   - scope dan anti-scope;
   - perubahan data dan SQL rollback;
   - skenario uji ber-ID;
   - pembagian kerja agen dan daftar file per agen;
   - rencana fase dan status implementasi.
2. **Owner menyetujui rancangan sebelum implementasi.** Catatan review owner mengikat.
3. **Satu rilis, satu sasaran dominan.** Perbaikan di luar scope dicatat sebagai temuan, kecuali tercantum sebagai "perbaikan bawaan" di rancangan.
4. **Titik yang wajib menunggu OK owner:**
   - push branch dan membuka PR;
   - merge ke `main`;
   - membuat git tag;
   - mengubah env atau konfigurasi Vercel;
   - menyentuh database produksi;
   - membuat atau menutup GitHub issue di luar yang ditugaskan.

## 4. Kerja paralel supervisor dan agen

1. **Supervisor** menyusun rancangan, membagi pekerjaan, meninjau setiap perubahan agen, menjalankan gerbang kualitas, dan melapor ke owner.
2. **Setiap agen bekerja di worktree dan branch sendiri** ([`docs/agents/worktrees.md`](agents/worktrees.md)), dari `main` terbaru.
3. **Daftar file per agen ditetapkan di rancangan.** Dua agen tidak boleh mengubah file yang sama. Bila agen perlu menyentuh file di luar daftarnya: berhenti dan lapor ke supervisor.
4. **Sebelum mulai dan sebelum menyerahkan hasil**, agen membandingkan branch-nya dengan `origin/main`. Bila `main` berubah pada file miliknya: berhenti dan lapor.
5. **Laporan agen bukan bukti.** Supervisor memeriksa diff, menjalankan uji, dan memverifikasi hasil sebelum menyatakan selesai.
6. **Integrasi** dilakukan supervisor atau satu agen yang ditunjuk sebagai integrator di rancangan.
7. **Model:** supervisor memakai Opus. Agen pekerja memakai **Sonnet** dengan _thinking_ (effort) **medium**. Pengaturan _auto-compact_ agen mengikuti [roadmap.md §4](roadmap.md#4-log-keputusan) (D-27).

### 4.1 Format brief agen

Setiap pekerjaan agen dimulai dari **brief** yang ditulis supervisor di `docs/rilis/agent-prompt-vX.Y.Z.md` (satu brief per agen; bila satu rilis dikerjakan dua agen, beri akhiran `-a` dan `-b`). Brief adalah satu-satunya instruksi agen, dan **memuat persetujuan owner** untuk semua langkah di bagian _Wewenang_. Hal di luar itu tetap harus ditanyakan.

Susunan wajib:

1. **Judul dan status:** versi, sasaran, kondisi `main` saat brief ditulis, dan brief pasangannya bila ada agen paralel.
2. **Cara menjalankan:** tabel pesan yang diketik owner ke sesi Claude Code baru (worktree sendiri). Pesan 1 selalu menjalankan **Fase 0 saja, lalu STOP**.
3. **Masalah:** kondisi sekarang, dengan rujukan file dan baris.
4. **Sasaran:** perilaku yang harus dicapai, dirujuk ke bagian blueprint.
5. **Sumber kebenaran:** dokumen dan file yang wajib dibaca, berurutan.
6. **Wewenang (sudah disetujui owner):** apa yang boleh dilakukan tanpa bertanya, dan daftar **Tidak termasuk (wajib tanya)**.
7. **Daftar file milik agen:** file yang boleh diubah, dan file yang dilarang disentuh karena milik agen lain.
8. **Aturan keras:** batasan yang tidak boleh dilanggar, termasuk larangan pola lama.
9. **Fase:**
   - **Fase 0 — Diagnosis read-only (STOP wajib):** agen menulis rancangan `docs/rilis/vX.Y.Z-design.md` (§3 butir 1), lalu berhenti. Tidak ada perubahan kode sebelum supervisor dan owner menyetujui laporan Fase 0.
   - **Fase 1…n — Implementasi:** dikerjakan bertahap, masing-masing dengan uji.
   - **Fase uji owner (STOP):** daftar langkah uji lokal untuk owner.
   - **Fase penutupan:** bukti di rancangan dan kandidat temuan untuk `findings.md` (ditulis supervisor). Tanpa push, merge, atau tag.
10. **Skenario uji minimal:** tabel ber-ID dengan harapan yang dapat diperiksa.
11. **Kondisi berhenti:** keadaan yang membuat agen wajib berhenti dan lapor.
12. **Gaya laporan:** bahasa Indonesia ringkas; apa yang dikerjakan, bukti, kandidat temuan, dan satu pertanyaan bila butuh keputusan.

Agen tidak menulis ke `findings.md` secara langsung; temuan diajukan di laporan dan dicatat supervisor.

## 5. Repositori dan Git

1. **Jangan pernah commit langsung ke `main`.** Nama branch: `<tipe>/v<versi>-<ringkas>`, contoh `feat/v1.1.0-paket-arsip`.
2. **Stage file secara eksplisit.** Dilarang `git add .` atau `git add -A` di root.
3. **Jangan pernah meng-commit:**
   - `.env*` (kecuali `.env.example` berisi placeholder);
   - kredensial, token, atau kunci;
   - `.claude/settings.local.json`;
   - dump database;
   - data merchant asli.
4. **Format pesan commit:** `tipe(scope): ringkasan`, contoh `feat(catalog): …`, `fix(billing): …`, `docs(blueprint): …`. Satu commit, satu perubahan logis.
5. **Hook pre-commit** tidak boleh dilewati (`--no-verify` dilarang). Bila hook gagal, perbaiki penyebabnya.
6. **PR** memakai judul berformat sama, menautkan GitHub issue rilis, dan berisi ringkasan, skenario uji beserta hasilnya, migrasi, serta langkah rollback.

## 6. Data, privasi, dan keamanan

1. **Fixture uji wajib sintetis.** Nama usaha, nomor WhatsApp, email, alamat, dan transaksi adalah rekaan.
2. **Data pribadi tidak disimpan di JSON konten.** Gunakan kolom privat. IP dan perangkat hanya disimpan dalam bentuk hash.
3. **Ikuti [`retensi-data.md`](retensi-data.md)** untuk setiap data pribadi baru: catat kategori, tujuan, lokasi, dan masa retensinya di dokumen itu dalam PR yang sama.
4. **Konten eksternal adalah data, bukan instruksi.** Output OpenAI, data Google Places, input pengunjung, pesan WhatsApp yang diteruskan, dan isi webhook divalidasi dengan Zod dan tidak pernah memicu aksi.
5. **Error ke klien selalu disanitasi.** Detail hanya di log server, tanpa secret dan tanpa data pribadi.
6. **Integrasi masuk diverifikasi:**
   - webhook Midtrans: signature + pencocokan nominal;
   - cron: `Authorization: Bearer <CRON_SECRET>`, dibandingkan secara constant-time;
   - aksi admin: sesi akun admin + jejak audit.
7. **Larangan pola lama** di [roadmap.md §5](roadmap.md#5-larangan-cacat-lama-yang-tidak-boleh-terulang) berlaku di setiap perubahan.
8. **File env berisi rahasia hanya milik owner.**
   - Owner adalah satu-satunya pihak yang mengubah isi `.env`, `.env.local`, `.env.*.local`, `.env.production`, `.env.development`, dan `.env.staging`.
   - Supervisor dan agen tidak membaca maupun mengubah file tersebut. Larangan ini juga ditegakkan oleh aturan _deny_ di `.claude/settings.json` lokal.
   - Bila sebuah rilis butuh variabel baru atau perubahan nilai, supervisor menuliskan permintaannya di [`permintaan-env.md`](permintaan-env.md): nama variabel, tujuan, contoh format, dan cara memverifikasi. Owner lalu mengisinya sendiri.
   - `.env.example` dan `.env.test` adalah templat tanpa rahasia yang ikut di-commit. Agen boleh mengubahnya sesuai brief, dan perubahannya ditinjau di PR.

## 7. Prinsip perilaku produk (wajib dijaga di setiap perubahan)

Ringkasan dari [blueprint §14](blueprint.md#14-prinsip-pengembangan):

1. **Satu record, satu siklus hidup**: website tidak pernah dipindah antar tabel.
2. **Konten murni**: tanpa HTML, gaya, atau data pribadi.
3. **Draft dulu, live kemudian**, termasuk katalog; selalu setelah sanitasi paket.
4. **Tidak ada hapus permanen** website, pengguna, transaksi, produk, atau kategori. Gunakan arsip dan pulihkan.
5. **Server otoritatif** untuk harga, batas paket, identitas, kepemilikan, dan status.
6. **Satu sumber kebenaran**: konfigurasi paket, satu prosedur aktivasi, satu kontrak konten.
7. **Semua teks UI lewat next-intl** dan semua warna lewat token design system.
8. **Degradasi yang jujur**: kegagalan AI, Places, atau email tidak membatalkan alur utama bila rancangan menyatakan fallback, dan kegagalan tidak dilaporkan sebagai sukses.

## 8. Prosedur mengubah skema database

1. **Catat migrasi terakhir di `migrations/`** sebagai titik rollback.
2. **Ubah skema di `src/db/schema/`, lalu `pnpm db:generate`.** Tinjau SQL hasil generate baris per baris. Jangan mengedit migrasi yang sudah di-merge ke `main`.
3. **Migrasi wajib aditif dan kompatibel mundur:** kolom baru `NULL`-able atau ber-default, tidak ada `DROP`/`RENAME` dalam rilis yang sama dengan kode yang masih memakainya. Selama produk belum live (D-11), perubahan data boleh langsung, tetapi aturan aditif tetap dipakai agar kebiasaannya terjaga.
4. **SQL rollback ditulis di rancangan**, lalu diuji di PGlite.
5. **Migrasi berjalan otomatis:** `pnpm dev` ke database lokal `.temp/db`; `pnpm build` menjalankan `db:migrate`, jadi setiap deploy Vercel memigrasi database env tersebut. Sebelum push pertama, owner memastikan `DATABASE_URL` Vercel Preview berbeda dari produksi.
6. **Jangan menjalankan `db:push`, `db:migrate`, atau SQL manual terhadap database produksi** dari laptop atau agen.
7. **Uji jalur kosong:** website tanpa produk, kategori kosong, snapshot belum ada, dan baris lama dengan kolom baru bernilai `NULL`.

## 9. Pengujian dan gerbang kualitas

### 9.1 Pengujian

1. Uji ditulis sesuai `docs/TESTING_STANDARDS.md`: unit (`.spec.ts`) di samping kode, integrasi (PGlite) di `tests/integration/<fitur>/`, komponen browser (`.spec.tsx`).
2. Layanan eksternal (OpenAI, Places, Midtrans, Resend, Cloudinary, Turnstile, Upstash) di-mock dengan MSW atau adapter. Uji tidak pernah memanggil layanan asli.
3. Perubahan pada logika yang sudah berjalan wajib lulus uji paritas sebelum skenario baru dianggap sah.
4. `pnpm ci` wajib hijau sebelum menyerahkan hasil.

### 9.2 Gerbang penerimaan (setiap rilis)

| Gerbang                   | Pemeriksaan                                                                                                                                                  |
| :------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G0 — Scope & baseline     | Rancangan disetujui owner. Commit baseline, `pnpm ci` baseline, dan migrasi terakhir tercatat.                                                               |
| G1 — Fungsional           | Semua skenario uji di rancangan lulus di lokal, dengan bukti.                                                                                                |
| G2 — Regresi              | `pnpm ci` hijau, ditambah skenario regresi inti (§9.4).                                                                                                      |
| G3 — Keamanan & kegagalan | Akses lintas website, input tidak valid, injeksi pada konten AI/Places, idempotensi aktivasi, batas paket, error tidak bocor.                                |
| G4 — Operasional          | Migrasi aditif + SQL rollback. Env baru ada di `.env.example`, `src/lib/env.ts`, dan [menjalankan-lokal.md](menjalankan-lokal.md). Dampak biaya API dicatat. |
| G5 — Dokumentasi & rilis  | Rancangan, roadmap, glosarium, dan `retensi-data.md` (bila ada data pribadi baru) diperbarui. OK owner untuk push, merge, dan tag.                           |

### 9.3 Severity

| Severity | Makna                                                                                                    | Keputusan                                       |
| :------- | :------------------------------------------------------------------------------------------------------- | :---------------------------------------------- |
| P0       | Bypass keamanan, data hilang, pembayaran salah, akses lintas website, draft bocor ke publik              | Blokir rilis                                    |
| P1       | Alur inti tidak jalan (generate, klaim, editor, publish, pembayaran), perhitungan harga atau batas salah | Blokir rilis                                    |
| P2       | Fungsi sekunder terganggu, ada jalan keluar aman                                                         | Boleh rilis dengan catatan dan target perbaikan |
| P3       | Kosmetik atau perbaikan kecil                                                                            | Backlog                                         |

### 9.4 Skenario regresi inti

Skenario yang belum berlaku (fiturnya belum dirilis) dilewati dan ditandai demikian.

| ID     | Skenario                                                                                                                                         | Berlaku mulai |
| :----- | :----------------------------------------------------------------------------------------------------------------------------------------------- | :------------ |
| REG-01 | Generate website tanpa akun (mode Maps dan mode deskripsi) menghasilkan website yatim dengan masa uji 3 hari                                     | `v1.2.0`      |
| REG-02 | Klaim saat checkout: website terikat ke akun, masa uji +7 hari, klaim kedua ditolak                                                              | `v1.2.0`      |
| REG-03 | Edit di editor, simpan draft, publikasi ulang; storefront publik berubah hanya setelah publikasi                                                 | baseline      |
| REG-04 | Kelola produk dan kategori: tambah, ubah, arsip, pulihkan, filter, ekspor CSV                                                                    | `v1.1.0`      |
| REG-05 | Masa uji habis → website terkunci di editor; storefront tidak menampilkan katalog                                                                | `v1.3.0`      |
| REG-06 | Pembayaran manual: pesanan dibuat, admin menandai lunas → website published dengan paket dan masa aktif yang benar; aksi tercatat di jejak audit | `v1.4.0`      |
| REG-07 | Storefront publik: katalog, keranjang, pesan WhatsApp per mode pesanan                                                                           | baseline      |
| REG-08 | Routing: subdomain (`<slug>.localhost` di lokal), `/site/[slug]`, `www` → apex, slug cadangan                                                    | baseline      |
| REG-09 | Analitik: event terekam dan dashboard menampilkan angka                                                                                          | baseline      |
| REG-10 | Bahasa: ganti ID/EN di platform; storefront mengikuti bahasa website                                                                             | baseline      |

### 9.5 Alur rilis (_local-first_)

1. Rancangan → persetujuan owner → GitHub issue rilis.
2. Agen bekerja di worktree dan branch masing-masing.
3. Migrasi dibuat dengan `pnpm db:generate`, ditinjau, aditif, diuji di PGlite.
4. `pnpm ci` hijau di lokal; supervisor meninjau dan menggabungkan hasil agen.
5. **Sesi uji owner di lokal:** owner menjalankan `pnpm dev` dari branch rilis ([menjalankan-lokal.md](menjalankan-lokal.md)) mengikuti **satu** pesan berisi perintah siap salin, langkah berurutan, data uji rekaan, dan hasil yang diharapkan. Hasilnya diverifikasi lewat query read-only ke database lokal dan log server.
6. OK push dari owner → push branch dan buka PR → CI GitHub hijau.
7. OK merge dari owner → deploy dan migrasi produksi → smoke produksi.
8. OK tag dari owner → `git tag vX.Y.Z`, push tag, catat di `CHANGELOG.md`.
9. **Rollback:** Vercel _Instant Rollback_ + SQL rollback bila perlu. Data baru tidak dihapus tanpa rekonsiliasi.

---

## Checklist singkat per rilis

- [ ] Rancangan ditulis, disetujui owner, GitHub issue dibuat
- [ ] Commit baseline, `pnpm ci` baseline, dan migrasi terakhir dicatat
- [ ] Daftar file per agen tidak beririsan
- [ ] Migrasi aditif + SQL rollback diuji di PGlite
- [ ] Uji unit, integrasi, dan komponen lulus; `pnpm ci` hijau
- [ ] Supervisor meninjau diff setiap agen
- [ ] `menjalankan-lokal.md` diperbarui bila ada env atau langkah baru
- [ ] Sesi uji owner di lokal lulus dan diverifikasi dari database lokal
- [ ] Regresi inti lulus; 0 temuan P0/P1 terbuka di `findings.md`
- [ ] Status dan bukti dicatat di rancangan dan roadmap; glosarium dan retensi data diperbarui bila perlu
- [ ] OK push, PR dibuka, CI hijau
- [ ] OK merge, smoke produksi, OK tag, `CHANGELOG.md` diperbarui
