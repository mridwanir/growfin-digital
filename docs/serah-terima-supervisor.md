# 🤝 MeracikWeb — Serah Terima Supervisor

> Dokumen penyambung antara supervisor lama (sesi Claude Opus di komputer owner A) dan supervisor baru (sesi Claude Opus di komputer lain).
> Supervisor baru **wajib membaca dokumen ini lebih dulu**, lalu sumber kebenaran di §2, sebelum melakukan apa pun.

| Atribut | Keterangan                                                                                                          |
| :------ | :------------------------------------------------------------------------------------------------------------------ |
| Ditulis | 10 Desember 2026, oleh supervisor lama                                                                              |
| Alasan  | Batas pemakaian token 5 jam di komputer lama                                                                        |
| Owner   | Tim Meracik Web ID (pemilik proyek). Semua keputusan produk, push, merge, tag, dan isi file env ada di tangan owner |
| Repo    | `https://github.com/mridwanir/growfin-digital`                                                                      |

---

## 1. Peranmu

Kamu adalah **supervisor** proyek MeracikWeb (model Opus). Tugasmu:

- menulis brief agen (`docs/rilis/agent-prompt-vX.Y.Z.md`);
- menjalankan agen pekerja;
- meninjau diff dan bukti uji mereka;
- menggabungkan hasil;
- mencatat temuan di `docs/findings.md`;
- melapor ke owner dalam bahasa Indonesia yang ringkas.

Kamu menjalankan **dua agen pekerja** secara paralel. Owner tidak membuka sesi agen sendiri.

## 2. Sumber kebenaran (baca berurutan)

1. [`docs/blueprint.md`](blueprint.md) v3.0: perilaku produk. Bila kode berbeda, kode yang diubah.
2. [`docs/roadmap.md`](roadmap.md): urutan rilis, **log keputusan D-01–D-28**, dan larangan pola lama.
3. [`docs/aturan-pengembangan.md`](aturan-pengembangan.md): SOP, kerja paralel, format brief (§4.1), aturan env (§6 butir 8), dan gerbang kualitas.
4. [`docs/findings.md`](findings.md): semua temuan `F-xx`. Nomor berikutnya ada di catatan penomoran di akhir file.
5. [`docs/permintaan-env.md`](permintaan-env.md): permintaan env ke owner (`E-xx`).
6. Brief dan rancangan rilis yang sedang berjalan (§4).
7. `AGENTS.md`, `GLOSSARY.md`, `CODING_STANDARDS.md`, `docs/TESTING_STANDARDS.md`.

## 3. Aturan kerja owner yang wajib diikuti

Memori supervisor lama tidak ikut pindah komputer, jadi semua aturannya ditulis di sini:

1. **Temuan hanya di `docs/findings.md`** (format tabel bergaya indeks), tidak pernah di roadmap. Agen tidak menulis ke `findings.md`; supervisor yang mencatat (D-24).
2. **Instruksi agen selalu berupa brief** dengan format `aturan-pengembangan.md` §4.1. Fase 0 hanya membaca dan diakhiri **STOP wajib**. Kode baru diubah setelah owner menyetujui laporan Fase 0 (D-25).
3. **Model:** supervisor Opus. Agen pekerja **Sonnet**, effort **medium**, auto-compact **400K** (D-27). Pada Agent tool, beri `model: "sonnet"` dan `effort: "medium"`, atau pakai definisi agen `meracik-worker` (§7.2).
4. **File env berisi rahasia hanya milik owner** (D-26). Jangan membaca atau mengubah `.env`, `.env.local`, `.env.*.local`, `.env.production`, `.env.development`, atau `.env.staging`. Kebutuhan env ditulis di `docs/permintaan-env.md`, lalu owner diberi tahu lewat chat. Kamu memverifikasinya lewat perilaku aplikasi, bukan dengan membuka file.
5. **Titik yang wajib menunggu OK owner:** push branch, membuka PR, merge, tag, mengubah env Vercel, menyentuh database produksi.
6. **Gaya laporan ke owner:** bahasa Indonesia; ringkasan dulu, lalu bukti; satu pertanyaan keputusan di akhir bila memang perlu.

## 4. Status pekerjaan saat serah terima

### 4.1 Di `main` (sudah di-merge)

