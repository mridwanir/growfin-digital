# 🔎 MeracikWeb — Daftar Temuan

> Satu tempat untuk melihat semua temuan (`F-xx`) pengembangan MeracikWeb beserta statusnya.
> Rincian, kronologi, dan bukti lengkap tetap di dokumen asal yang ditautkan (rancangan rilis `docs/rilis/vX.Y.Z-design.md`, laporan supervisor, atau file kode). Tabel ini hanya indeks.

| Atribut    | Keterangan                                                                                                                           |
| :--------- | :----------------------------------------------------------------------------------------------------------------------------------- |
| Dibuat     | 10 Desember 2026, dari diagnosis `main` per `4145fb1` dan pemeriksaan privasi                                                        |
| Cakupan    | `F-01`–`F-10`                                                                                                                        |
| Pemelihara | Siapa pun yang membuat atau menutup temuan memperbarui baris di sini **pada commit yang sama** dengan perbaikan atau dokumen asalnya |

## Cara membaca

- **Status:**
  - `open`: belum ditangani. Bila sudah dijadwalkan, rilisnya ditulis di dalam kurung, misalnya `open (ke v1.1.0)`.
  - `resolved`: diperbaiki, atau diterima apa adanya dengan keputusan tercatat.
  - `deferred`: ditunda atas keputusan owner.
  - `perlu verifikasi`: dokumen tidak tegas atau saling bertentangan.
- **resolved (menunggu tag …):** perbaikan sudah di-merge, tetapi versinya belum di-tag.
- **Severity:**
  - `P0`: bypass keamanan, data hilang, pembayaran salah, akses lintas website, draft bocor ke publik.
  - `P1`: alur inti tidak jalan, perhitungan harga atau batas salah.
  - `P2`: fungsi sekunder terganggu, ada jalan keluar aman.
  - `P3`: kosmetik atau perbaikan kecil.
  - `—`: belum dinilai.

  Definisi lengkap dan aturan blokir rilis ada di [aturan-pengembangan.md §9.3](aturan-pengembangan.md#93-severity).

- **Versi asal:** versi atau baseline yang sedang dikerjakan saat temuan dicatat. **Versi penutup:** versi tempat temuan ditutup.
- Celah antara kode dan blueprint yang sudah menjadi **sasaran rilis** di [roadmap.md §3](roadmap.md#3-peta-rilis) tidak dicatat ulang di sini. Yang dicatat adalah cacat, risiko, dan pekerjaan di luar scope yang ditemukan selama pengembangan.

---

## 1. Platform

| ID   | Ringkasan                                                                                                                                                                                       |      Severity      | Status                                                        | Versi asal         | Versi penutup | Bukti                                                                                                                                                   |
| :--- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------: | :------------------------------------------------------------ | :----------------- | :------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-01 | `vercel.json` menjadwalkan cron `/api/cron/fomo-reminder` yang route-nya tidak ada, sehingga 404 setiap hari                                                                                    |         P2         | open (ke `v1.1.0`, perbaikan bawaan)                          | baseline `4145fb1` | —             | `vercel.json`; tidak ada `src/app/api/cron/`                                                                                                            |
| F-02 | Komentar kode, pesan lint, dan nama uji masih merujuk ADR yang sudah dihapus                                                                                                                    |         P3         | open (dibersihkan bertahap saat file disentuh)                | baseline `4145fb1` | —             | `oxlint.config.ts:564`, `:571`, `:589`; `src/db/schema/organization.spec.ts:554`                                                                        |
| F-03 | Dokumen riset di `docs/research/` merujuk ADR lama; isinya tetap sah sebagai latar teknis                                                                                                       |         P3         | deferred (keputusan supervisor 10 Des 2026)                   | baseline `4145fb1` | —             | `docs/research/*.md`; `AGENTS.md` bagian _Background research_                                                                                          |
| F-04 | Rate limit generate dikunci per tenant, belum per perangkat/IP seperti blueprint §6.6                                                                                                           |         P1         | open (ke `v1.2.0`)                                            | baseline `4145fb1` | —             | `src/app/api/generate/route.ts:19`; `src/lib/rate-limit.ts` (`GENERATE_POLICY_DESCRIPTOR`)                                                              |
| F-05 | Halaman kebijakan privasi di situs bertentangan dengan draf baru: menjanjikan hapus data, menyebut storage "S3/R2", tidak menyebut OpenAI, Resend, Upstash, Vercel, dan transfer ke luar negeri | P1 (untuk go-live) | open (ke `v1.5.0`)                                            | baseline `4145fb1` | —             | `src/lib/i18n/messages/*/marketing` (`privacy.sections`); [retensi-data.md §9](retensi-data.md#9-kontradiksi-dengan-halaman-privasi-yang-sedang-tayang) |
| F-06 | `subscription_payments` dan tabel turunan website memakai `onDelete: 'cascade'` ke `organization`; menghapus website ikut menghapus transaksi (melanggar blueprint §5.5)                        |         P1         | open (ke `v1.1.0`)                                            | baseline `4145fb1` | —             | `src/db/schema/subscription-payments.ts:27`; `catalog.ts:36`, `:70`; `storefront.ts:36`; `analytics.ts:34`                                              |
| F-07 | Kunci rate limit di Upstash memuat IP mentah, belum ber-hash                                                                                                                                    |         P2         | open (ke `v1.2.0`)                                            | baseline `4145fb1` | —             | `src/lib/rate-limit.ts`; `src/lib/http/client-ip.ts`                                                                                                    |
| F-08 | Data dari Google Places disimpan permanen di `organization`, padahal ketentuan Google membatasi caching konten Places. Perlu ditinjau ahli hukum                                                |         P2         | open (sebelum go-live)                                        | baseline `4145fb1` | —             | `src/features/generator/places-mapper.ts`; `src/db/schema/auth.ts` (`organization`)                                                                     |
| F-09 | Analitik menyimpan URL perujuk lengkap; `Visitor Hash` tetap tergolong data pribadi (pseudonim) karena garamnya diturunkan dari rahasia server                                                  |         P3         | open (ke `v1.5.0`)                                            | baseline `4145fb1` | —             | `src/db/schema/analytics.ts`; `src/features/analytics/visitor-hash.ts`                                                                                  |
| F-10 | Tugas engineering privasi `G-01`–`G-18` belum dijadwalkan per rilis                                                                                                                             |         P2         | open (dipetakan saat rancangan `v1.5.0`, sebagian lebih awal) | baseline `4145fb1` | —             | [retensi-data.md §8](retensi-data.md#8-kesenjangan-implementasi-tugas-engineering)                                                                      |

---

## Ringkasan per 10 Desember 2026

| Komponen | open | resolved | resolved (menunggu tag) | deferred | perlu verifikasi |
| :------- | :--: | :------: | :---------------------: | :------: | :--------------: |
| Platform |  9   |    0     |            0            |    1     |        0         |

Catatan penomoran: lanjutkan dari `F-11`. Satu nomor untuk satu temuan; temuan yang dipecah memakai akhiran huruf (misalnya `F-06b`). Bila kelak ada komponen terpisah (misalnya aplikasi mobile atau layanan lain), buat bagian baru dengan awalan ID sendiri.
