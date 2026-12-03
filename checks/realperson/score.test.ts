import { describe, expect, it } from "vitest";
import { REAL_PERSON } from "../../config/thresholds";
import { planWindows } from "./index";
import { scoreEnrollment, scoreInterview, type SpoofWindow } from "./score";

const W = 4.0375; // one Spectra-AASIST3 window at 16 kHz

/** Back-to-back 4 s windows from a list of margins (null = no speech). */
function windows(margins: Array<number | null>): SpoofWindow[] {
  return margins.map((margin, i) => ({ startSec: i * W, endSec: (i + 1) * W, margin, ...(margin === null ? { skipped: "no_speech" as const } : {}) }));
}
const kinds = (m: Array<number | null>) => scoreInterview(windows(m)).signals.map((s) => s.kind);

describe("synthetic-voice scoring (interview)", () => {
  it("flags nothing for real speech", () => {
    const out = scoreInterview(windows([15, 18, 12, 19, 9, 20]));
    expect(out.signals).toEqual([]);
    expect(out.summary.realWindows).toBe(6);
  });

  it("flags nothing for phone-quality real speech, which lands in 'unclear'", () => {
    // the measured phone-quality real reader: -1.8 to +3.0
    expect(kinds([0.6, -1.5, -0.6, 0.7, 2.0, 1.6, -0.6, -1.4, 1.6, 3.0, -0.4, -1.8])).toEqual([]);
  });

  it("does not flag synthetic windows fewer than the minimum in a row", () => {
    const short = Array(REAL_PERSON.minRunWindows - 1).fill(-6);
    expect(kinds([15, ...short, 15, 15])).toEqual([]);
  });

  it("flags a run of synthetic windows with its time range", () => {
    const out = scoreInterview(windows([15, 16, -5.2, -6.1, -5.5, 14]));
    expect(out.signals).toHaveLength(1);
    const s = out.signals[0];
    expect(s.kind).toBe("synthetic_voice");
    expect(s.check).toBe("realperson");
    expect(s.startSec).toBeCloseTo(2 * W);
    expect(s.endSec).toBeCloseTo(5 * W);
    expect(s.evidence.windowsInARow).toBe(3);
    expect(s.reason).toMatch(/^From 0:08 to 0:20 the voice sounds synthetic/);
  });

  it("lets an 'unclear' window break a run", () => {
    expect(kinds([-6, -6, -1, -6, -6])).toEqual([]);
  });

  it("skips windows with no speech instead of letting them break a run", () => {
    expect(kinds([-6, null, -6, null, -6])).toEqual(["synthetic_voice"]);
  });

  it("gives high confidence to a long, clearly synthetic run", () => {
    const s = scoreInterview(windows([-6, -7, -6.5, -7, -6, -6.8])).signals[0];
    expect(s.confidence).toBe("high");
  });

  it("says 'couldn't check' instead of flagging when there is too little speech", () => {
    const out = scoreInterview(windows([-6, null, null, -6, null]));
    expect(out.signals).toEqual([]);
    expect(out.couldntCheck).toMatch(/too little clear speech/);
  });

  it("never uses accusing words", () => {
    for (const s of scoreInterview(windows([-6, -6, -6, -6])).signals) {
      expect(s.reason).not.toMatch(/cheat|fraud|fake|liar|reject|fail/i);
    }
  });
});

describe("synthetic-voice scoring (enrollment)", () => {
  it("flags an enrollment where most windows sound synthetic", () => {
    const { signal } = scoreEnrollment(windows([-5, -6, -5.5, 2, -6]));
    expect(signal?.kind).toBe("synthetic_enrollment");
    expect(signal?.evidence.clip).toBe("enrollment");
    expect(signal?.reason).toMatch(/enrollment clip itself sounds synthetic in 4 of 5/);
  });

  it("does not flag a real enrollment, or one with a single odd window", () => {
    expect(scoreEnrollment(windows([18, 19, 15, 17, 9])).signal).toBeUndefined();
    expect(scoreEnrollment(windows([18, -6, 15, 17, 9])).signal).toBeUndefined();
  });
});

describe("window plan", () => {
  const RATE = 16000;
  // speech-like: 0.2 s bursts with 0.1 s gaps, so the speech detector has quiet frames to compare against
  const tone = (sec: number) =>
    Float32Array.from({ length: sec * RATE }, (_, i) => ((i / RATE) % 0.3 < 0.2 ? 0.3 * Math.sin(i / 3) : 0.001 * Math.sin(i)));

  it("scores every window of a short clip", () => {
    const plan = planWindows(tone(40), RATE);
    expect(plan.length).toBe(10);
    expect(plan.every((w) => w.score)).toBe(true);
  });

  it("scores only every second window when the audio is longer than 60 seconds", () => {
    const plan = planWindows(tone(80), RATE);
    expect(plan.filter((w) => w.score).length).toBe(Math.ceil(plan.length / 2));
    expect(plan[1]).toMatchObject({ score: false, skipped: "not_scored" });
    expect(plan[2].score).toBe(true);
  });

  it("does not score silence", () => {
    const plan = planWindows(new Float32Array(20 * RATE), RATE);
    expect(plan.every((w) => !w.score && w.skipped === "no_speech")).toBe(true);
  });
});
