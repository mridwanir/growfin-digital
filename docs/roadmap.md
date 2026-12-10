# 🗺️ MeracikWeb — Roadmap, Tata Kelola Versi & Log Keputusan

> Temuan pengembangan dicatat terpisah di [`findings.md`](findings.md), tidak di dokumen ini.

| Atribut               | Keterangan                                                                                          |
| :-------------------- | :-------------------------------------------------------------------------------------------------- |
| Status                | **DISETUJUI** owner, 10 Desember 2026                                                               |
| Disusun               | 10 Desember 2026, oleh supervisor proyek                                                            |
| Acuan perilaku produk | [`docs/blueprint.md`](blueprint.md) v3.0. Roadmap ini hanya mengatur **urutan** pemenuhan blueprint |
| Baseline kode         | `main` di commit `4145fb1` (10 Desember 2026)                                                       |
| Pelaksana             | Supervisor (Claude) + 2 agen AI yang bekerja paralel                                                |
| Pemilik keputusan     | Owner (tim Meracik Web ID)                                                                          |

---

## 1. Tata kelola versi

1. **Penomoran:** `vMAJOR.MINOR.PATCH` tanpa codename. `MINOR` = satu rilis dengan satu sasaran dominan. `PATCH` = perbaikan atau pekerjaan kecil yang menyertai rilis `MINOR`.
2. **Versi `package.json`** disamakan dengan versi produk saat tag dibuat.
3. **Status rilis:**

   | Status        | Arti                                         |
   | :------------ | :------------------------------------------- |
   | `PLANNED`     | Ada di roadmap, belum dirancang              |
   | `DESIGN`      | Rancangan sedang ditulis                     |
   | `APPROVED`    | Rancangan disetujui owner; boleh dikerjakan  |
   | `IN_PROGRESS` | Sedang dikerjakan agen                       |
   | `DONE`        | Lulus gerbang kualitas, di-merge, dan di-tag |

