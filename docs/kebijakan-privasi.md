# Kebijakan Privasi MeracikWeb

> **DRAF, BELUM BOLEH DIPUBLIKASIKAN.** Dokumen ini adalah rancangan dan wajib ditinjau konsultan hukum sebelum dipasang di `meracikweb.id/privacy`. Semua rujukan pasal perlu diverifikasi oleh ahli hukum. Teks dalam tanda `[...]` adalah isian yang belum diputuskan. Blok "Catatan internal" ditujukan untuk tim dan wajib dihapus sebelum publikasi.
>
> Versi draf: 0.1 (10 Desember 2026) · Berlaku sejak: `[TANGGAL BERLAKU]` · Dokumen pendamping: [Kebijakan Retensi & Penghapusan Data](./retensi-data.md) (internal)

## 1. Siapa kami

MeracikWeb (`meracikweb.id`) adalah layanan yang membantu usaha kecil dan menengah (UMKM) membuat website toko sederhana. Pelanggan memesan lewat WhatsApp dari website tersebut.

Layanan ini dijalankan oleh **Meracik Web ID**, `[NAMA BADAN HUKUM]`, beralamat di `[ALAMAT]`. Dalam kebijakan ini kami disebut "kami" atau "MeracikWeb".

Menurut Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi ("UU PDP"), kedudukan kami sebagai berikut:

- **Pengendali Data Pribadi** atas data akun, data pembuat website, data pembayaran langganan, dan data keamanan platform.
- **Pemroses Data Pribadi atas nama merchant** untuk statistik pengunjung yang tampil di dasbor merchant.
- **Bukan pengendali percakapan WhatsApp** antara merchant dan pelanggannya. Untuk percakapan itu, merchant adalah pengendali datanya (lihat bagian 3.4).

## 2. Ringkasan singkat

- Kami hanya meminta data yang diperlukan untuk membuat dan menjalankan website toko Anda.
- Kami **tidak menjual** data pribadi dan **tidak memakai cookie iklan** atau pelacakan lintas situs.
- Pengunjung website toko dihitung dengan kode acak yang **berganti setiap hari**. Kami tidak mengetahui nama mereka.
- Pesanan pelanggan dikirim langsung ke WhatsApp merchant. **Isi pesanan tidak kami simpan** di server kami.
- Data usaha dan catatan transaksi tidak dihapus agar toko dan pembukuan tetap utuh. Jika Anda meminta penghapusan, **data pribadi Anda kami anonimkan** (bagian 10).

## 3. Data yang kami kumpulkan

### 3.1 Pembuat website sebelum mendaftar

Siapa pun dapat membuat website dari formulir di halaman depan tanpa membuat akun. Formulir itu meminta data berikut:

- nama usaha, kategori usaha, kota;
- nomor WhatsApp usaha;
- tautan Google Maps (opsional);
- deskripsi usaha (opsional);
- **email pembuat**, disertai kotak persetujuan.

Untuk mencegah penyalahgunaan, kami juga memproses:

- hasil verifikasi anti-bot Cloudflare Turnstile;
- **kode hash** yang diturunkan dari alamat IP dan perangkat. Kode ini dipakai untuk membatasi pembuatan website: maksimal 3 per perangkat dan 20 per alamat IP dalam 24 jam;
- data pencocokan agar website ganda tidak terbuat, yaitu tautan Maps atau gabungan nomor telepon dan nama usaha.

Website hasil formulir ini berstatus uji coba selama **3 hari**. Masa uji coba diperpanjang **7 hari** jika Anda mengklaimnya, yaitu mendaftar atau masuk saat checkout. Kami mengirim email pengingat paling lambat 24 jam sebelum masa uji coba berakhir. Website yang belum dibayar akan **dikunci**, tetapi datanya tidak dihapus.

> Catatan internal: formulir tanpa akun, Turnstile, hash perangkat/IP, `contactEmail`, dan email pengingat adalah target blueprint, dijadwalkan di `v1.2.0`–`v1.3.0` (roadmap). Semuanya belum ada di kode.

### 3.2 Pemilik usaha (merchant) yang memiliki akun

