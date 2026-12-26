"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { UploadPersonaDialog } from "@/components/upload-dialog";
import { Waveform } from "@/components/waveform";
import { ThemeToggle } from "@/components/theme-toggle";
import { computePeaks, type WaveInfo } from "@/lib/audio";
import {
  apiBase,
  avatarUrl,
  deletePersona,
  fetchHealth,
  fetchPersonas,
  generateSpeech,
  type Health,
  type Persona,
} from "@/lib/api";

const MAX_CHARS = 1000;
const spring = { type: "spring", stiffness: 420, damping: 30 } as const;

function PersonaAvatar({ persona, size }: { persona: Persona; size: number }) {
  const [failed, setFailed] = useState(false);
  const src = avatarUrl(persona);
  const style = { width: size, height: size };
  if (!src || failed) {
    return (
      <span
        style={style}
        className="flex shrink-0 items-center justify-center rounded-full bg-accent font-serif text-lg text-accent-foreground"
        aria-hidden
      >
        {persona.name.charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={`Foto ${persona.name}`}
      style={style}
      onError={() => setFailed(true)}
      className="shrink-0 rounded-full object-cover"
    />
  );
}

export default function Home() {
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [loadingPersonas, setLoadingPersonas] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [personaId, setPersonaId] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [model, setModel] = useState("s3-pro");
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [wave, setWave] = useState<WaveInfo | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rate, setRate] = useState(1);
  const [resultPersona, setResultPersona] = useState<Persona | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const persona = personas.find((p) => p.id === personaId) ?? null;

  const loadPersonas = useCallback(async (signal?: AbortSignal) => {
    setListError(null);
    try {
      const list = await fetchPersonas(signal);
      setPersonas(list);
      setPersonaId((cur) => (cur && list.some((p) => p.id === cur) ? cur : list[0]?.id ?? null));
    } catch (e) {
      if ((e as Error).name !== "AbortError") setListError(e instanceof Error ? e.message : "Gagal memuat persona.");
    } finally {
      setLoadingPersonas(false);
    }
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    const refreshHealth = () => fetchHealth(ctrl.signal)
      .then((h) => {
        setHealth(h);
        setHealthError(false);
      })
      .catch((e) => {
        if ((e as Error).name !== "AbortError") setHealthError(true);
      });
    void refreshHealth();
    const healthTimer = window.setInterval(() => void refreshHealth(), 5000);
    const timer = setTimeout(() => void loadPersonas(ctrl.signal), 0);
    return () => {
      window.clearInterval(healthTimer);
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [loadPersonas]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, [rate, audioUrl]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [audioUrl]);

  const setAudio = useCallback(async (blob: Blob) => {
    const info = await computePeaks(blob, 80).catch(() => null);
    setAudioUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(blob);
    });
    setWave(info);
    setProgress(0);
    setDuration(0);
  }, []);

  async function generate() {
    if (!persona || !text.trim() || status === "loading") return;
    setStatus("loading");
    setError(null);
    try {
      const blob = await generateSpeech(persona.id, text, model);
      await setAudio(blob);
      setResultPersona(persona);
      setStatus("done");
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Gagal membuat suara.");
    }
  }

  async function removePersona(p: Persona) {
    if (!window.confirm(`Hapus persona "${p.name}" beserta sample suaranya? Tindakan ini tidak bisa dibatalkan.`)) return;
    try {
      await deletePersona(p.id);
      setPersonas((list) => {
        const next = list.filter((x) => x.id !== p.id);
        setPersonaId((cur) => (cur === p.id ? next[0]?.id ?? null : cur));
        return next;
      });
      setToast(`Persona "${p.name}" dihapus.`);
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Gagal menghapus persona.");
    }
  }

  function togglePlay() {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) void a.play();
    else a.pause();
  }

  function seek(ratio: number) {
    const a = audioRef.current;
    if (!a || !isFinite(a.duration)) return;
    a.currentTime = ratio * a.duration;
  }

  function download() {
    if (!audioUrl || !resultPersona) return;
    const link = document.createElement("a");
    link.href = audioUrl;
    link.download = `voice-memory-${resultPersona.id}-${Date.now()}.wav`;
    link.click();
  }

  function formatTime(s: number) {
    if (!isFinite(s)) return "00:00";
    const m = Math.floor(s / 60).toString().padStart(2, "0");
    const sec = Math.floor(s % 60).toString().padStart(2, "0");
    return `${m}:${sec}`;
  }

  const backendOnline = !!health && !healthError;
  const providerConfigured = !!health?.providerConfigured;
  const canGenerate = backendOnline && providerConfigured;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a
        href="#konten"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-[var(--radius)] focus:border focus:border-border focus:bg-card focus:px-4 focus:py-2 focus:text-sm focus:text-foreground"
      >
        Lewati ke konten utama
      </a>
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-5 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="Voice Memory" className="h-9 w-auto" />
            <span className="font-serif text-xl">Voice Memory</span>
          </div>
          <div className="flex items-center gap-2">
            <span role="status" aria-live="polite" aria-atomic="true" className="flex items-center gap-2 rounded-[var(--radius)] border border-border bg-card px-3 py-2 text-xs text-foreground sm:py-1.5">
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
                <span
                  className={`absolute inline-flex h-full w-full rounded-full ${
                    providerConfigured ? "animate-ping bg-primary/60" : "bg-transparent"
                  }`}
                />
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    healthError ? "bg-destructive" : backendOnline ? "bg-primary" : "bg-muted-foreground"
                  }`}
                />
              </span>
              {healthError
                ? "Backend tidak aktif"
                : !backendOnline
                  ? "Memeriksa backend…"
                  : providerConfigured
                    ? "Fish Audio siap"
                    : "Backend aktif, Fish Audio belum dikonfigurasi"}
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="konten" className="mx-auto max-w-4xl space-y-10 px-5 py-10 sm:px-6 sm:py-12">
        <section>
          <h1 className="font-serif text-4xl leading-[1.1] sm:text-5xl">Kenangan suara keluarga, selalu terdengar.</h1>
          <p className="mt-4 max-w-xl text-lg text-muted-foreground">
            Simpan suara orang tersayang dari satu rekaman, lalu biarkan mereka membacakan kalimat baru.
          </p>
        </section>

        {healthError && (
          <div role="alert" className="rounded-[var(--radius)] border border-destructive/40 bg-card p-4 text-sm">
            Tidak bisa terhubung ke backend di <span className="font-mono">{apiBase()}</span>. Jalankan server FastAPI
            lalu muat ulang halaman.
          </div>
        )}
        {backendOnline && !providerConfigured && (
          <div role="status" className="rounded-[var(--radius)] border border-border bg-card p-4 text-sm">
            Fish Audio belum dikonfigurasi. Isi `VM_FISH_BASE_URL` dan `VM_FISH_API_KEY` di `backend/.env`, lalu restart backend.
          </div>
        )}
        {backendOnline && (
          <p className="text-xs text-muted-foreground">
            Integrasi ini mengirim teks ke provider. Sample suara persona tetap lokal dan belum dipakai untuk cloning;
            voice provider diatur lewat `VM_FISH_VOICE`.
          </p>
        )}

        <section aria-labelledby="persona-title" className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <h2 id="persona-title" className="font-serif text-2xl">
              Persona
            </h2>
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="min-h-11 rounded-[var(--radius)] border border-border bg-card px-3 py-2 text-sm hover:bg-muted"
            >
              Tambah persona
            </button>
          </div>

          {loadingPersonas ? (
            <div aria-busy="true">
              <span className="sr-only">Memuat persona…</span>
              <ul className="grid gap-3 sm:grid-cols-2" aria-hidden>
                {[0, 1].map((i) => (
                  <li
                    key={i}
                    className="flex items-center gap-4 rounded-[var(--radius)] border border-border bg-card p-4"
                  >
                    <span className="h-14 w-14 shrink-0 animate-pulse rounded-full bg-muted" />
                    <span className="space-y-2">
                      <span className="block h-4 w-32 animate-pulse rounded bg-muted" />
                      <span className="block h-3 w-24 animate-pulse rounded bg-muted" />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : listError ? (
            <p role="alert" className="text-sm text-destructive">
              {listError}
            </p>
          ) : personas.length === 0 ? (
            <div className="rounded-[var(--radius)] border border-dashed border-border bg-card p-8 text-center">
              <p className="font-serif text-xl">Belum ada persona</p>
              <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                Tambahkan satu persona dengan sample suara .wav sepanjang 20–60 detik. Foto bersifat opsional.
              </p>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="mt-5 rounded-[var(--radius)] bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
              >
                Tambah persona
              </button>
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {personas.map((p) => {
                const active = p.id === personaId;
                return (
                  <li key={p.id}>
                    <motion.button
                      type="button"
                      onClick={() => setPersonaId(p.id)}
                      whileTap={{ scale: 0.98 }}
                      transition={spring}
                      aria-pressed={active}
                      className={`relative flex w-full items-center gap-4 rounded-[var(--radius)] border bg-card p-4 text-left transition-colors ${
                        active ? "border-primary ring-1 ring-primary" : "border-border hover:border-primary/60"
                    }`}
                    >
                      <PersonaAvatar persona={p} size={56} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">
                          {p.name}, {p.age} thn
                        </span>
                        <span className="block font-mono text-xs text-muted-foreground">
                          Sample {p.referenceSeconds} dtk
                        </span>
                        {p.notes && <span className="mt-1 block truncate text-sm text-muted-foreground">{p.notes}</span>}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                          active ? "border-primary bg-primary text-foreground" : "border-border text-transparent"
                        }`}
                      >
                        <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="m3 8 3.2 3.2L13 4.5" />
                        </svg>
                      </span>
                    </motion.button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {persona && (
          <section aria-labelledby="teks-title" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              <h2 id="teks-title" className="font-serif text-2xl">
                Teks
              </h2>
              <button
                type="button"
                onClick={() => removePersona(persona)}
                className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-4 hover:text-destructive hover:underline"
              >
                Hapus persona ini
              </button>
            </div>
            <label htmlFor="teks" className="block text-sm font-medium">
              Teks untuk dibacakan
            </label>
            <textarea
              id="teks"
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, MAX_CHARS))}
              rows={5}
              placeholder="Tulis kalimat yang ingin dibacakan dengan suara persona ini…"
              aria-describedby="teks-hint"
              className="field w-full resize-y p-4 text-base leading-relaxed"
            />
            <p id="teks-hint" className="text-xs text-muted-foreground">
              {text.length} / {MAX_CHARS} karakter · Bahasa Indonesia
            </p>
            <label htmlFor="fish-model" className="block text-sm font-medium">Model Fish Audio</label>
            <select
              id="fish-model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="field min-h-11 w-full px-3"
            >
              <option value="s3-pro">Fish Audio S3 Pro</option>
              <option value="s2.1-pro">Fish Audio S2.1 Pro</option>
            </select>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-xs text-muted-foreground">
                {text.length} / {MAX_CHARS} karakter · Bahasa Indonesia
              </span>
              <motion.button
                type="button"
                onClick={generate}
                disabled={!text.trim() || status === "loading" || !canGenerate}
                whileTap={{ scale: 0.97 }}
                transition={spring}
                className="min-h-11 rounded-[var(--radius)] bg-primary px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {status === "loading" ? "Menghasilkan…" : `Generate suara ${persona.name}`}
              </motion.button>
            </div>
            <p className="text-xs text-muted-foreground">
              Generate mengirim teks ke Fish Audio. Permintaan dapat memakai saldo akun penyedia.
            </p>
          </section>
        )}

        <section aria-labelledby="hasil-title" className="space-y-3">
          <h2 id="hasil-title" className="font-serif text-2xl">
            Hasil
          </h2>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <AnimatePresence mode="wait">
            {status === "loading" && (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                role="status"
                aria-label="Sedang membuat suara"
                className="flex h-20 items-center rounded-[var(--radius)] border border-border bg-card px-5"
              >
                <Waveform peaks={Array.from({ length: 80 }, () => 0.5)} progress={0} loading />
              </motion.div>
            )}

            {status === "done" && audioUrl && resultPersona && (
              <motion.div
                key="result"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={spring}
                className="rounded-[var(--radius)] border border-border bg-card p-5"
              >
                <div className="mb-4 flex items-center justify-between gap-3">
              <span className="text-sm font-medium">Hasil Fish Audio · {resultPersona.name}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {formatTime(progress * duration)} / {formatTime(duration)}
                  </span>
                </div>
                <audio
                  ref={audioRef}
                  src={audioUrl}
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                  onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime / (e.currentTarget.duration || 1))}
                  onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
                  className="hidden"
                />
                <div className="flex items-center gap-4">
                  <motion.button
                    type="button"
                    onClick={togglePlay}
                    whileTap={{ scale: 0.92 }}
                    transition={spring}
                    aria-label={playing ? "Jeda" : "Putar"}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
                  >
                    {playing ? (
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
                        <rect x="6" y="5" width="4" height="14" rx="1" />
                        <rect x="14" y="5" width="4" height="14" rx="1" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" className="h-4 w-4 translate-x-px" fill="currentColor" aria-hidden>
                        <path d="M7 5v14l12-7z" />
                      </svg>
                    )}
                  </motion.button>
                  {wave ? (
                    <Waveform peaks={wave.peaks} progress={progress} onSeek={seek} />
                  ) : (
                    <div className="h-1.5 flex-1 rounded-full bg-muted" />
                  )}
                </div>
                <div className="mt-4 flex justify-end gap-2">
                  <motion.button
                    type="button"
                    onClick={() => setRate((r) => (r >= 1.5 ? 0.75 : +(r + 0.25).toFixed(2)))}
                    whileTap={{ scale: 0.94 }}
                    transition={spring}
                    aria-label="Kecepatan putar, klik untuk mengubah"
                    className="min-h-11 rounded-[var(--radius)] border border-border px-3 py-2 font-mono text-xs tabular-nums hover:bg-muted"
                  >
                    {rate.toFixed(2)}×
                  </motion.button>
                  <motion.button
                    type="button"
                    onClick={download}
                    whileTap={{ scale: 0.94 }}
                    transition={spring}
                    className="min-h-11 rounded-[var(--radius)] border border-border px-4 py-2 text-sm hover:bg-muted"
                  >
                    Unduh .wav
                  </motion.button>
                </div>
              </motion.div>
            )}

            {status !== "loading" && status !== "done" && (
              <motion.p
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="rounded-[var(--radius)] border border-dashed border-border p-5 text-sm text-muted-foreground"
              >
                Pilih persona, tulis kalimat, lalu buat suara. Hasil audio akan muncul di sini.
              </motion.p>
            )}
          </AnimatePresence>
        </section>
      </main>

      <UploadPersonaDialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onCreated={(p) => {
          setPersonas((list) => [...list, p]);
          setPersonaId(p.id);
          setUploadOpen(false);
          setToast(`Persona "${p.name}" disimpan.`);
        }}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            key="toast"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={spring}
            role="status"
            className="fixed left-1/2 top-20 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-[var(--radius)] border border-border bg-card px-4 py-3 text-sm shadow-lg"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
