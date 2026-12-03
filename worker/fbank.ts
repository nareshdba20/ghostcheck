// Turns 16 kHz mono audio into the 80-band log-mel features the ECAPA-TDNN model expects.
// Written to follow SpeechBrain's `Fbank` settings for spkrec-ecapa-voxceleb:
//   25 ms Hamming window (400 samples), 10 ms hop (160), centred frames (zero padded),
//   power spectrum, 80 mel bands from a frozen filterbank matrix, 10*log10, floor at max-80 dB,
//   then the mean of each band over the whole clip is subtracted ("sentence mean norm").
import { readFileSync } from "node:fs";

export const N_FFT = 400;
export const HOP = 160;
export const N_BINS = N_FFT / 2 + 1; // 201
export const N_MELS = 80;
const TOP_DB = 80;
const AMIN = 1e-10;

// Hamming window, periodic form (what torch.hamming_window uses by default).
const WINDOW = Float64Array.from({ length: N_FFT }, (_, n) => 0.54 - 0.46 * Math.cos((2 * Math.PI * n) / N_FFT));

// DFT lookup tables: cos and sin for every (bin, sample) pair.
const COS = new Float64Array(N_BINS * N_FFT);
const SIN = new Float64Array(N_BINS * N_FFT);
for (let k = 0; k < N_BINS; k++) {
  for (let n = 0; n < N_FFT; n++) {
    const a = (2 * Math.PI * k * n) / N_FFT;
    COS[k * N_FFT + n] = Math.cos(a);
    SIN[k * N_FFT + n] = Math.sin(a);
  }
}

/** Loads the frozen mel filterbank: 201 frequency bins x 80 mel bands, float32, row-major by bin. */
export function loadMelMatrix(path: string): Float32Array {
  const buf = readFileSync(path);
  const m = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  if (m.length !== N_BINS * N_MELS) {
    throw new Error(`mel matrix has ${m.length} values, expected ${N_BINS * N_MELS}`);
  }
  return Float32Array.from(m); // copy, so it is properly aligned
}

/**
 * @returns features as a flat Float32Array of length frames * 80 (frame-major), and the frame count.
 */
export function computeFbank(audio: Float32Array, mel: Float32Array): { features: Float32Array; frames: number } {
  const frames = 1 + Math.floor(audio.length / HOP);
  const half = N_FFT / 2;
  const features = new Float32Array(frames * N_MELS);
  const frame = new Float64Array(N_FFT);
  const power = new Float64Array(N_BINS);

  for (let t = 0; t < frames; t++) {
    const start = t * HOP - half;
    for (let n = 0; n < N_FFT; n++) {
      const i = start + n;
      frame[n] = i >= 0 && i < audio.length ? audio[i] * WINDOW[n] : 0;
    }
    for (let k = 0; k < N_BINS; k++) {
      let re = 0;
      let im = 0;
      const base = k * N_FFT;
      for (let n = 0; n < N_FFT; n++) {
        re += frame[n] * COS[base + n];
        im -= frame[n] * SIN[base + n];
      }
      power[k] = re * re + im * im;
    }
    for (let m = 0; m < N_MELS; m++) {
      let sum = 0;
      for (let k = 0; k < N_BINS; k++) sum += power[k] * mel[k * N_MELS + m];
      features[t * N_MELS + m] = 10 * Math.log10(Math.max(sum, AMIN));
    }
  }

  // floor at (loudest value - 80 dB)
  let max = -Infinity;
  for (let i = 0; i < features.length; i++) if (features[i] > max) max = features[i];
  const floor = max - TOP_DB;
  for (let i = 0; i < features.length; i++) if (features[i] < floor) features[i] = floor;

  // subtract each band's mean over time
  for (let m = 0; m < N_MELS; m++) {
    let mean = 0;
    for (let t = 0; t < frames; t++) mean += features[t * N_MELS + m];
    mean /= frames;
    for (let t = 0; t < frames; t++) features[t * N_MELS + m] -= mean;
  }
  return { features, frames };
}