- **Akun:** nama, alamat email, status verifikasi email, dan kata sandi. Kata sandi disimpan dalam bentuk hash, tidak pernah dalam teks asli. Jika Anda masuk dengan Google, kami menerima ID akun Google, nama, email, foto profil, serta token akses yang diberikan Google.
- **Sesi masuk:** alamat IP, jenis peramban/perangkat (_user agent_), dan waktu kedaluwarsa sesi.
- **Profil usaha:** nama, alamat, kota, kategori dan jenis usaha, nomor WhatsApp, jam operasional, logo, tautan dan ID tempat Google Maps, jenis tempat menurut Google, subdomain, dan domain kustom.
- **Konten toko:** produk, harga, varian, deskripsi, foto, dan susunan tampilan website. Semua ini Anda unggah sendiri atau dibuat AI dari data usaha Anda.
- **Tim:** email orang yang Anda undang untuk ikut mengelola toko.
- **Pembayaran langganan:** paket yang dipilih, nominal, status, dan waktu pembayaran. Untuk sementara pembayaran dilakukan lewat **transfer bank manual yang dikonfirmasi melalui WhatsApp**. Admin kami lalu mencatatnya sebagai lunas. Untuk itu kami memproses percakapan konfirmasi dan bukti transfer yang Anda kirim lewat WhatsApp. Bukti transfer dapat memuat nama dan nomor rekening pengirim. Bukti tersebut tidak kami unggah ke sistem; admin hanya mencatat bank pengirim, nama pengirim, dan tanggal transfer, lalu menghapus gambar bukti dari perangkatnya dalam 30 hari setelah verifikasi. Nanti pembayaran akan beralih ke Midtrans.

### 3.3 Pengunjung website toko

Saat seseorang membuka website toko yang dibuat dengan MeracikWeb, kami mencatat kejadian berikut:

- halaman dilihat;
- produk diklik;
- produk ditambahkan ke keranjang;
- checkout dimulai dan diselesaikan. Yang dicatat hanya produk, jumlah, dan cara pemesanan, tanpa identitas pemesan.

Setiap kejadian disertai **kode pengunjung**. Kode ini adalah hash satu arah dari alamat IP, jenis perangkat, ID toko, dan kunci rahasia yang berganti setiap hari. Alamat IP mentah **tidak disimpan** di basis data. Kode yang sama tidak dapat dipakai untuk mengenali kunjungan pada hari yang berbeda.

Kami juga mencatat sumber kunjungan: parameter UTM (`utm_source`, `utm_medium`, `utm_campaign`) dan situs perujuk.

Untuk mencegah spam, alamat IP dipakai sesaat sebagai kunci pembatas jumlah permintaan. Kunci ini terhapus otomatis dalam hitungan detik sampai 24 jam.

### 3.4 Pelanggan yang memesan lewat WhatsApp

Formulir pesanan di website toko dapat meminta nama, nomor meja, alamat antar, tanggal yang diinginkan, atau catatan. Data ini **diproses di peramban pelanggan**, lalu disusun menjadi pesan WhatsApp ke nomor merchant. Data tersebut **tidak dikirim ke server MeracikWeb**.

Isi keranjang disimpan di peramban pelanggan (_local storage_) agar tidak hilang saat halaman dimuat ulang.

Percakapan WhatsApp sepenuhnya berlangsung antara pelanggan dan merchant. **Merchant adalah pengendali data** untuk percakapan dan pesanan tersebut. Merchant wajib mematuhi UU PDP ketika menyimpan dan memakai data pelanggannya. Pelanggan yang ingin mengakses atau menghapus data pesanannya perlu menghubungi merchant terkait. Kami akan membantu sebatas data yang memang ada pada kami.

## 4. Tujuan dan dasar hukum pemrosesan

Dasar hukum mengacu pada Pasal 20 ayat (2) UU PDP.

| Tujuan                                                                   | Data utama                                                   | Dasar hukum                                                                                |
| :----------------------------------------------------------------------- | :----------------------------------------------------------- | :----------------------------------------------------------------------------------------- |
| Membuat website dari formulir, termasuk konten yang dibuat AI            | Data usaha, email pembuat                                    | Permintaan Anda sebelum perjanjian (huruf b) dan persetujuan (huruf a) untuk email pembuat |
| Mengirim email "website siap", pengingat masa uji coba, dan tautan klaim | Email pembuat atau email akun                                | Persetujuan (huruf a) dan pelaksanaan perjanjian (huruf b)                                 |
| Menyediakan akun, dasbor, website toko, dan dukungan                     | Akun, profil usaha, konten toko                              | Pelaksanaan perjanjian (huruf b)                                                           |
| Memproses dan mencatat pembayaran, termasuk menerbitkan invoice          | Data pembayaran, bukti transfer                              | Pelaksanaan perjanjian (huruf b) dan kewajiban hukum perpajakan/pembukuan (huruf c)        |
| Mencegah spam, bot, dan penyalahgunaan; menjaga keamanan akun            | Hash IP/perangkat, IP dan _user agent_ sesi, token Turnstile | Kepentingan yang sah (huruf f)                                                             |
| Menyajikan statistik pengunjung kepada merchant                          | Kejadian kunjungan, kode pengunjung harian, sumber kunjungan | Kepentingan yang sah merchant dan kami (huruf f)                                           |
| Memenuhi permintaan aparat atau kewajiban hukum lain                     | Sesuai permintaan yang sah                                   | Kewajiban hukum (huruf c)                                                                  |

