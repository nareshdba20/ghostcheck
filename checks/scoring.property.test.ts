// Property-based tests for the two checks' scoring rules (task I): "several windows in a row" and
// "unclear never flags" must hold for any sequence of window scores, not just the hand-picked examples.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { REAL_PERSON, SAME_PERSON } from "../config/thresholds";
import { scoreInterview } from "./realperson/score";
import { scoreVoiceWindows } from "./sameperson/score";

const voiceWindows = (sims: Array<number | null>) => sims.map((similarity, i) => ({ startSec: i * 4, endSec: i * 4 + 8, similarity }));
const spoofWindows = (margins: Array<number | null>) =>
  margins.map((margin, i) => ({ startSec: i * 4, endSec: i * 4 + 4, margin, ...(margin === null ? { skipped: "no_speech" as const } : {}) }));

const similarity = fc.option(fc.double({ min: -1, max: 1, noNaN: true }), { nil: null, freq: 5 });
const margin = fc.option(fc.double({ min: -15, max: 25, noNaN: true }), { nil: null, freq: 5 });

describe("same-person scoring: properties", () => {
  it("never flags a mismatch unless that many compared windows in a row are below the line", () => {
    fc.assert(
      fc.property(fc.array(similarity, { maxLength: 40 }), (sims) => {
        const ws = voiceWindows(sims);
        for (const s of scoreVoiceWindows(ws).signals.filter((x) => x.kind === "voice_mismatch")) {
          const inside = ws.filter((w) => w.similarity !== null && w.startSec >= s.startSec && w.endSec <= s.endSec);
          expect(inside.length).toBeGreaterThanOrEqual(SAME_PERSON.minRunWindows);
          expect(inside.every((w) => (w.similarity as number) < SAME_PERSON.mismatchBelow)).toBe(true);
        }
      }),
    );
  });

  it("never flags anything when no window is a clear mismatch (match, unclear and silence are safe)", () => {
    fc.assert(
      fc.property(fc.array(fc.option(fc.double({ min: SAME_PERSON.mismatchBelow, max: 1, noNaN: true }), { nil: null }), { maxLength: 40 }), (sims) => {
        expect(scoreVoiceWindows(voiceWindows(sims)).signals).toEqual([]);
      }),
    );
  });

  it("never flags and says 'couldn't check' when too few windows have speech", () => {
    fc.assert(
      fc.property(fc.array(similarity, { maxLength: 40 }), (sims) => {
        const out = scoreVoiceWindows(voiceWindows(sims));
        if (sims.filter((s) => s !== null).length < SAME_PERSON.minRunWindows) {
          expect(out.signals).toEqual([]);
          expect(out.couldntCheck).toBeDefined();
        }
      }),
    );
  });

  it("keeps one timeline entry per window, with every flag inside the recording", () => {
    fc.assert(
      fc.property(fc.array(similarity, { minLength: 1, maxLength: 40 }), (sims) => {
        const ws = voiceWindows(sims);
        const out = scoreVoiceWindows(ws);
        expect(out.windows).toHaveLength(ws.length);
        for (const s of out.signals) {
          expect(s.startSec).toBeGreaterThanOrEqual(0);
          expect(s.endSec).toBeLessThanOrEqual(ws[ws.length - 1].endSec);
          expect(s.score).toBeGreaterThanOrEqual(0);
          expect(s.score).toBeLessThanOrEqual(1);
        }
      }),
    );
  });
});

describe("synthetic-voice scoring: properties", () => {
  it("never flags unless that many scored windows in a row are below the line", () => {
    fc.assert(
      fc.property(fc.array(margin, { maxLength: 40 }), (margins) => {
        const ws = spoofWindows(margins);
        for (const s of scoreInterview(ws).signals) {
          const inside = ws.filter((w) => w.margin !== null && w.startSec >= s.startSec && w.endSec <= s.endSec);
          expect(inside.length).toBeGreaterThanOrEqual(REAL_PERSON.minRunWindows);
          expect(inside.every((w) => (w.margin as number) < REAL_PERSON.syntheticBelow)).toBe(true);
        }
      }),
    );
  });

  it("never flags real or unclear speech, however much of it", () => {
    fc.assert(
      fc.property(fc.array(fc.option(fc.double({ min: REAL_PERSON.syntheticBelow, max: 25, noNaN: true }), { nil: null }), { maxLength: 40 }), (margins) => {
        expect(scoreInterview(spoofWindows(margins)).signals).toEqual([]);
      }),
    );
  });

  it("never uses accusing words in a reason", () => {
    fc.assert(
      fc.property(fc.array(margin, { maxLength: 30 }), fc.array(similarity, { maxLength: 30 }), (margins, sims) => {
        const reasons = [...scoreInterview(spoofWindows(margins)).signals, ...scoreVoiceWindows(voiceWindows(sims)).signals].map((s) => s.reason);
        for (const r of reasons) expect(r).not.toMatch(/\b(cheat\w*|fraud\w*|fake|liar|reject\w*|fail\w*)\b/i);
      }),
    );
  });
});