4. **Disiplin scope:** pekerjaan di luar sasaran rilis dicatat sebagai temuan (`F-xx`) di [`findings.md`](findings.md) dan dijadwalkan, tidak diselipkan.
5. **Dokumen per rilis:** brief agen di `docs/rilis/agent-prompt-vX.Y.Z.md` (format: [aturan-pengembangan.md §4.1](aturan-pengembangan.md#41-format-brief-agen)) dan rancangan di `docs/rilis/vX.Y.Z-design.md` (diagnosis, scope, anti-scope, perubahan data + SQL rollback, skenario uji ber-ID, pembagian kerja agen, status implementasi). Rancangan dibuat saat rilis berstatus `DESIGN`, bukan sebelumnya.
6. **Baseline tag:** tag `v1.0.0` dibuat pada `4145fb1` dengan OK owner, sebelum `v1.1.0` dimulai.

---

## 2. Kondisi baseline terhadap blueprint

Ringkasan diagnosis 10 Desember 2026 (✅ sesuai · 🟡 sebagian · ❌ belum ada).

| Area (bagian blueprint)                                           | Kondisi `main`                                                              | Status | Ditangani di                         |
| :---------------------------------------------------------------- | :-------------------------------------------------------------------------- | :----: | :----------------------------------- |
| Routing domain (§4)                                               | Slug, subdomain, domain kustom, path cadangan, masa aktif domain            |   ✅   | —                                    |
| Keamanan billing (§8.4)                                           | Harga dari server, identitas dari sesi, idempoten, verifikasi Midtrans      |   ✅   | dipertahankan                        |
| SEO, watermark, analitik (§11.4)                                  | Lengkap; analitik lebih kaya dari blueprint                                 |   ✅   | —                                    |
| Pengujian & CI (§14)                                              | `lint`, `typecheck`, `knip`, `vitest` di CI                                 |   ✅   | —                                    |
| Paket (§2.1)                                                      | Pengenal `starter/growth/scale`; paket ketiga Rp 2.460.000 seumur hidup     |   ❌   | `v1.1.0`                             |
| Gating fitur (§2.2)                                               | Varian dan harga coret aktif di semua paket; pameran uji coba tidak lengkap |   ❌   | `v1.1.0`                             |
| Tanpa hapus permanen (§5.5)                                       | Produk, varian, kategori dihapus permanen                                   |   ❌   | `v1.1.0`                             |
| Media (§10.3)                                                     | Storage S3, maks. 5 MB, tanpa optimasi                                      |   ❌   | `v1.1.1`                             |
| Generate tanpa akun (§1, §6)                                      | Wajib daftar dulu; tanpa Turnstile, deduplikasi, batas per perangkat/IP     |   ❌   | `v1.2.0`                             |
| Klaim (§7.2)                                                      | Tidak ada                                                                   |   ❌   | `v1.2.0`                             |
| Multi-bisnis (§5.2, §10.2)                                        | Dibatasi satu website per akun                                              |   ❌   | `v1.2.1`                             |
| Masa uji, lock, pengingat (§7)                                    | Tidak ada; cron di `vercel.json` menunjuk route yang tidak ada              |   ❌   | `v1.1.0` (hapus cron basi), `v1.3.0` |
| Konsol admin & jejak audit (§12)                                  | Tidak ada                                                                   |   ❌   | `v1.4.0`                             |
| Pembayaran manual (§8.2)                                          | Tidak ada (hanya Midtrans)                                                  |   ❌   | `v1.4.0`                             |
| Aktivasi menyalin draft ke live (§7.2, §8.4)                      | Aktivasi hanya mengubah status dan paket                                    |   🟡   | `v1.4.0`                             |
| Isolasi draft katalog (§5.5)                                      | Edit produk langsung tampil live                                            |   🟡   | `v1.5.0`                             |
| Privasi & retensi (§15)                                           | Draf kebijakan ada; mekanisme anonimisasi belum ada                         |   🟡   | `v1.5.0`                             |
| Domain kustom, QR, pemulihan WA (§7.2, §10.2, §10.4)              | Tab domain tanpa alur pengajuan; QR dan pemulihan belum ada                 |   ❌   | `v1.6.0`                             |
| Tampilan, warna AI, gambar kurasi, mode pesanan (§6.4, §6.5, §11) | 1 tema, warna hard-coded, tanpa pre-order / layanan ke rumah                |   ❌   | `v1.7.0`                             |
| Editor berbasis formulir (§10.1)                                  | Editor kanvas 3 region (lebih mirip website builder)                        |   🟡   | `v1.7.0`                             |
| Impor Maps penuh (§6.2)                                           | Tanpa pencocokan nama dan ulasan                                            |   🟡   | `v1.8.0`                             |
| Fitur paket lanjutan (§2.2)                                       | Promo, booking, payment gateway storefront belum ada                        |   ❌   | `v2.x`                               |
| Payment gateway Midtrans (§8.3)                                   | Kode ada, akun belum siap                                                   |   🟡   | `v2.0.0`                             |

---

## 3. Peta rilis

### 3.1 Ringkasan

| Rilis    | Sasaran                                                    |    Status     | Bergantung pada             | Pelaksana  |
| :------- | :--------------------------------------------------------- | :-----------: | :-------------------------- | :--------- |
| `v1.1.0` | Paket, gating & arsip katalog                              | `IN_PROGRESS` | —                           | Agen A     |
| `v1.1.1` | Media ke Cloudinary                                        | `IN_PROGRESS` | — (paralel dengan `v1.1.0`) | Agen B     |
| `v1.2.0` | Generate tanpa akun & klaim                                |   `PLANNED`   | `v1.1.0`                    | Agen A + B |
| `v1.2.1` | Multi-bisnis per akun                                      |   `PLANNED`   | `v1.2.0`                    | Agen B     |
| `v1.3.0` | Masa uji, lock & pengingat — **tonggak journey lokal**     |   `PLANNED`   | `v1.2.0`                    | Agen A     |
| `v1.4.0` | Konsol admin & pembayaran manual                           |   `PLANNED`   | `v1.3.0`                    | Agen A + B |
| `v1.5.0` | Isolasi draft katalog & privasi — **tonggak siap go-live** |   `PLANNED`   | `v1.4.0`                    | Agen A + B |
| `v1.6.0` | Domain kustom, QR & pemulihan WhatsApp                     |   `PLANNED`   | `v1.5.0`                    | —          |
| `v1.7.0` | Tampilan, warna AI & mode pesanan                          |   `PLANNED`   | `v1.5.0`                    | —          |
| `v1.8.0` | Impor Google Maps penuh                                    |   `PLANNED`   | `v1.2.0`                    | —          |
| `v2.0.0` | Payment gateway Midtrans & fitur paket lanjutan            |   `PLANNED`   | akun Midtrans siap          | —          |

Pembagian agen bersifat usulan dan ditetapkan di rancangan tiap rilis. Dua agen hanya bekerja paralel bila file yang disentuh tidak beririsan.

### 3.2 Rincian

#### `v1.1.0` — Paket, gating & arsip katalog

- Pengenal paket menjadi `trial | instan | pro_basic | pro_advanced | enterprise`, dengan nama tampilan sesuai blueprint §2.1. Data lokal dimigrasikan langsung (belum ada pelanggan).
- Pro Advanced menjadi Rp 2.490.000 per tahun: masa aktif website dan domain +365 hari, perpanjangan dari tanggal kedaluwarsa, jenis transaksi `renewal`.
- Gating fitur sesuai tabel blueprint §2.2, termasuk pameran fitur premium saat uji coba dan sanitasi saat menulis ke live.
- Hapus produk dan kategori menjadi **arsip + pulihkan**. Tidak ada `DELETE` SQL dari aksi pengguna. Item arsip tidak dihitung ke batas paket.
- Perbaikan bawaan: hapus jadwal cron basi `/api/cron/fomo-reminder` dari `vercel.json`.

#### `v1.1.1` — Media ke Cloudinary

- Adapter media Cloudinary menggantikan S3: unggahan lewat server atau bertanda tangan, batas 1 MB, sajian WebP/AVIF otomatis, penyimpanan alamat + pengenal aset.
- Penghapusan aset lama saat diganti, hanya bila tidak dirujuk versi live.
- Env S3 dan dependensi `@aws-sdk/client-s3` dicabut setelah adapter baru terbukti (`4a033e9`, integrasi `v1.1.0` Fase 4).

#### `v1.2.0` — Generate tanpa akun & klaim

- Form di landing page (blueprint §6): dua mode input, email pembuat dengan persetujuan, Turnstile.
- Urutan proteksi biaya blueprint §6.6: validasi, deduplikasi, batas **3 per perangkat / 24 jam** dan **20 per IP / 24 jam** (hash), lonjakan singkat, baru Maps dan AI.
- Website yatim: tanpa pemilik, paket Uji Coba, masa uji 3 hari, editor via tautan (tidak diindeks).
- Klaim atomik saat checkout (daftar/masuk), masa uji +7 hari dari klaim. Hak klaim dibuktikan dengan tanda klaim bertanda tangan, tidak pernah dari ID pengguna atau slug kiriman klien.
- Email "Website Anda sudah siap". Transport email `console` untuk lokal (ditolak di produksi).
- Jalur daftar-dulu (`/onboarding`) dihapus; pengguna yang sudah masuk memakai form yang sama.
- Sampai `v1.2.1`, akun yang sudah memiliki website menerima pesan jelas saat mencoba klaim website kedua.

#### `v1.2.1` — Multi-bisnis per akun

- Satu akun memiliki banyak website; pindah website aktif dari dashboard; tombol "Buat website baru".
- Klaim oleh akun yang sudah memiliki website diizinkan.

#### `v1.3.0` — Masa uji, lock & pengingat (tonggak journey lokal)

- Kolom data privat: batas uji coba, penanda pengingat, alasan dan waktu kunci.
- Kunci dievaluasi saat halaman dibuka dengan urutan prioritas blueprint §7.2 (kunci admin → uji coba habis → masa aktif habis), ditambah cron harian bertanda rahasia untuk menyimpan kesimpulan yang sama.
- Layar terkunci di editor dan penanda di dashboard; website terkunci tidak bisa disunting atau dipublikasi.
- Email pengingat FOMO (satu kali, penanda hanya diset bila terkirim).
- Setelah rilis ini, seluruh journey blueprint dari generate hingga lock bisa dicoba di `pnpm dev`.

#### `v1.4.0` — Konsol admin & pembayaran manual

- Peran admin untuk akun tim Meracik Web ID; konsol admin (blueprint §12) dengan jejak audit.
- Pembayaran manual (blueprint §8.2): pesanan `pending` dengan nominal dari server, instruksi transfer + email, tombol WhatsApp terformat, admin menandai lunas atau menolak, pesanan kedaluwarsa setelah 3 × 24 jam.
- Satu prosedur aktivasi (blueprint §8.4): tandai lunas → sanitasi draft → salin ke live → status, paket, masa aktif → invoice → segarkan cache. Jalur Midtrans memanggil prosedur yang sama.
- Mode pembayaran dipilih lewat konfigurasi; Midtrans nonaktif sampai `v2.0.0`.

#### `v1.5.0` — Isolasi draft katalog & privasi (tonggak siap go-live)

- Snapshot katalog terpublikasi: storefront publik hanya membaca snapshot; publikasi dan aktivasi membekukan snapshot baru.
- Mekanisme privasi dari [`retensi-data.md`](retensi-data.md): anonimisasi atas permintaan subjek data, pembersihan data anti-abuse dan analitik sesuai masa retensi.
- Halaman kebijakan privasi di situs diganti dengan versi yang sudah ditinjau ahli hukum.
- **Syarat go-live:** semua gerbang kualitas lulus, kebijakan privasi disetujui, rekening tujuan transfer dan nomor WhatsApp admin resmi ditetapkan, env produksi dikonfirmasi owner.

#### `v1.6.0` — Domain kustom, QR & pemulihan WhatsApp

- Alur pengajuan domain kustom berstatus (blueprint §10.4) + email ke admin.
- Kartu identitas digital dengan QR (blueprint §10.2).
- Pemulihan website lewat nomor WhatsApp terdaftar (blueprint §7.2), dilindungi anti-bot dan batas permintaan.

#### `v1.7.0` — Tampilan, warna AI & mode pesanan

- Empat tipe template (F&B, Retail, Grooming, Service) dengan beberapa tampilan per tipe; tampilan awal deterministik dari kategori.
- Warna tema dari AI dengan kontras terjaga; gambar awal dari aset kurasi.
- Mode pesanan pre-order (tanggal ambil dan kartu ucapan) dan layanan ke rumah.
- Penyelarasan editor dengan prinsip "berbasis formulir, bukan website builder" (blueprint §10.1).

#### `v1.8.0` — Impor Google Maps penuh

- Pencocokan nama dengan konfirmasi pengguna bila berbeda jauh; ulasan positif terbaik; kategori dari tipe bisnis Maps.

#### `v2.0.0` — Payment gateway & fitur paket lanjutan

- Midtrans produksi sesuai blueprint §8.3 berdampingan dengan mode manual.
- Fitur promo, booking jadwal/reservasi, dan payment gateway di storefront sesuai tabel blueprint §2.2. Bisa dipecah menjadi beberapa rilis `v2.x`.

---

## 4. Log keputusan

Semua keputusan terbuka sebelumnya sudah ditutup dengan mengacu ke blueprint v3.0. Keputusan baru ditambahkan di sini dengan ID berikutnya; keputusan yang dibatalkan dicoret dan diberi rujukan penggantinya.

**Sumber:** `Owner` = diputuskan langsung oleh owner. `Blueprint` = ditutup supervisor atas delegasi owner, mengikuti bagian blueprint yang disebut.

| ID   | Tanggal     | Keputusan                                                                                                                                                                                                                                                                                                                                       | Sumber                  |
| :--- | :---------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------- |
| D-01 | 10 Des 2026 | `docs/blueprint.md` v3.0 adalah satu-satunya acuan perilaku produk. Dokumen lain menyesuaikan.                                                                                                                                                                                                                                                  | Owner                   |
| D-02 | 10 Des 2026 | User journey mengikuti blueprint: generate tanpa akun → yatim (3 hari) → klaim saat checkout (+7 hari) → terkunci bila tidak dibayar → published. Jalur daftar-dulu dihapus.                                                                                                                                                                    | Owner, Blueprint §1, §7 |
| D-03 | 10 Des 2026 | Nama paket mengikuti blueprint; pengenal di kode `trial`, `instan`, `pro_basic`, `pro_advanced`, `enterprise`.                                                                                                                                                                                                                                  | Owner, Blueprint §2.1   |
| D-04 | 10 Des 2026 | Pro Advanced habis masa aktif → website terkunci, tanpa turun ke paket lain.                                                                                                                                                                                                                                                                    | Owner                   |
| D-05 | 10 Des 2026 | Upgrade dikenakan harga penuh paket tujuan, tanpa prorata.                                                                                                                                                                                                                                                                                      | Blueprint §2.1          |
| D-06 | 10 Des 2026 | Media memakai Cloudinary (kembali dari S3), batas 1 MB, unggahan lewat server atau bertanda tangan.                                                                                                                                                                                                                                             | Owner                   |
| D-07 | 10 Des 2026 | Database PostgreSQL + Drizzle ORM dan auth Better Auth dipertahankan. Supabase dan RLS tidak dipakai; kontrol akses di lapisan server.                                                                                                                                                                                                          | Owner                   |
| D-08 | 10 Des 2026 | Rate limit pembuatan website mengikuti blueprint (3 per perangkat, 20 per IP, per 24 jam). Workshop hingga 20 peserta per jaringan dianggap cukup.                                                                                                                                                                                              | Owner                   |
| D-09 | 10 Des 2026 | Pembayaran sementara: transfer bank + konfirmasi WhatsApp, diverifikasi admin di konsol admin. Midtrans menyusul saat akunnya siap.                                                                                                                                                                                                             | Owner                   |
| D-10 | 10 Des 2026 | Admin adalah tim Meracik Web ID.                                                                                                                                                                                                                                                                                                                | Owner                   |
| D-11 | 10 Des 2026 | Belum ada pelanggan berbayar dan produk belum live: perubahan data boleh dilakukan langsung tanpa masa transisi atau grandfathering.                                                                                                                                                                                                            | Owner                   |
| D-12 | 10 Des 2026 | Multi-bisnis per akun diterapkan; klaim oleh akun yang sudah punya website diizinkan (mulai `v1.2.1`).                                                                                                                                                                                                                                          | Blueprint §5.2, §7.2    |
| D-13 | 10 Des 2026 | Draft website yatim dapat dibuka siapa pun yang memegang tautannya (tidak diindeks). Setelah diklaim hanya pemilik; pengunjung lain diarahkan ke storefront publik.                                                                                                                                                                             | Blueprint §7.2          |
| D-14 | 10 Des 2026 | Email pembuat wajib diisi di form tanpa akun, disertai persetujuan pemrosesan data.                                                                                                                                                                                                                                                             | Blueprint §13, §15      |
| D-15 | 10 Des 2026 | Mode pesanan WhatsApp mengikuti blueprint §11.3, termasuk pre-order dan layanan ke rumah.                                                                                                                                                                                                                                                       | Blueprint §11.3         |
| D-16 | 10 Des 2026 | Input Maps memakai tautan Google Maps (bukan pencarian nama bebas), dengan pencocokan nama dan ulasan positif terbaik.                                                                                                                                                                                                                          | Blueprint §6.2          |
| D-17 | 10 Des 2026 | Konten draft, live, dan katalog boleh disimpan di baris atau tabel turunan yang terikat ke record website, selama isolasi draft vs live terjaga. Isolasi katalog memakai snapshot katalog terpublikasi.                                                                                                                                         | Blueprint §5.4, §5.5    |
| D-18 | 10 Des 2026 | Hapus oleh pengguna berarti arsip yang dapat dipulihkan. Permintaan hapus data pribadi menurut UU PDP dipenuhi dengan anonimisasi.                                                                                                                                                                                                              | Blueprint §5.5, §15     |
| D-19 | 10 Des 2026 | OpenAI tetap sebagai penyedia LLM.                                                                                                                                                                                                                                                                                                              | Blueprint §3.2          |
| D-20 | 10 Des 2026 | Semua branch lama (lokal dan GitHub) dihapus; `v1.1.0` dibangun ulang dari `main`.                                                                                                                                                                                                                                                              | Owner                   |
| D-21 | 10 Des 2026 | Dokumen lama (ADR, spesifikasi area, dokumen keluarga `v1.1`, roadmap lama, glosarium lama) dihapus. Keputusan arsitektur baru dicatat di log ini.                                                                                                                                                                                              | Owner                   |
| D-22 | 10 Des 2026 | Dokumen pengembangan berbahasa Indonesia, versi angka tanpa codename. `CODING_STANDARDS.md` dan `docs/TESTING_STANDARDS.md` tetap berbahasa Inggris.                                                                                                                                                                                            | Supervisor              |
| D-23 | 10 Des 2026 | Verifikasi _local-first_: owner menguji di `pnpm dev` lokal. Push, PR, merge, tag, perubahan env Vercel, dan sentuhan ke database produksi hanya dengan OK owner.                                                                                                                                                                               | Supervisor              |
| D-24 | 10 Des 2026 | Semua temuan pengembangan dicatat di `docs/findings.md` (indeks bergaya tabel dengan status, severity, versi asal/penutup, dan bukti), tidak di roadmap. Rencana kerja awal (roadmap ini dan aturan pengembangan) disetujui.                                                                                                                    | Owner                   |
| D-25 | 10 Des 2026 | Instruksi agen ditulis sebagai brief `docs/rilis/agent-prompt-vX.Y.Z.md` dengan format [aturan-pengembangan.md §4.1](aturan-pengembangan.md#41-format-brief-agen): wewenang yang sudah disetujui, daftar file per agen, aturan keras, Fase 0 read-only dengan STOP wajib, skenario uji, kondisi berhenti.                                       | Owner                   |
| D-26 | 10 Des 2026 | Owner satu-satunya yang mengubah isi file env berisi rahasia (`.env`, `.env.local`, dan sejenisnya). Supervisor dan agen tidak membaca atau mengubahnya; kebutuhan env diajukan lewat `docs/permintaan-env.md`.                                                                                                                                 | Owner                   |
| D-27 | 10 Des 2026 | Agen pekerja memakai model Sonnet, effort medium, auto-compact di 400K token, lewat definisi agen `meracik-worker` (`.claude/agents/meracik-worker.md`, lokal; per pemanggilan juga diberi `model: sonnet`, `effort: medium`). Supervisor memakai Opus.                                                                                         | Owner                   |
| D-28 | 10 Des 2026 | Item arsip tidak dihitung ke batas paket. Memulihkan item ditolak bila jumlah item aktif sudah sama dengan batas paket.                                                                                                                                                                                                                         | Owner                   |
| D-29 | 10 Des 2026 | `pnpm install` tidak lagi menyinkronkan skill agen dari GitHub (`prepare` hanya `simple-git-hooks`). Sinkronisasi lewat `pnpm skills:sync` yang dijalankan sengaja, dan perubahan `skills-lock.json` ditinjau seperti kode pihak ketiga. Alasan: CI rusak saat repo skill pihak ketiga berubah, dan instruksi agen masuk tanpa ditinjau (F-41). | Owner                   |

---

## 5. Larangan: cacat lama yang tidak boleh terulang

Kode Growfin lama (sebelum penulisan ulang) boleh dibaca sebagai rujukan perilaku, tetapi pola berikut dilarang:

| Pola terlarang                                                                              | Masalah                                                    | Cara yang benar                                                                              |
| :------------------------------------------------------------------------------------------ | :--------------------------------------------------------- | :------------------------------------------------------------------------------------------- |
| Klaim yang menerima `slug` dan ID pengguna dari body request                                | Siapa pun bisa mengklaim website orang lain                | Identitas dari sesi + tanda klaim bertanda tangan + update bersyarat atomik                  |
| Rate limit dengan memindai semua baris 24 jam dan membandingkan IP/ID perangkat mentah      | Lambat, menyimpan data pribadi mentah, IP mudah dipalsukan | Penghitung di Upstash dengan kunci ber-hash; IP dari header platform tepercaya               |
| Penanda sistem (misalnya pengingat terkirim) disimpan di JSON konten                        | Mencampur data privat ke konten publik                     | Kolom privat khusus                                                                          |
| Nominal pembayaran dari klien; nominal lunas tidak dicek; paket seumur hidup diberi 1 tahun | Manipulasi harga, masa aktif salah                         | Harga dari konfigurasi paket di server; verifikasi nominal; aturan masa aktif blueprint §2.1 |
| Unggahan media tanpa tanda tangan langsung dari browser                                     | Siapa pun bisa mengunggah ke akun media                    | Unggahan lewat server atau bertanda tangan                                                   |
| Warna hex mentah dan teks Indonesia hard-coded di komponen                                  | Melanggar design system dan i18n                           | Token design system + next-intl                                                              |
| Email pembuat, ID perangkat, atau IP di dalam metadata konten                               | Data pribadi di data publik                                | Kolom privat; IP dan perangkat hanya dalam bentuk hash                                       |
| Akses database dengan kunci yang melewati semua kontrol akses dari route publik             | Satu celah membuka semua data                              | Akses lewat helper tenant ber-sesi di server                                                 |
