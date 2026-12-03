import { describe, expect, it } from "vitest";
import { N_BINS, N_MELS, computeFbank } from "./fbank";
import { cosineSimilarity, fitWindow, normalizeWindow, preemphasis } from "./onnx-models";
import { parseWav } from "./wav";

describe("audio helpers", () => {
  it("preemphasis subtracts 0.97 of the previous sample", () => {
    const y = preemphasis(Float32Array.of(1, 1, 1));
    expect(y[0]).toBeCloseTo(1);
    expect(y[1]).toBeCloseTo(0.03);
    expect(y[2]).toBeCloseTo(0.03);
  });

  it("fitWindow cuts long clips and repeats short ones", () => {
    expect(Array.from(fitWindow(Float32Array.of(1, 2, 3, 4, 5), 3))).toEqual([1, 2, 3]);
    expect(Array.from(fitWindow(Float32Array.of(1, 2), 5))).toEqual([1, 2, 1, 2, 1]);
  });

  it("normalizeWindow gives zero mean and unit variance", () => {
    const y = normalizeWindow(Float32Array.from({ length: 1000 }, (_, i) => 5 + 0.3 * Math.sin(i / 10)));
    const mean = y.reduce((a, b) => a + b, 0) / y.length;
    const variance = y.reduce((a, b) => a + (b - mean) ** 2, 0) / y.length;
    expect(mean).toBeCloseTo(0, 4);
    expect(variance).toBeCloseTo(1, 3);
  });

  it("normalizeWindow does not blow up on silence", () => {
    expect(normalizeWindow(new Float32Array(100)).every((v) => v === 0)).toBe(true);
  });

  it("cosineSimilarity is 1 for equal vectors and 0 for orthogonal ones", () => {
    expect(cosineSimilarity(Float32Array.of(1, 2, 3), Float32Array.of(1, 2, 3))).toBeCloseTo(1);
    expect(cosineSimilarity(Float32Array.of(1, 0), Float32Array.of(0, 1))).toBeCloseTo(0);
  });
});

describe("parseWav", () => {
  function wav16(samples: number[], sampleRate = 16000): Buffer {
    const data = Buffer.alloc(samples.length * 2);
    samples.forEach((s, i) => data.writeInt16LE(s, i * 2));
    const head = Buffer.alloc(44);
    head.write("RIFF", 0);
    head.writeUInt32LE(36 + data.length, 4);
    head.write("WAVEfmt ", 8);
    head.writeUInt32LE(16, 16);
    head.writeUInt16LE(1, 20); // PCM
    head.writeUInt16LE(1, 22); // mono
    head.writeUInt32LE(sampleRate, 24);
    head.writeUInt32LE(sampleRate * 2, 28);
    head.writeUInt16LE(2, 32);
    head.writeUInt16LE(16, 34);
    head.write("data", 36);
    head.writeUInt32LE(data.length, 40);
    return Buffer.concat([head, data]);
  }

  it("reads 16-bit mono PCM", () => {
    const a = parseWav(wav16([0, 16384, -16384, 32767]));
    expect(a.sampleRate).toBe(16000);
    expect(a.samples.length).toBe(4);
    expect(a.samples[1]).toBeCloseTo(0.5);
    expect(a.samples[2]).toBeCloseTo(-0.5);
  });

  it("rejects files that are not WAV", () => {
    expect(() => parseWav(Buffer.from("not a wav file at all"))).toThrow("not a WAV file");
  });
});

describe("computeFbank", () => {
  const mel = new Float32Array(N_BINS * N_MELS).fill(1 / N_BINS);

  it("gives 1 + samples/160 frames of 80 bands", () => {
    const audio = Float32Array.from({ length: 16000 }, (_, i) => Math.sin(i / 5));
    const { features, frames } = computeFbank(audio, mel);
    expect(frames).toBe(1 + 16000 / 160);
    expect(features.length).toBe(frames * N_MELS);
    expect(features.every(Number.isFinite)).toBe(true);
  });

  it("subtracts each band's mean over time", () => {
    const audio = Float32Array.from({ length: 8000 }, (_, i) => Math.sin(i / 3) * (i % 2000 < 1000 ? 1 : 0.2));
    const { features, frames } = computeFbank(audio, mel);
    let mean = 0;
    for (let t = 0; t < frames; t++) mean += features[t * N_MELS + 7];
    expect(mean / frames).toBeCloseTo(0, 3);
  });
});