Kami **tidak** membuat keputusan otomatis yang berdampak hukum terhadap Anda. AI hanya menyusun **draf** konten toko yang bisa Anda ubah. Kami tidak mengirim email promosi tanpa persetujuan terpisah dari Anda.

## 5. Pihak ketiga yang memproses data

| Penyedia                            | Fungsi                                              | Data yang dibagikan                                                                            | Lokasi utama\*           |
| :---------------------------------- | :-------------------------------------------------- | :--------------------------------------------------------------------------------------------- | :----------------------- |
| Vercel                              | Hosting aplikasi dan tugas terjadwal (cron)         | Semua lalu lintas web, termasuk alamat IP dan log permintaan                                   | Amerika Serikat / global |
| `[PENYEDIA DATABASE]` PostgreSQL    | Basis data utama                                    | Seluruh data di bagian 3 yang disimpan di server                                               | `[REGION]`               |
| OpenAI                              | Membuat draf konten website                         | Nama usaha, alamat, kota, kategori dan jenis usaha, bahasa. **Tanpa** nomor telepon atau email | Amerika Serikat          |
| Google (Places API, Google Sign-In) | Mengambil data usaha dari Maps; masuk dengan Google | Tautan/ID tempat Maps; data login Google                                                       | Amerika Serikat / global |
| Cloudinary                          | Penyimpanan dan pengiriman (CDN) gambar             | Foto produk, logo, dan gambar toko                                                             | Amerika Serikat / global |
| Resend                              | Pengiriman email                                    | Alamat email penerima dan isi email (verifikasi, reset sandi, invoice, pengingat)              | Amerika Serikat          |
| Upstash (Redis)                     | Pembatas jumlah permintaan dan cache singkat        | Alamat IP atau hash, ID toko, tautan Maps yang dicari (terhapus otomatis ≤ 24 jam)             | `[REGION]`               |
| Cloudflare Turnstile                | Verifikasi anti-bot                                 | Sinyal peramban dan alamat IP yang dikumpulkan Cloudflare saat verifikasi                      | Global                   |
| WhatsApp (Meta)                     | Saluran konfirmasi pembayaran manual dan dukungan   | Nomor WhatsApp, isi chat, bukti transfer yang Anda kirim                                       | Global                   |
| Midtrans (rencana)                  | Gerbang pembayaran                                  | Nomor pesanan, nominal, nama toko                                                              | Indonesia                |

\*Lokasi bergantung pada konfigurasi akun dan wajib dikonfirmasi sebelum publikasi.

Setiap penyedia hanya boleh memakai data untuk menjalankan layanannya bagi kami. Kami tidak mengizinkan penyedia memakai data Anda untuk melatih model AI mereka, sepanjang hal itu dapat diatur dalam kontrak.

> Catatan internal: mulai `v1.1.1` kode menyimpan gambar di **Cloudinary** (`src/lib/storage/cloudinary.ts`); sebelumnya Neon Object Storage (S3-compatible). Halaman privasi yang sekarang tayang menyebut "S3/R2". Tabel di atas harus mengikuti vendor yang benar-benar aktif pada hari publikasi. Midtrans sudah terintegrasi di kode (`src/features/billing/midtrans-client.ts`) dan mengirim `customer_details.first_name` = nama toko.

## 6. Transfer data ke luar Indonesia

Sebagian besar penyedia di atas menyimpan atau memproses data di luar wilayah Indonesia, terutama di Amerika Serikat. Sesuai Pasal 56 UU PDP, kami hanya mentransfer data jika salah satu syarat berikut terpenuhi:

1. negara tujuan memiliki tingkat pelindungan data yang setara atau lebih tinggi; atau
2. ada pelindungan yang memadai dan mengikat, misalnya perjanjian pemrosesan data (_Data Processing Agreement_) beserta klausul kontraktual standar dari penyedia; atau
3. jika kedua syarat di atas tidak terpenuhi, kami meminta persetujuan Anda.

