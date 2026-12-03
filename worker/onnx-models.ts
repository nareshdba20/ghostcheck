// Loads the two ONNX models with onnxruntime-node and runs them on audio.
// These wrappers only produce numbers. They never decide anything: the checks turn
// the numbers into Signals, and the report combines Signals.
import { existsSync } from "node:fs";
import { join } from "node:path";
import * as ort from "onnxruntime-node";
import { modelsDir } from "../models/download";
import { computeFbank, loadMelMatrix } from "./fbank";

export const SAMPLE_RATE = 16000;
/** Spectra-AASIST3 takes exactly this many samples per call (about 4.04 s at 16 kHz). */
export const SPOOF_WINDOW = 64600;
const PREEMPHASIS = 0.97;

function requireModel(dir: string, name: string): string {
  const path = join(dir, name);
  if (!existsSync(path)) throw new Error(`model file missing: ${path}. Run "npm run models" first.`);
  return path;
}

/** y[n] = x[n] - 0.97 * x[n-1], the pre-processing Spectra-AASIST3 was evaluated with. */
export function preemphasis(x: Float32Array, coef = PREEMPHASIS): Float32Array {
  const y = new Float32Array(x.length);
  if (x.length) y[0] = x[0];
  for (let i = 1; i < x.length; i++) y[i] = x[i] - coef * x[i - 1];
  return y;
}

/**
 * Zero mean, unit variance. The ONNX export of Spectra-AASIST3 needs this: tested on real and
 * text-to-speech clips, un-normalised input scored real speech as synthetic, and normalised
 * input separated them cleanly (real +1.8 to +16.6, synthetic -4.7 to -9.4 on the bona-fide
 * minus spoof margin). It also makes the score independent of how loud the recording is.
 */
export function normalizeWindow(x: Float32Array): Float32Array {
  if (!x.length) return x;
  let mean = 0;
  for (let i = 0; i < x.length; i++) mean += x[i];
  mean /= x.length;
  let variance = 0;
  for (let i = 0; i < x.length; i++) variance += (x[i] - mean) ** 2;
  const sd = Math.sqrt(variance / x.length) || 1;
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = (x[i] - mean) / sd;
  return y;
}

/** The first `len` samples; clips shorter than that are repeated end to end until they fill it. */
export function fitWindow(x: Float32Array, len: number): Float32Array {
  const out = new Float32Array(len);
  if (!x.length) return out;
  for (let i = 0; i < len; i++) out[i] = x[i % x.length];
  return out;
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na * nb) || 1);
}

export interface SpoofScore {
  /** Model output for "real human voice". Higher means more likely real. */
  bonafideLogit: number;
  /** Model output for "synthetic or replayed voice". */
  spoofLogit: number;
  /** 0..1, how strongly the model prefers "real". Below 0.5 leans synthetic. */
  bonafideProb: number;
}

/** Spectra-AASIST3: is this audio window a real voice? */
export class SpoofModel {
  private constructor(private session: ort.InferenceSession) {}

  /**
   * Loading takes about 80 to 100 seconds and 1.3 GB of RAM (measured on a 12-core laptop), however the
   * session is configured, so load once per process and keep it. "basic" graph optimisation ran each
   * window about twice as fast as "disabled".
   */
  static async load(dir = modelsDir()): Promise<SpoofModel> {
    const session = await ort.InferenceSession.create(requireModel(dir, "spectra-aasist3.onnx"), {
      executionProviders: ["cpu"],
      graphOptimizationLevel: "basic",
    });
    return new SpoofModel(session);
  }

  /** Scores one window of 16 kHz mono audio (any length; it is cut or repeated to 64,600 samples). */
  async score(audio: Float32Array): Promise<SpoofScore> {
    const wav = normalizeWindow(fitWindow(preemphasis(audio), SPOOF_WINDOW));
    const out = await this.session.run({ wav: new ort.Tensor("float32", wav, [1, SPOOF_WINDOW]) });
    const logits = out.logits.data as Float32Array;
    const spoofLogit = logits[0];
    const bonafideLogit = logits[1];
    return { bonafideLogit, spoofLogit, bonafideProb: 1 / (1 + Math.exp(spoofLogit - bonafideLogit)) };
  }

  release(): Promise<void> {
    return this.session.release();
  }
}

/** ECAPA-TDNN: a 192-number "voiceprint" for a stretch of speech. */
export class SpeakerModel {
  private constructor(
    private session: ort.InferenceSession,
    private mel: Float32Array,
  ) {}

  static async load(dir = modelsDir()): Promise<SpeakerModel> {
    const session = await ort.InferenceSession.create(requireModel(dir, "ecapa-speaker-v1.onnx"), {
      executionProviders: ["cpu"],
    });
    const mel = loadMelMatrix(requireModel(dir, "ecapa-fbank-201x80.bin"));
    return new SpeakerModel(session, mel);
  }

  /** Embeds a clip of 16 kHz mono audio. Compare two embeddings with cosineSimilarity. */
  async embed(audio: Float32Array): Promise<Float32Array> {
    const { features, frames } = computeFbank(audio, this.mel);
    const out = await this.session.run({
      features: new ort.Tensor("float32", features, [1, frames, 80]),
      // relative length: 1.0 means the whole clip is real audio (no padding)
      feature_lens: new ort.Tensor("float32", Float32Array.of(1), [1]),
    });
    return Float32Array.from(out.embedding.data as Float32Array);
  }

  release(): Promise<void> {
    return this.session.release();
  }
}
