# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router) + TypeScript + Tailwind CSS, backend Python FastAPI. Sudah berjalan, bukan greenfield.

## Users

Penulis sendiri, untuk kebutuhan personal: menyimpan dan memakai kembali suara anggota keluarga (nenek, dirinya sendiri, adik). Situasi: tinggal jauh dari keluarga atau ingin menyimpan suara orang tersayang. Pekerjaannya: mengetik kalimat, memilih persona, lalu mendengarkan dan mengunduh hasilnya.

## Product Purpose

Text-to-speech melalui provider OpenAI-compatible Fish Audio. Pengguna memilih model S3 Pro atau S2.1 Pro, mengetik teks, lalu mendengar dan mengunduh audio. Voice cloning per persona belum terintegrasi: sample persona tetap lokal dan belum dikirim ke provider.

## Positioning

Sample suara dan foto persona tetap lokal. Teks dikirim ke provider pihak ketiga saat pengguna menekan Generate; jangan simpan API key di frontend.

## Operating Context

Dipakai di laptop pribadi, dijalankan lokal (frontend Next.js di port 3000, backend FastAPI di port 8000). Bisa dibuka dari perangkat lain di jaringan lokal yang sama.

## Capabilities and Constraints

- Persona: nama, usia, catatan karakter, sample .wav (6 dtk minimum, 20–60 dtk disarankan, maks 50 MB), dan foto opsional (PNG, JPEG, WebP, maks 5 MB).
- Teks maksimal 1000 karakter, bahasa Indonesia.
- Hasil: pemutar audio, kontrol kecepatan 0.75–1.5x, unduh .wav.
- Sample dan foto disimpan lokal di `backend/dataset/`, tidak di-commit.
- Belum ada: histori teks, voice changer real-time, hosting publik, akun.
- Provider perlu dikonfigurasi di `backend/.env` melalui `VM_FISH_BASE_URL`, `VM_FISH_API_KEY`, dan voice ID. `backend/start.bat` memuatnya saat startup.
- Identifier model dan dukungan Bahasa Indonesia bergantung pada provider; belum diverifikasi melalui pemanggilan API.

## Brand Commitments

Nama: Voice Memory. Logo: `frontend/public/logo.png` (asli dari pengguna, jangan dikompres). Palet Sage Garden (light): background `#f8f7f4`, foreground `#1a1f2e`, primary `#7c9082`, muted `#e8e6e1`, destructive `#c73e3a`, radius 0.35rem. Font: Antic (sans, UI), Signifier (serif, judul), JetBrains Mono (kode dan angka). Mode gelap tidak diminta dan tidak dibuat.

## Evidence on Hand

- Logo asli: `frontend/public/logo.png`.
- Spesifikasi produk: `read.md`.
- Belum ada demo audio, testimonial, atau data pengguna.

## Product Principles

- Suara keluarga adalah data sensitif: simpan lokal, jangan publikasikan.
- Alur utama harus singkat: pilih persona, ketik, generate, dengar, unduh.
- Status backend dan model selalu terlihat, jangan pernah menampilkan audio palsu.

## Accessibility & Inclusion

Pengguna mungkin berusia lanjut atau membuka dari ponsel: teks dan target sentuh harus cukup besar, kontras memenuhi WCAG AA, dan semua kontrol bisa dipakai dengan keyboard.
