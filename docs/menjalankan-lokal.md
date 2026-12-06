# 💻 MeracikWeb — Menjalankan & Menguji User Journey di Lokal

> Panduan bagi owner dan agen untuk menjalankan MeracikWeb di komputer sendiri, lalu mencoba user journey blueprint (generate → klaim → kunci → publikasi) tanpa menyentuh produksi.
> Prinsip: [versioning.md §4.2 no. 5](versioning.md#42-prinsip-teknik) dan alur rilis _local-first_ [§9.4](versioning.md#94-alur-rilis-local-first).

| Atribut         | Keterangan                                                                                   |
| :-------------- | :------------------------------------------------------------------------------------------- |
| Dibuat          | 6 Desember 2026                                                                              |
| Berlaku untuk   | `v1.0` dan seterusnya. Bagian bertanda "mulai `v1.1.x`" baru berlaku setelah rilis tersebut. |
| Diperbarui oleh | Setiap rilis yang menambah env, layanan eksternal, atau langkah uji lokal (gerbang G4)       |

---

## 1. Prasyarat

| Alat        | Catatan                                                                                               |
| :---------- | :---------------------------------------------------------------------------------------------------- |
| Node.js     | Versi yang didukung Next.js 16 (lihat `engines` di `node_modules/next/package.json` setelah install). |
| pnpm `12.x` | Sesuai `packageManager` di `package.json`. Aktifkan lewat `corepack enable`.                          |
| Git         | Untuk berpindah ke branch rilis yang akan diuji.                                                      |
| Browser     | Chrome/Edge/Firefox terbaru. `*.localhost` otomatis mengarah ke `127.0.0.1`.                          |

Tidak perlu Docker atau PostgreSQL. `pnpm dev` menjalankan **PGlite** (PostgreSQL dalam proses) dengan data tersimpan di `.temp/db`, yang diabaikan git.

## 2. Menyiapkan `.env.local`

```powershell
Copy-Item .env.example .env.local
```

`src/lib/env.ts` memvalidasi **semua** variabel saat start, jadi layanan yang tidak dipakai tetap harus diisi nilai dummy yang formatnya valid. **Jangan pernah** memasukkan kunci produksi atau `DATABASE_URL` produksi ke `.env.local`.

| Variabel                                                                    | Untuk journey lokal             | Isi yang disarankan                                                                                                                                            |
| :-------------------------------------------------------------------------- | :------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED`                                     | Wajib                           | Biarkan default `postgresql://postgres:postgres@127.0.0.1:5432/postgres` (PGlite).                                                                             |
| `BETTER_AUTH_SECRET`                                                        | Wajib                           | String acak ≥ 32 karakter (perintah di bawah tabel).                                                                                                           |
| `BETTER_AUTH_URL`                                                           | Wajib                           | `http://localhost:3000`                                                                                                                                        |
| `CRON_SECRET`                                                               | Wajib (dipakai mulai `v1.1.2`)  | String acak ≥ 32 karakter.                                                                                                                                     |
| `ANALYTICS_HASH_SECRET`                                                     | Wajib                           | String acak.                                                                                                                                                   |
| `NEXT_PUBLIC_BASE_DOMAIN`                                                   | Wajib                           | `meracikweb.id`. Tautan "lihat situs" di dashboard akan menunjuk domain itu; di lokal, buka `<slug>.localhost:3000` secara manual.                             |
| `OPENAI_API_KEY`, `OPENAI_MODEL`                                            | Opsional                        | **Dummy** (`sk-dummy`): seed AI gagal dan katalog awal kosong (fallback bawaan). **Kunci asli**: katalog awal terisi, dengan biaya API.                        |
| `GOOGLE_MAPS_API_KEY`                                                       | Opsional                        | **Dummy**: gunakan mode manual ("Belum ada di Maps"). **Kunci asli**: impor dari link Google Maps, dengan biaya Places API.                                    |
| `MIDTRANS_*`, `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY`                             | Untuk fase publikasi            | Kunci **sandbox** Midtrans (akun sandbox gratis). `MIDTRANS_IS_PRODUCTION=false`. Tanpa kunci sandbox, checkout gagal dan langkah publikasi tidak bisa dicoba. |
| `RESEND_API_KEY`                                                            | Opsional                        | Dummy `re_dummy`. Verifikasi email tidak wajib untuk login. Mulai `v1.1.1` pakai `EMAIL_TRANSPORT=console` agar tautan email tercetak di terminal.             |
| `AWS_*`                                                                     | Opsional                        | Dummy dengan format valid, misalnya `AWS_ENDPOINT_URL_S3=http://127.0.0.1:9000`. Unggah gambar akan gagal; fitur lain berjalan.                                |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`                                  | Opsional                        | Kosongkan. Login Google tidak tersedia di lokal; gunakan email/password.                                                                                       |
| `EMAIL_TRANSPORT` _(mulai `v1.1.1`)_                                        | Disarankan                      | `console`: email tidak dikirim, tautan dicetak di log server. Ditolak di produksi.                                                                             |
| `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` _(mulai `v1.1.1`)_ | Wajib untuk generate tanpa akun | Kunci uji resmi Cloudflare yang selalu lulus: site key `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`.                               |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`                        | Opsional                        | **Kosongkan.** Rate limit dan cache memakai fallback memori dalam proses (`src/lib/rate-limit.ts`).                                                            |
| `TRUSTED_PROXIES`, `TRUSTED_PROXY_HEADER`                                   | Opsional                        | Kosongkan di lokal.                                                                                                                                            |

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

Menguji branch rilis dari agen (contoh `v1.1.0`):

```powershell
git fetch; git switch feat/v1.1.0-r3-katalog
```

Lalu jalankan `pnpm install` dan `pnpm dev`. Migrasi rilis tersebut diterapkan ke `.temp/db` milik Anda. Migrasi bersifat aditif, sehingga data uji lama tetap ada.

## 4. Alamat lokal

| Alamat                                                                  | Isi                                                                                    |
| :---------------------------------------------------------------------- | :------------------------------------------------------------------------------------- |
| `http://localhost:3000`                                                 | Landing marketing (form generate tanpa akun mulai `v1.1.1`)                            |
| `http://localhost:3000/register`, `/login`, `/onboarding`               | Auth dan onboarding daftar-dulu                                                        |
| `http://localhost:3000/dashboard`                                       | Dashboard merchant (`/dashboard/products`, `/dashboard/editor`, `/dashboard/settings`) |
| `http://<slug>.localhost:3000` atau `http://localhost:3000/site/<slug>` | `Storefront` publik (hanya bila `published`)                                           |
| `http://localhost:3000/preview/<slug>`                                  | Pratinjau draft (hanya pemilik)                                                        |
| `http://localhost:3000/demo/<slug>` _(mulai `v1.1.1`)_                  | Demo publik `Tenant` belum diklaim, beserta hitung mundur                              |

## 5. Melihat dan menggeser data

- **Drizzle Studio:** jalankan `pnpm db:studio` di terminal kedua saat `pnpm dev` berjalan. Dari sini owner bisa melihat tabel `organization`, `products`, `categories`, `storefront_configs`, dan `subscription_payments`.
- **Menguji kedaluwarsa tanpa menunggu** _(mulai `v1.1.2`)_: di Drizzle Studio, ubah `organization.fomo_expires_at` milik `Tenant` uji ke waktu yang sudah lewat, lalu muat ulang `/demo/<slug>` atau `/dashboard`. Ini satu-satunya cara "memajukan jam". Aplikasi sengaja tidak punya endpoint untuk itu.
- **Memicu cron siklus hidup** _(mulai `v1.1.2`)_:

  ```powershell
  curl.exe -H "Authorization: Bearer <CRON_SECRET dari .env.local>" http://localhost:3000/api/cron/lifecycle
  ```

- **Mengulang dari nol:** hentikan `pnpm dev`, hapus folder `.temp/db`, lalu jalankan `pnpm dev` lagi. Semua data lokal hilang dan migrasi diterapkan ulang. Wajib dilakukan sebelum menguji `v1.1.0` R3 bila Anda pernah menjalankan branch putaran pertama (`feat/v1.1.0-arsip-katalog`), karena database lokal sudah berisi migrasi yang tidak ada di R3.
- **Untuk agen:** verifikasi uji owner dilakukan dengan query **read-only** ke `postgresql://postgres:postgres@127.0.0.1:5432/postgres` selama `pnpm dev` owner berjalan. Agen tidak menulis ke database owner.

## 6. Kemampuan journey lokal per versi

| Versi             | Yang bisa dicoba di lokal                                                                                                                                                                                                                              |
| :---------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `v1.0` (sekarang) | Daftar → onboarding manual → dashboard → edit katalog dan editor → checkout Midtrans sandbox (verifikasi lewat `/api/checkout/verify` setelah kembali dari Snap; webhook tidak bisa menjangkau `localhost`) → situs publik di `<slug>.localhost:3000`. |
| `v1.1.0`          | Ditambah: arsip dan pulihkan produk/kategori.                                                                                                                                                                                                          |
| `v1.1.1`          | Ditambah: **generate tanpa akun** dari landing → `/demo/<slug>` → "Simpan Desain" → daftar → klaim otomatis. Tautan email dan klaim tercetak di terminal (`EMAIL_TRANSPORT=console`).                                                                  |
| `v1.1.2`          | **Tonggak journey lokal:** ditambah Preview Window habis → `LockedScreen` → bayar (sandbox) → published; cron dipicu manual.                                                                                                                           |
| `v1.1.3`          | Harga blueprint, perpanjangan tahunan, dan kunci paket habis (geser `site_active_until` di Studio).                                                                                                                                                    |
| `v1.1.4`+         | Snapshot katalog (edit tidak tampil sebelum Publish), multi-bisnis, impor Maps penuh.                                                                                                                                                                  |

## 7. Skenario journey lokal (setelah `v1.1.2`)

1. Buka `http://localhost:3000`, isi form "Belum ada di Maps" dengan data rekaan (nama usaha, kota, telepon `0812…` rekaan, email rekaan, deskripsi), lalu kirim.
2. Anda diarahkan ke `/demo/<slug>`: desain tampil dengan hitung mundur ±3 hari.
3. Klik "Simpan Desain", lalu daftar dengan email rekaan. `Tenant` diklaim dan hitung mundur menjadi ±7 hari di dashboard.
4. Ubah produk di `/dashboard/products` dan teks di `/dashboard/editor`. Perubahan terlihat di pratinjau, dan situs publik masih 404 karena belum dibayar.
5. Di Drizzle Studio, geser `fomo_expires_at` ke kemarin, lalu muat ulang dashboard: `LockedScreen` muncul dan edit ditolak. Picu cron: `status` menjadi `locked`.
6. Klik "Aktifkan sekarang", lalu bayar di Midtrans sandbox dengan kartu uji sandbox. Setelah kembali ke aplikasi, `status` menjadi `published` dan `<slug>.localhost:3000` tampil.
7. Buka situs publik, tambahkan produk ke keranjang, lalu checkout. Tautan WhatsApp berisi `Order Summary`.

## 8. Keamanan lokal

- `.env.local` dan `.temp/` tidak pernah di-commit.
- Gunakan kunci **sandbox/uji** saja. Kunci OpenAI dan Places asli menimbulkan biaya; batasi pemakaiannya.
- Data uji selalu rekaan (aturan-pengembangan §4).
- Jangan mengarahkan `DATABASE_URL` lokal ke database Neon/produksi. Migrasi `pnpm dev` akan langsung dijalankan ke sana.
