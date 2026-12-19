// Voice notes recorded as 16 kHz mono WAV. WAV works in every browser (incl.
// iPhone Safari) and every Gemini model accepts it, unlike WebM/MP4 recordings.
// 16 kHz mono 16-bit is ~1.9 MB per minute.

export const MAX_SECONDS = 240;
const RATE = 16000;

export type Recorder = { stop: () => Promise<Blob>; cancel: () => void; level: () => number };

export async function startRecording(onTick?: (seconds: number) => void, onAutoStop?: () => void): Promise<Recorder> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  await ctx.resume();
  const src = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  let samples = 0;
  let lastLevel = 0;
  let stopped = false;

  proc.onaudioprocess = (e) => {
    if (stopped) return;
    const data = e.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(data));
    samples += data.length;
    let sum = 0;
    for (let i = 0; i < data.length; i += 16) sum += Math.abs(data[i]);
    lastLevel = Math.min(1, (sum / (data.length / 16)) * 6);
    const secs = samples / ctx.sampleRate;
    onTick?.(secs);
    if (secs >= MAX_SECONDS) onAutoStop?.();
  };
  src.connect(proc);
  proc.connect(ctx.destination);

  const cleanup = () => {
    stopped = true;
    try { proc.disconnect(); src.disconnect(); } catch { /* ignore */ }
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
  };

  return {
    level: () => lastLevel,
    cancel: cleanup,
    stop: async () => {
      const inRate = ctx.sampleRate;
      cleanup();
      return encodeWav(downsample(join(chunks, samples), inRate, RATE), RATE);
    },
  };
}

function join(chunks: Float32Array[], total: number): Float32Array {
  const out = new Float32Array(total);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

function downsample(buf: Float32Array, inRate: number, outRate: number): Float32Array {
  if (inRate === outRate) return buf;
  const ratio = inRate / outRate;
  const out = new Float32Array(Math.floor(buf.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio), end = Math.min(buf.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += buf[j];
    out[i] = sum / Math.max(1, end - start);
  }
  return out;
}

function encodeWav(pcm: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + pcm.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); w(8, "WAVE");
  w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, "data"); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) {
    const x = Math.max(-1, Math.min(1, pcm[i]));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}

export const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
