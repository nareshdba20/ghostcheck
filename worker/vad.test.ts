import { describe, expect, it } from "vitest";
import { speechProfile, speechSeconds } from "./vad";

const RATE = 16000;

/** 2 s of quiet room noise, 3 s of a loud tone, 2 s of quiet noise. */
function clip(): Float32Array {
  let seed = 7;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0xffffffff) * 2 - 1;
  return Float32Array.from({ length: 7 * RATE }, (_, i) => {
    const t = i / RATE;
    const noise = rand() * 0.002;
    return t >= 2 && t < 5 ? 0.3 * Math.sin(2 * Math.PI * 180 * t) + noise : noise;
  });
}

describe("speech detector", () => {
  const profile = speechProfile(clip(), RATE);

  it("finds the loud part and ignores the room noise", () => {
    expect(speechSeconds(profile, 0, 7)).toBeGreaterThan(2.8);
    expect(speechSeconds(profile, 0, 7)).toBeLessThan(3.2);
    expect(speechSeconds(profile, 0, 1.9)).toBe(0);
    expect(speechSeconds(profile, 5.1, 7)).toBe(0);
  });

  it("treats digital silence as no speech", () => {
    expect(speechSeconds(speechProfile(new Float32Array(3 * RATE), RATE), 0, 3)).toBe(0);
  });
});
