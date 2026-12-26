# PRD - Voice Memory (TTS Suara Keluarga)

23 Desember 2026 · **Personal Taste v3**

Dokumen ini merangkum rencana produk untuk aplikasi text-to-speech voice cloning, dimulai dari suara nenek sebagai kenangan, dengan kemungkinan ekspansi ke voice changer real-time di masa depan.

## Latar Belakang & Tujuan

Selama kuliah, penulis tinggal berdua dengan nenek (usia 70 tahun) sementara orang tua tinggal jauh. Project ini lahir dari keinginan menyimpan suara nenek sebagai kenangan yang bisa "dipanggil" kapan pun, bukan sekadar rekaman statis, melainkan suara yang bisa membacakan teks apa pun yang diketik di kemudian hari.

Tujuan utama:
- Menyimpan karakteristik suara orang-orang terdekat (nenek, dan berpotensi anggota keluarga lain) secara digital.
- Membuat suara tersebut bisa "berbicara" lewat teks baru, kapan pun dibutuhkan, tanpa batas waktu.
- Membangun fondasi teknis yang nantinya bisa diperluas ke fitur voice changer real-time (fase berikutnya, di luar scope MVP ini).

## Target Pengguna & Use Case

**Target pengguna utama:** penulis sendiri, untuk kebutuhan personal (bukan produk komersial di tahap awal). Berpotensi diperluas ke orang lain yang ingin menyimpan suara anggota keluarga sebagai kenangan.

**Use case utama:**
1. Ketik teks bebas (misal: "Halo, apa kabar hari ini?") → pilih persona "Nenek" → dengar teks tersebut dibacakan dengan suara nenek.
2. Simpan beberapa persona berbeda (nenek, penulis sendiri, adik) dalam satu sistem, dipilih lewat kartu interaktif di halaman web.
3. (Opsional, fase lanjut) Rekam suara sendiri secara singkat di web, konversi ke suara persona lain, dengar hasilnya langsung di browser (non real-time, sebagai demo).

## Scope Fitur

| Fitur | MVP (Fase 1) | Nanti (Fase 2+) |
| --- | --- | --- |
| Text-to-Speech dengan voice cloning | Ya | — |
| Pilih persona (nenek, kamu, adik, dll) | Ya | Tambah persona baru lewat UI |
| Audio player hasil generate | Ya | Visualisasi gelombang suara |
| Tema kustom (Sage Garden Light & Dark) | Ya | — |
| Animasi ikon & interaksi UI | Ya | — |
| Animasi karakter / avatar interaktif | Dasar (CSS/SVG) | Penuh (Rive / Lottie) |
| Simpan histori teks yang pernah digenerate | Tidak | Ya |
| Voice changer real-time (untuk WhatsApp call) | Tidak | Ya, sebagai aplikasi desktop terpisah |
| Demo voice changer non real-time di web (rekam → dengar hasil) | Tidak | Ya |
| Hosting publik (Vercel + backend cloud) | Tidak, jalan lokal dulu | Ya, setelah MVP teruji |

Fase 1 (MVP) difokuskan murni pada Text-to-Speech, dijalankan lokal, sebelum melangkah ke fitur yang lebih kompleks.

## Desain UI/UX, Tema & Animasi (Personal Taste v3)

Desain mengusung pendekatan minimalis bersih, fungsional, bebas dari ornamen generik (*non-AI slop*), namun tetap terasa hidup dan personal lewat *micro-interaction* bergaya *tactile* (referensi: Family.co).

### 1. Tema Warna: Sage Garden (`@serafimcloud`)
Menggunakan token warna CSS berikut untuk mode terang (*light*) dan gelap (*dark*), dengan sudut membulat tajam-halus (`--radius: 0.35rem`):

- **Tipografi:**
  - Sans: `Antic`, `ui-sans-serif`, `sans-serif`
  - Serif: `Signifier`, `Georgia`, `serif`
  - Mono: `JetBrains Mono`, `Courier New`, `monospace`

```css
:root {
  --background: #f8f7f4;
  --foreground: #1a1f2e;
  --card: #ffffff;
  --card-foreground: #1a1f2e;
  --primary: #7c9082;
  --primary-foreground: #ffffff;
  --secondary: #ced4bf;
  --secondary-foreground: #1a1f2e;
  --muted: #e8e6e1;
  --muted-foreground: #6b7280;
  --accent: #bfc9bb;
  --accent-foreground: #1a1f2e;
  --border: #e8e6e1;
  --ring: #7c9082;
  --destructive: #c73e3a;
  --radius: 0.35rem;
}

.dark {
  --background: #0a0a0a;
  --foreground: #f5f5f5;
  --card: #121212;
  --card-foreground: #f5f5f5;
  --primary: #7c9082;
  --primary-foreground: #000000;
  --secondary: #1a1a1a;
  --secondary-foreground: #f5f5f5;
  --muted: #1a1a1a;
  --muted-foreground: #a0a0a0;
  --accent: #36443a;
  --accent-foreground: #f5f5f5;
  --border: #2a2a2a;
  --ring: #7c9082;
  --destructive: #ef4444;
}
```

### 2. Animasi Ikon & Interaksi UI
- **Framer Motion (`motion/react`):** Menggunakan fisika *spring* yang responsif untuk:
  - Transisi pemilihan kartu persona (indikator aktif berpindah mulus).
  - Efek tekan (*tap scale*) pada tombol **Generate Suara** dan tombol pemutar audio.
  - Kemunculan kartu hasil audio (*enter/exit transition*).