Dengan memakai layanan ini, Anda menyetujui transfer tersebut untuk tujuan di bagian 4 sepanjang dasar 1 atau 2 belum tersedia.

## 7. Cookie dan penyimpanan di peramban

Kami tidak memakai cookie iklan atau cookie pelacak pihak ketiga. Yang kami pakai hanya yang dibutuhkan agar layanan berfungsi:

| Nama                           | Jenis                     | Fungsi                                            | Masa berlaku               |
| :----------------------------- | :------------------------ | :------------------------------------------------ | :------------------------- |
| Cookie sesi Better Auth        | Cookie (httpOnly)         | Menjaga Anda tetap masuk                          | Selama sesi aktif          |
| `NEXT_LOCALE`                  | Cookie                    | Mengingat pilihan bahasa                          | 1 tahun                    |
| `sidebar_state`                | Cookie                    | Mengingat tampilan menu dasbor                    | 7 hari                     |
| Petunjuk paket pilihan         | Cookie + _sessionStorage_ | Mengingat paket yang dipilih saat pendaftaran     | 1 jam / sampai tab ditutup |
| Draf onboarding                | _sessionStorage_          | Menyimpan isian data usaha sebelum mendaftar      | Sampai tab ditutup         |
| `growfin_cart_<id toko>`       | _localStorage_            | Menyimpan isi keranjang pelanggan di website toko | Sampai dihapus pengguna    |
| Tanda bukti klaim (rencana)    | Cookie bertanda tangan    | Membuktikan Anda pembuat website saat mengklaim   | `[DURASI]`                 |
| Cloudflare Turnstile (rencana) | Ditetapkan Cloudflare     | Verifikasi anti-bot pada formulir                 | Ditetapkan Cloudflare      |

Anda dapat menghapus cookie dan penyimpanan lokal melalui pengaturan peramban. Jika dihapus, sesi masuk atau isi keranjang ikut hilang.

## 8. Berapa lama data disimpan

| Data                                           | Masa simpan                                                                                                            |
| :--------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| Data akun dan profil usaha                     | Selama akun aktif. Jika Anda meminta penghapusan, data pribadi dianonimkan                                             |
| Website yang belum diklaim atau belum dibayar  | Website dikunci dan tidak dihapus. Email pembuat dianonimkan 90 hari setelah website dikunci jika tidak pernah diklaim |
| Catatan pembayaran dan invoice                 | 10 tahun (kewajiban pembukuan dan perpajakan)                                                                          |
| Data kejadian pengunjung (berikut kode harian) | 90 hari, lalu hanya disimpan sebagai angka rekap harian tanpa kode pengunjung                                          |
| Sesi masuk (IP, _user agent_)                  | Sampai sesi berakhir + 30 hari                                                                                         |
| Hash anti-penyalahgunaan                       | Maksimal 7 hari                                                                                                        |

Rincian lengkapnya ada di [Kebijakan Retensi & Penghapusan Data](./retensi-data.md). Data yang sudah dianonimkan dapat tersisa di cadangan basis data sampai cadangan itu dirotasi, paling lama `[MASA CADANGAN, mis. 30 hari]`.

## 9. Cara kami menjaga keamanan data

- Semua koneksi memakai HTTPS. Kata sandi disimpan sebagai hash.
- Data setiap toko dipisahkan per tenant. Hak akses dasbor dibatasi sesuai peran anggota tim.
- Pembatasan jumlah permintaan dan verifikasi anti-bot melindungi formulir publik.
- Kunci API penyedia disimpan sebagai variabel lingkungan rahasia dan tidak pernah dikirim ke peramban.
- Alamat IP pengunjung website toko tidak disimpan mentah di basis data.
- Akses admin ke konsol internal dibatasi dan dicatat dalam log audit. _(Log audit adalah rencana dan belum ada di kode.)_

Tidak ada sistem yang sepenuhnya aman. Jika terjadi kegagalan pelindungan data pribadi, kami akan memberi tahu Anda secara tertulis dan memberi tahu lembaga yang berwenang **paling lambat 3 × 24 jam**, sesuai Pasal 46 UU PDP.

## 10. Hak Anda dan cara menggunakannya

Sebagai subjek data pribadi, Anda berhak untuk:

