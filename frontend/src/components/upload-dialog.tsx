"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { computePeaks, type WaveInfo } from "@/lib/audio";
import { createPersona, type Persona } from "@/lib/api";
import { Waveform } from "@/components/waveform";

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated: (p: Persona) => void;
};

const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"];
const spring = { type: "spring", stiffness: 420, damping: 30 } as const;

export function UploadPersonaDialog({ open, onClose, onCreated }: Props) {
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [notes, setNotes] = useState("");
  const [sample, setSample] = useState<File | null>(null);
  const [wave, setWave] = useState<WaveInfo | null>(null);
  const [avatar, setAvatar] = useState<File | null>(null);
  const avatarPreview = useMemo(() => (avatar ? URL.createObjectURL(avatar) : null), [avatar]);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const sampleInput = useRef<HTMLInputElement>(null);
  const avatarInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (avatarPreview) URL.revokeObjectURL(avatarPreview);
    };
  }, [avatarPreview]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, saving]);

  function reset() {
    setName("");
    setAge("");
    setNotes("");
    setSample(null);
    setWave(null);
    setAvatar(null);
    setError(null);
    setWarning(null);
  }

  function close() {
    if (saving) return;
    reset();
    onClose();
  }

  async function acceptSample(f: File) {
    setError(null);
    setWarning(null);
    setWave(null);
    const isWav = f.name.toLowerCase().endsWith(".wav") || f.type === "audio/wav" || f.type === "audio/x-wav";
    if (!isWav) return setError("Sample suara harus berformat .wav.");
    if (f.size > MAX_AUDIO_BYTES) return setError("Ukuran sample melebihi 50 MB.");
    setBusy(true);
    try {
      const info = await computePeaks(f, 72);
      if (info.duration < 6)
        return setError(`Durasi ${info.duration.toFixed(1)} dtk terlalu pendek (minimal 6 dtk).`);
      if (info.duration < 20 || info.duration > 60)
        setWarning(`Durasi ${info.duration.toFixed(0)} dtk di luar rekomendasi 20–60 dtk. Tetap bisa diproses.`);
      setSample(f);
      setWave(info);
    } catch {
      setError("File tidak bisa dibaca sebagai audio. Coba ekspor ulang sebagai WAV.");
    } finally {
      setBusy(false);
    }
  }

  function acceptAvatar(f: File) {
    setError(null);
    if (!AVATAR_TYPES.includes(f.type)) return setError("Foto harus PNG, JPEG, atau WebP.");
    if (f.size > MAX_AVATAR_BYTES) return setError("Ukuran foto melebihi 5 MB.");
    setAvatar(f);
  }

  async function submit() {
    if (!sample || !name.trim() || !(Number(age) > 0)) return;
    setSaving(true);
    setError(null);
    try {
      const created = await createPersona({
        name: name.trim(),
        age: Number(age),
        notes: notes.trim(),
        sample,
        avatar,
      });
      reset();
      onCreated(created);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan persona.");
    } finally {
      setSaving(false);
    }
  }

  const canSave = !!sample && !!wave && name.trim().length > 0 && Number(age) > 0 && !busy && !saving;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="overlay"
          className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/35 p-0 sm:items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && close()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-title"
            className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-t-[var(--radius)] border border-border bg-card shadow-xl sm:rounded-[var(--radius)]"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={spring}
          >
            <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
              <h2 id="upload-title" className="font-serif text-2xl">
                Tambah persona suara
              </h2>
              <button
                type="button"
                onClick={close}
                disabled={saving}
                className="rounded-[var(--radius)] border border-border px-3 py-1.5 text-sm hover:bg-muted disabled:opacity-50"
              >
                Tutup
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
              <div className="grid grid-cols-[1fr_110px] gap-4">
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium">Nama</span>
                  <input
                    autoFocus
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Mis. Ibu"
                    aria-required="true"
                    aria-invalid={!!error && !name.trim()}
                    aria-describedby={error ? "upload-error" : undefined}
                    className="field"
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium">Usia</span>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    inputMode="numeric"
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="48"
                    aria-required="true"
                    aria-invalid={!!error && !(Number(age) > 0)}
                    aria-describedby={error ? "upload-error" : undefined}
                    className="field"
                  />
                </label>
              </div>

              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Catatan karakter suara</span>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Mis. lembut, tenang, intonasi santai"
                  className="field"
                />
              </label>

              <div className="grid gap-5 sm:grid-cols-[120px_1fr]">
                <div>
                  <span className="mb-1.5 block text-sm font-medium">Foto</span>
                  <input
                    ref={avatarInput}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) acceptAvatar(f);
                      e.target.value = "";
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => avatarInput.current?.click()}
                    className="group relative flex h-[120px] w-full items-center justify-center overflow-hidden rounded-[var(--radius)] border border-dashed border-border bg-background text-center text-xs text-muted-foreground transition-colors hover:border-primary"
                  >
                    {avatarPreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={avatarPreview} alt="Pratinjau foto" className="h-full w-full object-cover" />
                    ) : (
                      <span className="px-2">PNG, JPEG, atau WebP</span>
                    )}
                  </button>
                </div>

                <div>
                  <span className="mb-1.5 block text-sm font-medium">Sample suara (.wav)</span>
                  <input
                    ref={sampleInput}
                    type="file"
                    accept=".wav,audio/wav"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void acceptSample(f);
                      e.target.value = "";
                    }}
                  />
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => sampleInput.current?.click()}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && sampleInput.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) void acceptSample(f);
                    }}
                    className={`flex min-h-[120px] cursor-pointer flex-col justify-center rounded-[var(--radius)] border border-dashed p-4 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      dragOver ? "border-primary bg-accent/30" : "border-border bg-background hover:border-primary"
                    }`}
                  >
                    {busy ? (
                      <p className="text-sm text-muted-foreground">Membaca file audio…</p>
                    ) : sample && wave ? (
                      <div className="space-y-2">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="truncate text-sm font-medium">{sample.name}</p>
                          <p className="shrink-0 font-mono text-xs text-muted-foreground">
                            {wave.duration.toFixed(1)} dtk
                          </p>
                        </div>
                        <Waveform peaks={wave.peaks} progress={1} />
                      </div>
                    ) : (
                      <div className="space-y-1 text-center">
                        <p className="text-sm font-medium">Tarik &amp; lepas, atau klik</p>
                        <p className="text-xs text-muted-foreground">Monolog 20–60 dtk, ruangan tenang</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {error && (
                <p role="alert" id="upload-error" className="text-sm text-destructive">
                  {error}
                </p>
              )}
              {warning && !error && <p id="upload-warning" className="text-sm text-muted-foreground">
                {warning}
              </p>}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-border bg-background/60 px-5 py-4 sm:px-6">
              <button
                type="button"
                onClick={close}
                disabled={saving}
                className="rounded-[var(--radius)] border border-border bg-card px-4 py-2 text-sm hover:bg-muted disabled:opacity-50"
              >
                Batal
              </button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                transition={spring}
                disabled={!canSave}
                onClick={submit}
                className="rounded-[var(--radius)] bg-primary px-5 py-2 text-sm font-medium text-primary-foreground shadow-sm disabled:opacity-50"
              >
                {saving ? "Menyimpan…" : "Simpan persona"}
              </motion.button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
