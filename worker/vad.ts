// A simple loudness-based speech detector. It answers "how many seconds of speech are in this stretch?"
// so that silence, pauses and room noise are never compared as if they were a voice.
// It judges loudness relative to the recording's own quiet parts, so audio with no quiet parts at all
// (a steady tone, or speech buried in loud constant noise) counts as little or no speech. The checks
// then report "Couldn't check" rather than flag anything, which is the safe direction.
import { VOICE_ACTIVITY } from "../config/thresholds";

export interface SpeechProfile {
  /** Loudness of each 25 ms frame, in dB relative to full scale. */
  frameDb: Float32Array;
  /** Frames louder than this are speech. */
  thresholdDb: number;
  hopSec: number;
}

export function speechProfile(audio: Float32Array, sampleRate: number, cfg = VOICE_ACTIVITY): SpeechProfile {
  const frameLen = Math.round(cfg.frameSec * sampleRate);
  const hop = Math.round(cfg.hopSec * sampleRate);
  const frames = audio.length >= frameLen ? 1 + Math.floor((audio.length - frameLen) / hop) : 0;
  const frameDb = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const start = f * hop;
    for (let i = start; i < start + frameLen; i++) sum += audio[i] * audio[i];
    frameDb[f] = 10 * Math.log10(sum / frameLen + 1e-12);
  }
  const sorted = Float32Array.from(frameDb).sort();
  const noise = sorted.length ? sorted[Math.floor((sorted.length - 1) * cfg.noisePercentile)] : -120;
  return { frameDb, thresholdDb: Math.max(cfg.absMinDb, noise + cfg.aboveNoiseDb), hopSec: cfg.hopSec };
}

/** Seconds of speech between startSec and endSec. */
export function speechSeconds(p: SpeechProfile, startSec: number, endSec: number): number {
  const from = Math.max(0, Math.floor(startSec / p.hopSec));
  const to = Math.min(p.frameDb.length, Math.ceil(endSec / p.hopSec));
  let n = 0;
  for (let f = from; f < to; f++) if (p.frameDb[f] > p.thresholdDb) n++;
  return n * p.hopSec;
}