1. mendapat informasi tentang pemrosesan data Anda (Pasal 5);
2. melengkapi, memperbarui, dan memperbaiki data yang tidak akurat (Pasal 6);
3. mengakses dan memperoleh salinan data Anda (Pasal 7);
4. mengakhiri pemrosesan serta meminta penghapusan atau pemusnahan data (Pasal 8);
5. menarik kembali persetujuan (Pasal 9);
6. mengajukan keberatan atas keputusan yang sepenuhnya otomatis (Pasal 10);
7. menunda atau membatasi pemrosesan (Pasal 11);
8. menggugat dan menerima ganti rugi atas pelanggaran (Pasal 12);
9. memperoleh data dalam format yang umum dan dapat dibaca mesin, serta memindahkannya ke pengendali lain (Pasal 13).

**Cara mengajukan:** kirim email ke `[EMAIL PRIVASI]` atau WhatsApp `[NOMOR DUKUNGAN]` dari email atau nomor yang terdaftar. Sebutkan jenis permintaan dan nama toko Anda. Sebagian perubahan dapat Anda lakukan sendiri di dasbor, misalnya mengubah profil usaha dan produk.

Kami akan memverifikasi identitas Anda sebelum memproses permintaan, misalnya dengan tautan konfirmasi ke email terdaftar. Kami menindaklanjuti permintaan akses, perbaikan, penarikan persetujuan, dan pembatasan **paling lambat 3 × 24 jam** sejak permintaan terverifikasi diterima.

**Tentang penghapusan:** data usaha dan catatan transaksi tidak kami hapus agar pembukuan tetap utuh dan memenuhi kewajiban hukum. Sebagai gantinya, kami **menganonimkan data pribadi** Anda, yaitu nama, email, nomor telepon pribadi, foto profil, dan data login. Setelah itu data tersebut tidak lagi terkait dengan Anda. Catatan pembayaran tetap disimpan selama masa yang diwajibkan hukum, tetapi tidak lagi terhubung ke akun Anda. Kami akan memberi tahu Anda setelah penghapusan atau anonimisasi selesai (Pasal 45). Permintaan dapat ditolak atau dibatasi dalam keadaan yang diatur Pasal 15 UU PDP. Jika ditolak, kami akan menjelaskan alasannya.

Pengunjung website toko umumnya tidak dapat kami kenali karena kami hanya menyimpan kode harian. Karena itu, permintaan atas data pengunjung kemungkinan tidak dapat dikaitkan dengan orang tertentu.

## 11. Anak-anak

MeracikWeb ditujukan bagi pelaku usaha dewasa. Kami tidak dengan sengaja meminta data pribadi anak, yaitu orang di bawah 18 tahun. Pemrosesan data anak memerlukan persetujuan orang tua atau wali (Pasal 25 UU PDP). Jika Anda mengetahui ada anak yang mendaftar tanpa persetujuan tersebut, hubungi kami. Kami akan menganonimkan datanya.

## 12. Perubahan kebijakan

Kebijakan ini dapat diperbarui. Perubahan penting akan kami umumkan lewat email atau dasbor paling lambat `[14]` hari sebelum berlaku. Tanggal "Berlaku sejak" di bagian atas selalu menunjukkan versi terbaru.

## 13. Kontak

Meracik Web ID, `[NAMA BADAN HUKUM]`
`[ALAMAT]`
Email privasi: `[EMAIL PRIVASI]` · Dukungan umum: `[EMAIL DUKUNGAN, saat ini support@meracikweb.id di kode]`
Pejabat Pelindungan Data Pribadi: `[NAMA / "belum ditunjuk"]`

Jika tanggapan kami tidak memuaskan, Anda dapat mengadu ke lembaga penyelenggara pelindungan data pribadi sebagaimana dimaksud Pasal 58 UU PDP.

---

**Catatan rujukan hukum (wajib diverifikasi ahli hukum sebelum publikasi):** UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi, khususnya Pasal 5–13 dan 15 (hak subjek data), Pasal 20 (dasar pemrosesan), Pasal 25 (data anak), Pasal 30, 32, 40, dan 41 (tenggat 3 × 24 jam), Pasal 45 (pemberitahuan penghapusan), Pasal 46 (pemberitahuan kegagalan pelindungan), Pasal 56 (transfer ke luar negeri), dan Pasal 58 (lembaga). Penomoran pasal dan isi ayat disusun dari pemahaman umum atas UU tersebut dan belum dicocokkan dengan naskah resmi di Lembaran Negara. Peraturan pelaksana UU PDP dapat menambah atau mengubah kewajiban di atas.
