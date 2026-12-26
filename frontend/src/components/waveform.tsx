"use client";

import { motion, useReducedMotion } from "framer-motion";

type Props = {
  peaks: number[];
  progress: number; // 0..1
  onSeek?: (ratio: number) => void;
  loading?: boolean;
};

export function Waveform({ peaks, progress, onSeek, loading }: Props) {
  const reducedMotion = useReducedMotion();

  return (
    <div
      role={onSeek ? "slider" : undefined}
      aria-label="Posisi audio"
      aria-valuemin={onSeek ? 0 : undefined}
      aria-valuemax={onSeek ? 100 : undefined}
      aria-valuenow={Math.round(progress * 100)}
      aria-valuetext={onSeek ? `${Math.round(progress * 100)}%` : undefined}
      tabIndex={onSeek ? 0 : undefined}
      onClick={(e) => {
        if (!onSeek) return;
        const r = e.currentTarget.getBoundingClientRect();
        onSeek(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
      }}
      onKeyDown={(e) => {
        if (!onSeek) return;
        if (e.key === "ArrowLeft" || e.key === "ArrowDown") onSeek(Math.max(0, progress - 0.05));
        if (e.key === "ArrowRight" || e.key === "ArrowUp") onSeek(Math.min(1, progress + 0.05));
        if (e.key === "Home") onSeek(0);
        if (e.key === "End") onSeek(1);
      }}
      className={`flex h-12 min-w-0 flex-1 items-center gap-[3px] ${onSeek ? "cursor-pointer touch-pan-y focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" : ""}`}
    >
      {peaks.map((p, i) => {
        const played = i / peaks.length < progress;
        return (
          <motion.span
            key={i}
            className={`min-w-0 flex-1 rounded-full transition-colors duration-150 ${
              played ? "bg-primary" : "bg-primary/25"
            }`}
            initial={false}
            animate={{ height: loading && !reducedMotion ? [6, 40, 6] : `${Math.round(p * 100)}%` }}
            transition={
              loading && !reducedMotion
                ? { duration: 0.9, repeat: Infinity, delay: i * 0.03, ease: "easeInOut" }
                : { type: "spring", stiffness: 300, damping: 26 }
            }
            style={{ minHeight: 4 }}
          />
        );
      })}
    </div>
  );
}
