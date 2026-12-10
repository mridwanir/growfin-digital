# 💻 MeracikWeb — Menjalankan & Menguji User Journey di Lokal

> Panduan bagi owner dan agen untuk menjalankan MeracikWeb di komputer sendiri, lalu mencoba user journey blueprint (generate → klaim → kunci → pembayaran → publikasi) tanpa menyentuh produksi.
> Prinsip: alur rilis _local-first_ di [aturan-pengembangan.md §9.5](aturan-pengembangan.md#95-alur-rilis-local-first).

| Atribut         | Keterangan                                                                                                                                       |
| :-------------- | :----------------------------------------------------------------------------------------------------------------------------------------------- |
| Disusun ulang   | 10 Desember 2026                                                                                                                                 |
| Berlaku untuk   | Baseline `main` dan seterusnya. Bagian bertanda "mulai `vX.Y.Z`" baru berlaku setelah rilis tersebut ([roadmap.md §3](roadmap.md#3-peta-rilis)). |
| Diperbarui oleh | Setiap rilis yang menambah env, layanan eksternal, atau langkah uji lokal (gerbang G4)                                                           |

---

## 1. Prasyarat

| Alat        | Catatan                                                                                                                                                                                                                                                                          |
| :---------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node.js     | Versi yang didukung Next.js 16 (lihat `engines` di `node_modules/next/package.json` setelah install).                                                                                                                                                                            |
| pnpm `12.x` | Sesuai `packageManager` di `package.json`. Aktifkan lewat `corepack enable`. Tanpa hak admin: `corepack enable --install-directory "$env:APPDATA\npm"`, lalu buka terminal baru. `corepack pnpm` saja tidak cukup, karena `pnpm dev` memanggil `pnpm` dari dalam skrip database. |
| Git         | Untuk berpindah ke branch rilis yang akan diuji.                                                                                                                                                                                                                                 |
| Browser     | Chrome/Edge/Firefox terbaru. `*.localhost` otomatis mengarah ke `127.0.0.1`.                                                                                                                                                                                                     |

Sebelum `pnpm dev` pertama, buat folder `.temp` (`New-Item -ItemType Directory -Force .temp`), karena PGlite tidak membuat folder induk `.temp/db` sendiri (F-40). Tidak perlu Docker atau PostgreSQL. `pnpm dev` menjalankan **PGlite** (PostgreSQL dalam proses) dengan data tersimpan di `.temp/db`, yang diabaikan git.

## 2. Menyiapkan `.env.local`

```powershell
Copy-Item .env.example .env.local
```

`src/lib/env.ts` memvalidasi **semua** variabel saat start, jadi layanan yang tidak dipakai tetap harus diisi nilai dummy yang formatnya valid. **Jangan pernah** memasukkan kunci produksi atau `DATABASE_URL` produksi ke `.env.local`.

| Variabel                                                                                                              | Untuk journey lokal              | Isi yang disarankan                                                                                                                                                             |
| :-------------------------------------------------------------------------------------------------------------------- | :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED`                                                                               | Wajib                            | Biarkan default `postgresql://postgres:postgres@127.0.0.1:5432/postgres` (PGlite).                                                                                              |
| `BETTER_AUTH_SECRET`                                                                                                  | Wajib                            | String acak ≥ 32 karakter (perintah di bawah tabel).                                                                                                                            |
| `BETTER_AUTH_URL`                                                                                                     | Wajib                            | `http://localhost:3000`                                                                                                                                                         |
| `CRON_SECRET`                                                                                                         | Wajib (dipakai mulai `v1.3.0`)   | String acak ≥ 32 karakter.                                                                                                                                                      |
| `ANALYTICS_HASH_SECRET`                                                                                               | Wajib                            | String acak.                                                                                                                                                                    |
| `NEXT_PUBLIC_BASE_DOMAIN`                                                                                             | Wajib                            | `meracikweb.id`. Di lokal, buka `<slug>.localhost:3000` secara manual.                                                                                                          |
| `OPENAI_API_KEY`, `OPENAI_MODEL`                                                                                      | Opsional                         | **Dummy** (`sk-dummy`): seed AI gagal dan katalog awal kosong (fallback bawaan). **Kunci asli**: katalog awal terisi, dengan biaya API.                                         |
| `GOOGLE_MAPS_API_KEY`                                                                                                 | Opsional                         | **Dummy**: gunakan mode "Belum ada di Maps". **Kunci asli**: impor dari tautan Google Maps, dengan biaya Places API.                                                            |
| `MIDTRANS_*`, `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY`                                                                       | Sampai `v1.4.0`: untuk publikasi | Kunci **sandbox** Midtrans, `MIDTRANS_IS_PRODUCTION=false`. Mulai `v1.4.0` publikasi lokal memakai pembayaran manual lewat konsol admin, dan Midtrans nonaktif sampai `v2.0.0`. |
| `RESEND_API_KEY`                                                                                                      | Opsional                         | Dummy `re_dummy`. Mulai `v1.2.0` pakai `EMAIL_TRANSPORT=console` agar tautan email tercetak di terminal.                                                                        |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `CLOUDINARY_UPLOAD_PREFIX` _(mulai `v1.1.1`)_ | Opsional                         | Tanpa kunci asli, unggah gambar gagal dengan pesan jelas; fitur lain berjalan. Untuk uji lokal dengan akun asli, pakai `CLOUDINARY_UPLOAD_PREFIX=meracikweb-dev`.               |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                                                                            | Opsional                         | Kosongkan. Login Google tidak tersedia di lokal; gunakan email/password.                                                                                                        |
| `EMAIL_TRANSPORT` _(mulai `v1.2.0`)_                                                                                  | Disarankan                       | `console`: email tidak dikirim, tautan dicetak di log server. Ditolak di produksi.                                                                                              |
| `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` _(mulai `v1.2.0`)_                                           | Wajib untuk generate tanpa akun  | Kunci uji resmi Cloudflare yang selalu lulus: site key `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`.                                                |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                                                                  | Opsional                         | **Kosongkan.** Rate limit dan cache memakai fallback memori dalam proses (`src/lib/rate-limit.ts`).                                                                             |
| `TRUSTED_PROXIES`, `TRUSTED_PROXY_HEADER`                                                                             | Opsional                         | Kosongkan di lokal.                                                                                                                                                             |

Membuat string acak di PowerShell:

```powershell
-join ((48..57) + (65..90) + (97..122) | Get-Random -Count 48 | ForEach-Object {[char]$_})
```

## 3. Menjalankan

```powershell
pnpm install
```

```powershell
pnpm dev
```

`pnpm dev` menjalankan dua proses:

- `pglite-server` dengan database berkas `.temp/db`, yang juga menerapkan semua migrasi `migrations/` secara otomatis;
- `next dev` di `http://localhost:3000`.

Menguji branch rilis dari agen (nama branch selalu disebut di pesan uji owner):

```powershell
git fetch; git switch <nama-branch-rilis>
```

Lalu jalankan `pnpm install` dan `pnpm dev`. Migrasi rilis tersebut diterapkan ke `.temp/db` milik Anda.

## 4. Alamat lokal

| Alamat                                                                  | Isi                                                                                   |
| :---------------------------------------------------------------------- | :------------------------------------------------------------------------------------ |
| `http://localhost:3000`                                                 | Landing marketing (form generate tanpa akun mulai `v1.2.0`)                           |
| `http://localhost:3000/register`, `/login`                              | Daftar dan masuk                                                                      |
| `http://localhost:3000/onboarding`                                      | Onboarding daftar-dulu (dihapus di `v1.2.0`)                                          |
| `http://localhost:3000/dashboard`                                       | Dashboard pemilik (`/dashboard/products`, `/dashboard/editor`, `/dashboard/settings`) |
| `http://<slug>.localhost:3000` atau `http://localhost:3000/site/<slug>` | Storefront publik (hanya bila `published`)                                            |
| `http://localhost:3000/preview/<slug>`                                  | Pratinjau draft (hanya pemilik)                                                       |
| Editor website yatim _(mulai `v1.2.0`)_                                 | Alamat ditetapkan di rancangan `v1.2.0`                                               |
| Konsol admin _(mulai `v1.4.0`)_                                         | Alamat dan cara membuat akun admin lokal ditetapkan di rancangan `v1.4.0`             |

## 5. Melihat dan menggeser data

- **Drizzle Studio:** jalankan `pnpm db:studio` di terminal kedua saat `pnpm dev` berjalan, untuk melihat tabel `organization`, `products`, `categories`, `storefront_configs`, dan `subscription_payments`.
- **Menguji kedaluwarsa tanpa menunggu** _(mulai `v1.3.0`)_: di Drizzle Studio, geser kolom batas uji coba atau `site_active_until` website uji ke waktu yang sudah lewat, lalu muat ulang halaman. Ini satu-satunya cara "memajukan jam"; aplikasi sengaja tidak punya endpoint untuk itu.
- **Memicu cron siklus hidup** _(mulai `v1.3.0`)_: perintah `curl.exe` dengan header `Authorization: Bearer <CRON_SECRET>` ke route cron yang ditetapkan di rancangan `v1.3.0`.
- **Mengulang dari nol:** hentikan `pnpm dev`, hapus folder `.temp/db`, lalu jalankan `pnpm dev` lagi. Semua data lokal hilang dan migrasi diterapkan ulang. Lakukan ini bila database lokal Anda pernah menjalankan branch lama yang sudah dihapus.
- **Untuk agen:** verifikasi uji owner dilakukan dengan query **read-only** ke `postgresql://postgres:postgres@127.0.0.1:5432/postgres` selama `pnpm dev` owner berjalan. Agen tidak menulis ke database owner.

## 6. Kemampuan journey lokal per versi

| Versi     | Yang bisa dicoba di lokal                                                                                                                                                                                           |
| :-------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Baseline  | Daftar → onboarding → dashboard → edit katalog dan editor → checkout Midtrans sandbox (verifikasi lewat `/api/checkout/verify`; webhook tidak bisa menjangkau `localhost`) → storefront di `<slug>.localhost:3000`. |
| `v1.1.0`  | Ditambah: nama dan harga paket blueprint, gating fitur per paket, arsip dan pulihkan produk/kategori.                                                                                                               |
| `v1.1.1`  | Ditambah: unggah gambar ke Cloudinary.                                                                                                                                                                              |
| `v1.2.0`  | Ditambah: **generate tanpa akun** dari landing → editor website yatim → checkout → daftar → klaim. Tautan email tercetak di terminal.                                                                               |
| `v1.2.1`  | Ditambah: beberapa website per akun dan pindah website aktif.                                                                                                                                                       |
| `v1.3.0`  | **Tonggak journey lokal:** masa uji habis → layar terkunci; cron dipicu manual; email pengingat tercetak di terminal.                                                                                               |
| `v1.4.0`  | Ditambah: pesanan dengan instruksi transfer → admin menandai lunas di konsol admin → website published.                                                                                                             |
| `v1.5.0`+ | Snapshot katalog (edit produk tidak tampil sebelum publikasi), lalu fitur rilis berikutnya.                                                                                                                         |

## 7. Skenario journey lokal (setelah `v1.4.0`)

1. Buka `http://localhost:3000`, isi form "Belum ada di Maps" dengan data rekaan (nama usaha, kota, telepon `0812…` rekaan, email rekaan, deskripsi), lalu kirim.
2. Editor website yatim terbuka dengan hitung mundur ±3 hari.
3. Pilih paket untuk memulai checkout, lalu daftar dengan email rekaan. Website diklaim dan hitung mundur menjadi ±7 hari.
4. Ubah produk dan teks. Perubahan terlihat di pratinjau, dan storefront publik masih tidak tersedia karena belum dibayar.
5. Di Drizzle Studio, geser batas uji coba ke kemarin, lalu muat ulang: layar terkunci muncul dan suntingan ditolak. Picu cron: `status` menjadi `locked`.
6. Pilih paket lagi: pesanan dibuat dan instruksi transfer tampil (tanpa transfer sungguhan).
7. Masuk sebagai admin lokal, buka pesanan di konsol admin, lalu tandai lunas dengan referensi rekaan. `status` menjadi `published`, `<slug>.localhost:3000` tampil, dan aksi tercatat di jejak audit.
8. Buka storefront, tambahkan produk ke keranjang, lalu checkout. Tautan WhatsApp berisi ringkasan pesanan.

## 8. Keamanan lokal

- `.env.local` dan `.temp/` tidak pernah di-commit.
- Gunakan kunci **sandbox/uji** saja. Kunci OpenAI dan Places asli menimbulkan biaya; batasi pemakaiannya.
- Data uji selalu rekaan ([aturan-pengembangan.md §6](aturan-pengembangan.md#6-data-privasi-dan-keamanan)).
- Jangan mengarahkan `DATABASE_URL` lokal ke database produksi. Migrasi `pnpm dev` akan langsung dijalankan ke sana.