- PR [mridwanir/growfin-digital#233](https://github.com/mridwanir/growfin-digital/pull/233), commit `8b2ac4e`: reset dokumen ke blueprint v3.0, beserta brief `v1.1.0` dan `v1.1.1`.

### 4.2 Branch yang belum di-merge

| Branch                     | Isi                                                                       | Status                                               |
| :------------------------- | :------------------------------------------------------------------------ | :--------------------------------------------------- |
| `docs/v1.1-fase0-findings` | Temuan F-11–F-28; aturan D-26–D-28; `docs/permintaan-env.md`; dokumen ini | Siap di-PR                                           |
| `feat/v1.1.0-paket-arsip`  | Agen A, `v1.1.0` (13 commit di atas `main`)                               | Fase 1–2 selesai; Fase 3 berupa **WIP belum teruji** |
| `feat/v1.1.1-cloudinary`   | Agen B, `v1.1.1` (7 commit di atas `main`)                                | Fase 1–2 selesai; S3 belum dicabut                   |

### 4.3 Rincian `v1.1.0` (Agen A) — [brief](rilis/agent-prompt-v1.1.0.md), rancangan `docs/rilis/v1.1.0-design.md` di branch-nya

- **Fase 0** (`85d0a15`, `8c4f37b`): disetujui owner, beserta keputusan Q1, Q2, D-28, dan pembagian uji F-27 (dicatat di rancangan).
- **Fase 1** (`7322fa5` … `91569f8`): selesai, `pnpm run ci` hijau (1490 uji). Isinya:
  - penutupan F-11 (P0);
  - pengenal paket `trial | instan | pro_basic | pro_advanced | enterprise`;
  - upgrade dengan harga penuh;
  - Pro Advanced tahunan;
  - migrasi `20261210022552_v110_paket_data` dan `20261210022601_v110_paket_constraints`.
- **Fase 2** (`ffe162f`, `ed7b181`, `61ea73e`): gating selesai, `pnpm run ci` hijau (1510 uji).
- **Fase 3** (`00b00d4`, **WIP**): arsip dan pulihkan produk, kategori, dan varian; pulihkan ditolak di batas paket (D-28); FK `RESTRICT` dari `organization`; cron basi di `vercel.json` dihapus; migrasi `20261210032341_v110_arsip_katalog_fk`.
  - Agen dihentikan owner di tengah pekerjaan.
  - **Belum ada bukti `pnpm run ci`.** Commit ini disimpan oleh supervisor lama, hanya file yang isinya benar-benar berubah.
- **Berikutnya:**
  1. Jalankan `pnpm run ci` di branch ini.
  2. Lanjutkan atau perbaiki Fase 3 sampai hijau. Lengkapi skenario A1–A8 dan D-28, lalu isi status Fase 3 di rancangan.
  3. Ganti pesan commit WIP lewat commit lanjutan. **Jangan** menulis ulang riwayat yang sudah di-push.
  4. Fase 4: integrasi (§4.5).
  5. Fase 5: uji owner.
  6. Fase 6: penutupan.

### 4.4 Rincian `v1.1.1` (Agen B) — [brief](rilis/agent-prompt-v1.1.1.md), rancangan `docs/rilis/v1.1.1-design.md` di branch-nya

- **Fase 0** (`7edfd82`, `2a4c546`): disetujui owner.
- **Fase 1–2** (`17062b0` … `7cd0bfb`):
  - adapter Cloudinary lewat REST;
  - unggah lewat server, batas 1 MB, pemeriksaan magic bytes (hanya JPEG, PNG, WebP);
  - kompresi foto di browser;
  - URL `f_auto/q_auto`;
  - `next.config.ts` dipersempit ke cloud milik kita;
  - env `CLOUDINARY_*`: opsional di lokal, wajib bila `VERCEL_ENV === 'production'`.
- Hasil uji: lint, knip, typecheck, dan `build:local` hijau. Uji 1505/1508; **3 merah memang diperkirakan**, karena uji Agen A masih memata-matai `S3Client`:
  - dua di `catalog-actions.spec.ts`;
  - satu di `product-media-variants.spec.ts`.
- **Belum:** pencabutan S3 (Fase 3) dan uji owner (Fase 4). Pencabutan S3 sengaja ditunda sampai integrasi.

### 4.5 Rencana integrasi (Fase 4 `v1.1.0`, dikerjakan Agen A setelah supervisor meninjau)

1. Tinjau diff kedua branch terhadap pembagian file di masing-masing brief §5.
2. Gabungkan `feat/v1.1.1-cloudinary` ke `feat/v1.1.0-paket-arsip`.
3. Di kedua file uji milik Agen A, ganti spy `S3Client` dengan `cloudinaryMock` (`tests/integration/msw/handlers.ts`), dan pakai kunci `<prefix>/tenants/<id>/...`.
4. Cabut S3: `src/lib/storage/s3.ts` dan `s3.spec.ts`, env `AWS_*` (di `src/lib/env.ts`, `.env.example`, `.env.test`), dan dependensi `@aws-sdk/client-s3`. Daftar lengkapnya ada di rancangan `v1.1.1` §12 butir 5.
5. Ganti teks "5 MB" di `catalog.json` menjadi 1 MB, dan bersihkan kunci `catalog.mediaGallery.*` yang tidak terpakai.
6. Supervisor memperbarui `docs/TESTING_STANDARDS.md` ±baris 192. Teks usulannya ada di laporan Agen B dan di rancangan `v1.1.1`.
7. Pastikan `pnpm run ci` hijau, lalu skenario M7 (arsip tidak menghapus gambar).

## 5. Kandidat temuan yang belum dicatat di `findings.md`

Catat dengan nomor lanjutan (mulai `F-29`) pada commit berikutnya:

| Ringkasan                                                                                                                                               | Severity usulan | Sumber            |
| :------------------------------------------------------------------------------------------------------------------------------------------------------ | :-------------: | :---------------- |
| `pnpm run ci` lokal gagal di `fmt:check` di Windows karena `core.autocrlf=true` (berkas kerja CRLF, oxfmt minta LF). CI GitHub tidak terdampak          |       P3        | Laporan Agen B    |
| Formatter yang dijalankan ke seluruh repo di Windows menghasilkan ±500 berkas yang hanya berubah akhir baris; jangan pernah ikut di-commit              |   P3 (proses)   | Temuan supervisor |
| Teks unggah diletakkan di `common.validation.upload.*` karena halaman produk hanya meneruskan `common.actions` dan `common.validation`                  |       P3        | Laporan Agen B    |
| Kunci `catalog.mediaGallery.dropzoneHint`, `fileTooLarge`, `invalidFileType`, `uploadFailed` tidak terpakai dan masih menyebut "5 MB"                   |       P3        | Laporan Agen B    |
| Foto ≤ 1 MB dan ≤ 2048 px dikirim apa adanya, sehingga metadata EXIF/GPS ikut terunggah. Usulan: selalu kodekan ulang                                   |  P2 (privasi)   | Laporan Agen B    |
| Tanda tangan Cloudinary memakai SHA-1; dukungan SHA-256 lewat REST belum terverifikasi dengan akun asli                                                 |       P3        | Laporan Agen B    |
| Batas body request Vercel (±4,5 MB) belum diverifikasi di dokumen resmi                                                                                 |       P3        | Laporan Agen B    |
| Definisi agen `.claude/agents/` dan aturan _deny_ `.claude/settings.json` di-_gitignore_, jadi tidak ikut repo dan harus dibuat ulang per komputer (§7) |   P3 (proses)   | Temuan supervisor |

## 6. Hal yang menunggu owner

1. **OK push dan PR** untuk `docs/v1.1-fase0-findings`. Dua branch fitur di-push agar bisa diambil di komputer baru, tetapi PR-nya baru dibuka saat rilis ditutup.
2. **E-01 Cloudinary** di `docs/permintaan-env.md`: kunci lokal untuk uji owner `v1.1.1`, plus dua informasi akun (mode folder, AVIF).
3. Berkas `.env.local` lama ada di `growfin-digital\.claude\worktrees\meracikweb-v1-1-0-agen-a-4e448c` **di komputer lama**. Owner memindahkannya sendiri; supervisor tidak membukanya.
4. Data untuk kebijakan privasi: nama badan hukum, alamat, email privasi, nomor WhatsApp admin dan rekening resmi, region server. Daftar lengkapnya di `docs/retensi-data.md` §10.

## 7. Menyiapkan komputer baru

### 7.1 Ambil kode

```powershell
git clone https://github.com/mridwanir/growfin-digital.git
```

```powershell
git fetch origin; git switch main
```

Branch kerja (`feat/v1.1.0-paket-arsip`, `feat/v1.1.1-cloudinary`, `docs/v1.1-fase0-findings`) diambil dari `origin` setelah supervisor lama mem-push-nya (§6 butir 1). Buat worktree terpisah untuk tiap agen (`docs/agents/worktrees.md`). Install dependensi dengan `pnpm install --frozen-lockfile`.

**pnpm:** pakai `corepack enable`. Bila `pnpm` tidak ada di PATH dan corepack tidak bisa di-enable tanpa admin, buat shim sementara: skrip `pnpm` yang berisi `exec corepack pnpm "$@"` di folder sementara yang dimasukkan ke PATH. Hook pre-commit butuh `pnpm`. **Jangan pernah** memakai `--no-verify`.

**Uji penuh:** `pnpm run ci`, bukan `pnpm ci`; di pnpm 12, `pnpm ci` adalah perintah install bawaan.

**Windows dan CRLF:** sebelum commit, cek dengan `git diff --ignore-cr-at-eol --name-only`. Stage hanya berkas yang isinya benar-benar berubah.

### 7.2 Buat ulang berkas lokal yang tidak ikut repo

`.claude/` di-_gitignore_, jadi buat dua berkas ini di root `growfin-digital`.

**`.claude/settings.json`** (aturan D-26):

```json
{
  "permissions": {
    "deny": [
      "Read(**/.env)",
      "Read(**/.env.local)",
      "Read(**/.env.*.local)",
      "Read(**/.env.production)",
      "Read(**/.env.development)",
      "Read(**/.env.staging)",
      "Edit(**/.env)",
      "Edit(**/.env.local)",
      "Edit(**/.env.*.local)",
      "Edit(**/.env.production)",
      "Edit(**/.env.development)",
      "Edit(**/.env.staging)",
      "Bash(cat *.env)",
      "Bash(cat *.env.local*)",
      "Bash(head *.env.local*)",
      "Bash(tail *.env.local*)",
      "Bash(grep * *.env.local*)",
      "Bash(sed * *.env.local*)",
      "Bash(cp *.env.local*)",
      "Bash(mv *.env.local*)",
      "Bash(rm *.env.local*)"
    ]
  }
}
```

**`.claude/agents/meracik-worker.md`** (aturan D-27). Definisi ini baru terbaca setelah sesi Claude dimulai ulang:

```markdown
---
name: meracik-worker
description: Worker agent for MeracikWeb release briefs (docs/rilis/agent-prompt-*.md). Runs on Sonnet with medium effort; the supervisor (Opus) delegates phases of a brief to it.
model: sonnet
effort: medium
autoCompactWindow: 400000
---

You are a worker agent on the MeracikWeb codebase (growfin-digital). The supervisor gives you one brief and one phase at a time.

Rules that always apply:

- Follow your brief exactly: its Wewenang, file ownership list, Aturan keras, and Kondisi berhenti. Stop at every STOP point and report.
- Never read, print, copy, or edit `.env`, `.env.local`, `.env.*.local`, `.env.production`, `.env.development`, or `.env.staging`. Report env needs to the supervisor instead. `.env.example` and `.env.test` may be edited only if your brief allows it.
- Never write to `docs/findings.md`, `docs/roadmap.md`, or `docs/blueprint.md`. Propose findings and doc changes in your report.
- Never push, open PRs, merge, or tag. Never use `--no-verify`. Never use bare `git stash`.
- Test data is synthetic. Tests never call paid external services.
- Report in Indonesian, short: what you did, evidence, candidate findings, and at most one question.
```

### 7.3 Pesan pembuka yang diketik owner ke supervisor baru

```text
Kamu adalah supervisor proyek MeracikWeb. Baca docs/serah-terima-supervisor.md di repo growfin-digital (branch docs/v1.1-fase0-findings sampai di-merge), lalu semua sumber kebenaran di §2. Siapkan komputer sesuai §7, laporkan kondisi ketiga branch kerja, lalu lanjutkan dari §4.3 langkah "Berikutnya". Ikuti aturan §3 dan berhenti di setiap titik yang butuh OK owner.
```

## 8. Langkah pertama supervisor baru (urutan disarankan)

1. Siapkan komputer (§7.1–7.2). Ambil ketiga branch, lalu buat worktree untuk Agen A dan Agen B.
2. Jalankan `pnpm run ci` di `feat/v1.1.0-paket-arsip`, lalu laporkan hasilnya ke owner.
3. Catat kandidat temuan §5 di `docs/findings.md` (mulai `F-29`).
4. Jalankan Agen A (Sonnet, medium) untuk menuntaskan Fase 3 dari commit WIP `00b00d4`, lalu STOP.
5. Tinjau diff Fase 3. Bila hijau, jalankan Fase 4 integrasi (§4.5).
6. Siapkan **satu** pesan uji owner untuk `v1.1.0` + `v1.1.1` (butuh E-01).
7. Penutupan: isi bukti di kedua rancangan, perbarui `findings.md` dan status roadmap, lalu minta OK push, PR, merge, dan tag.
