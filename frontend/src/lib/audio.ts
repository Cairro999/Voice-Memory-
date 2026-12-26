export type WaveInfo = { peaks: number[]; duration: number };

/** Decode audio blob/file into normalized peaks for a waveform preview. */
export async function computePeaks(blob: Blob, bars = 72): Promise<WaveInfo> {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const data = buf.getChannelData(0);
    const block = Math.max(1, Math.floor(data.length / bars));
    const raw: number[] = [];
    for (let i = 0; i < bars; i++) {
      let max = 0;
      const start = i * block;
      for (let j = 0; j < block && start + j < data.length; j++) {
        const v = Math.abs(data[start + j]);
        if (v > max) max = v;
      }
      raw.push(max);
    }
    const top = Math.max(...raw, 0.0001);
    return { peaks: raw.map((p) => Math.max(0.1, p / top)), duration: buf.duration };
  } finally {
    void ctx.close();
  }
}