- **Animated SVG Icons (`lucide-animated` / SVG kustom):** Ikon-ikon kunci (mikrofon, gelombang suara, *play/pause*, *download*, *theme toggle*) bereaksi halus saat di-*hover* atau saat *state* berubah.

### 3. Animasi Karakter & Avatar Persona
- **Fase 1 (Ringan - SVG + CSS/Framer Motion):** Avatar karakter persona memiliki animasi mikro alami—berkedip berkala saat *idle*, sedikit mengangguk/bergoyang lembut saat dipilih, dan animasi mulut/gelombang saat audio sedang diputar (*speaking state*).
- **Fase 2 (Interaktif Penuh - Rive / Lottie):** Menggunakan **Rive** (`@rive-app/react-canvas`) agar karakter/maskot bisa bereaksi secara *real-time* terhadap *state* aplikasi (*idle*, *thinking/loading*, *speaking*) atau mengikuti arah kursor, serta **Lottie** untuk ilustrasi *loading* 2D.

## Arsitektur Teknis

```
Next.js (UI web - Sage Garden Theme)
   │  user ketik teks + pilih persona
   ▼
FastAPI (endpoint /generate)
   │
   ▼
XTTS-v2 (model TTS cloning)
   │  menggunakan sample suara persona terkait
   ▼
Audio (dikirim balik ke web untuk diputar)
```

Sample suara persona (nenek, kamu, adik) disimpan lokal dan dijadikan referensi oleh XTTS-v2 saat generate.

## Tech Stack

| Layer | Teknologi |
| --- | --- |
| Framework frontend | Next.js (App Router) |
| Library UI | React |
| Bahasa frontend | TypeScript |
| Styling | Tailwind CSS (CSS Variables Sage Garden) |
| Komponen UI | daisyUI |
| Animasi UI & Ikon | Framer Motion + Animated SVG Icons |
| Animasi Karakter | SVG/CSS (MVP), Rive / Lottie (Fase 2) |
| Visualisasi audio (opsional) | WaveSurfer.js |
| Bahasa backend | Python |
| Framework backend | FastAPI |
| Model AI | Coqui XTTS-v2 (text-to-speech voice cloning) |
| Version control | Git + GitHub |
| Hosting frontend (nanti) | Vercel |
| Hosting backend (nanti) | Cloud GPU (Runpod/Modal/HuggingFace Endpoint) — belum diprioritaskan di MVP |

## User Flow Halaman Web

1. User membuka halaman web (satu halaman/single page) dengan tema Sage Garden (bisa beralih antara mode terang & gelap).
2. User memilih persona dari kartu (misal: Nenek, Saya, Adik), masing-masing dengan avatar karakter yang bereaksi saat dipilih.
3. User mengetik teks bebas di textarea.
4. User menekan tombol "Generate Suara".
5. Tampil loading state (animasi gelombang suara) selama request diproses di backend.
6. Setelah selesai, audio player muncul berisi hasil suara, avatar bereaksi saat audio diputar, dan hasil siap didownload dalam format `.wav`.

## Data Suara: Rekam, Durasi & Privasi

**Cara rekam:** hindari merekam percakapan dua arah langsung (sulit dipisahkan). Lebih baik rekam monolog — baca nyaring artikel/buku, atau cerita bebas, dengan suasana tenang dan minim noise latar. Gunakan Audacity untuk merekam dan membersihkan noise.

**Durasi sample:** untuk XTTS-v2 (zero-shot/few-shot voice cloning):
- Minimum teknis: 6-10 detik.
- Rekomendasi: 20-60 detik sample bersih, idealnya beberapa klip dengan variasi intonasi.
- Di atas 1-3 menit total, tidak banyak menambah kualitas untuk kebutuhan MVP ini.

**Penyimpanan:** sample suara disimpan sebagai file `.wav` per persona, di folder lokal terpisah (`dataset/nenek/`, `dataset/kamu/`, dll), dengan backup di minimal dua tempat (laptop + cloud storage).

**Privasi:** file sample suara dan model hasil cloning tidak di-publish ke GitHub. Yang di-publish hanya kode sumber (script, config).

## Milestone & Tahapan Pengerjaan

1. **Kumpulkan sample suara** — rekam suara nenek (dan persona lain) sesegera mungkin, backup aman.
2. **Setup backend Python** — install XTTS-v2, uji coba script sederhana (teks + sample → audio) tanpa API dulu.
3. **Bungkus jadi FastAPI** — buat endpoint `POST /generate` yang menerima teks + persona, mengembalikan file audio.
4. **Setup project Next.js** — inisialisasi dengan TypeScript, Tailwind (tema Sage Garden), daisyUI, dan Framer Motion.
5. **Bangun UI halaman web** — form input teks, kartu persona dengan karakter beranimasi, tombol generate, audio player.
6. **Hubungkan frontend ke backend** — testing end-to-end di lokal.
7. **(Opsional, setelah MVP stabil)** deploy frontend ke Vercel, cari solusi hosting backend yang sesuai.

## Risiko & Batasan

- **Latency/performa:** generate audio butuh beberapa detik, perlu loading state yang jelas di UI agar tidak terasa hang.
- **Kualitas cloning:** hasil TTS tergantung kebersihan sample suara (noise, durasi, variasi intonasi).
- **Hosting backend:** Vercel tidak bisa menjalankan model AI berat, sehingga backend perlu dijalankan terpisah (lokal dulu, cloud GPU nanti).
- **Privasi keluarga:** suara nenek/adik adalah data sensitif — perlu izin dan kehati-hatian soal penyimpanan.
- **Scope creep:** fitur voice changer real-time dan animasi Rive kompleks sengaja ditunda ke fase berikutnya agar MVP TTS bisa selesai dan teruji lebih dulu.