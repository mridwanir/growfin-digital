# 🔑 MeracikWeb — Permintaan Variabel Env untuk Owner

> Satu-satunya tempat supervisor meminta owner mengisi atau mengubah variabel env (keputusan D-26).
> **Dokumen ini tidak pernah berisi nilai rahasia.** Isinya hanya nama variabel, tujuan, contoh format, dan cara memeriksa. Nilai asli diisi owner sendiri di `.env.local` (lokal) atau di pengaturan env Vercel (Preview/Produksi).

| Atribut    | Keterangan                                                                              |
| :--------- | :-------------------------------------------------------------------------------------- |
| Dibuat     | 10 Desember 2026                                                                        |
| Pemelihara | Supervisor menambah permintaan; owner menandai status setelah mengisi                   |
| Aturan     | [aturan-pengembangan.md §6 butir 8](aturan-pengembangan.md#6-data-privasi-dan-keamanan) |

## Cara membaca

- **Status:** `diminta` (menunggu owner), `terisi` (owner sudah mengisi; supervisor belum memeriksa), `terverifikasi` (supervisor sudah memeriksa lewat perilaku aplikasi, tanpa membaca file env), `ditarik` (tidak lagi dibutuhkan).
- **Lokasi:**
  - **Lokal:** `growfin-digital\.env.local` di checkout utama. Worktree agen tidak memakai kunci asli; uji otomatis selalu memakai mock.
  - **Preview / Produksi:** pengaturan env proyek di Vercel, diubah hanya oleh owner.
- Setelah mengisi, owner cukup membalas di chat: "env `<nama permintaan>` sudah terisi". Supervisor memverifikasi dengan menjalankan aplikasi, bukan dengan membuka file env.

---

## E-01 — Cloudinary (untuk `v1.1.1`)

| Atribut          | Keterangan                                                                                                                       |
| :--------------- | :------------------------------------------------------------------------------------------------------------------------------- |
| Status           | `diminta`                                                                                                                        |
| Dibutuhkan untuk | Uji owner `v1.1.1` (unggah, ganti, hapus gambar produk). Fase 1–3 agen **tidak** membutuhkannya karena uji otomatis memakai mock |
| Lokasi           | Lokal: `.env.local`. Produksi: env Vercel, diisi sebelum go-live (`v1.5.0`)                                                      |

### Variabel

Nama variabel final ditetapkan di rancangan `v1.1.1`. Usulan saat ini:

| Variabel                   | Isi                                                                | Contoh format (bukan nilai asli)                            | Wajib                            |
| :------------------------- | :----------------------------------------------------------------- | :---------------------------------------------------------- | :------------------------------- |
| `CLOUDINARY_CLOUD_NAME`    | Cloud name akun Cloudinary (Dashboard → _Product Environment_)     | `contoh-cloud`                                              | Lokal: opsional. Produksi: wajib |
| `CLOUDINARY_API_KEY`       | API key                                                            | `123456789012345`                                           | Lokal: opsional. Produksi: wajib |
| `CLOUDINARY_API_SECRET`    | API secret. **Rahasia**: jangan dikirim lewat chat, issue, atau PR | `abcDEF_ghiJKL-mno`                                         | Lokal: opsional. Produksi: wajib |
| `CLOUDINARY_UPLOAD_PREFIX` | Awalan folder agar aset lokal, preview, dan produksi terpisah      | `meracikweb-local`, `meracikweb-preview`, `meracikweb-prod` | Opsional (ada nilai bawaan)      |

Contoh baris di `.env.local`:

```dotenv
CLOUDINARY_CLOUD_NAME=contoh-cloud
CLOUDINARY_API_KEY=123456789012345
CLOUDINARY_API_SECRET=ganti-dengan-secret-asli
CLOUDINARY_UPLOAD_PREFIX=meracikweb-local
```

Saran keamanan: buat **API key terpisah** untuk lokal dan untuk produksi (Cloudinary → _Settings → API Keys_), supaya kunci lokal bisa dicabut tanpa mengganggu produksi.

### Informasi akun (cukup dijawab di chat, bukan rahasia)

1. Mode folder akun: **dynamic folders** atau **fixed folders**? (_Settings → Upload_, atau terlihat di Media Library)
2. Apakah sajian **AVIF** aktif di paket akunmu? (_Settings → Optimization_ / format otomatis)

### Cara memeriksa (setelah `v1.1.1` siap diuji)

1. Jalankan `pnpm dev`, masuk ke dashboard, buka form produk.
2. Unggah satu foto. Bila env benar, foto tampil di pratinjau dan muncul di Media Library Cloudinary di bawah folder `CLOUDINARY_UPLOAD_PREFIX`.
3. Bila env kosong atau salah, aplikasi tetap berjalan dan unggah menampilkan pesan bahwa media belum dikonfigurasi.

---

## Catatan terbuka

- Di folder worktree lama `growfin-digital\.claude\worktrees\meracikweb-v1-1-0-agen-a-4e448c` masih ada `.env.local`, satu-satunya salinan konfigurasi lokal lama. Supervisor tidak membukanya. Saran: owner memindahkannya sendiri ke `growfin-digital\.env.local`, lalu menghapus folder worktree lama tersebut.
