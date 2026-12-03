import { describe, expect, it } from "vitest";
import { SAME_PERSON } from "../../config/thresholds";
import { windowSpans } from "./index";
import { scoreVoiceWindows, type VoiceWindow } from "./score";

/** Builds windows 8 s long every 4 s from a list of similarities (null = no speech). */
function windows(sims: Array<number | null>): VoiceWindow[] {
  return sims.map((similarity, i) => ({ startSec: i * 4, endSec: i * 4 + 8, similarity }));
}
const kinds = (sims: Array<number | null>) => scoreVoiceWindows(windows(sims)).signals.map((s) => s.kind);

describe("same-person scoring", () => {
  it("flags nothing when every window matches", () => {
    const out = scoreVoiceWindows(windows([0.7, 0.65, 0.72, 0.6, 0.68, 0.7]));
    expect(out.signals).toEqual([]);
    expect(out.couldntCheck).toBeUndefined();
    expect(out.summary.matchWindows).toBe(6);
  });

  it("does not flag a mismatch run shorter than the minimum", () => {
    const short = Array(SAME_PERSON.minRunWindows - 1).fill(0.05);
    expect(kinds([0.7, 0.7, ...short, 0.7, 0.7])).toEqual([]);
  });

  it("flags a run of mismatches that is long enough, with its time range", () => {
    const out = scoreVoiceWindows(windows([0.6, 0.6, 0.6, 0.05, 0.1, 0.08, 0.02, 0.6, 0.6, 0.6]));
    const flag = out.signals.find((s) => s.kind === "voice_mismatch")!;
    expect(flag).toBeDefined();
    expect(flag.startSec).toBe(12); // window 3
    expect(flag.endSec).toBe(32); // window 6 ends at 24 + 8
    expect(flag.evidence.windowsInARow).toBe(4);
    expect(flag.reason).toMatch(/^From 0:12 to 0:32 the voice doesn't match/);
    expect(flag.innocentCauses.length).toBeGreaterThan(0);
  });

  it("lets an 'unclear' window break a mismatch run", () => {
    // 3 mismatches, one unclear (0.3), 3 mismatches: never 4 in a row
    expect(kinds([0.05, 0.05, 0.05, 0.3, 0.05, 0.05, 0.05])).not.toContain("voice_mismatch");
  });

  it("skips windows with no speech instead of letting them break or start a run", () => {
    const out = scoreVoiceWindows(windows([0.6, 0.6, 0.6, 0.05, null, 0.05, null, 0.05, 0.05]));
    expect(out.signals.some((s) => s.kind === "voice_mismatch")).toBe(true);
    expect(out.windows.filter((w) => w.state === "no_speech")).toHaveLength(2);
    // silence alone never flags
    expect(kinds([0.6, 0.6, 0.6, 0.6, null, null, null, null, null, 0.6])).toEqual([]);
  });

  it("finds the swap point when a matching voice turns into a different one", () => {
    const out = scoreVoiceWindows(windows([0.62, 0.7, 0.66, 0.6, 0.68, 0.04, 0.08, 0.02, 0.06, 0.05]));
    const swap = out.signals.find((s) => s.kind === "voice_swap")!;
    expect(swap).toBeDefined();
    // boundary between window 4 (16-24 s, middle 20) and window 5 (20-28 s, middle 24)
    expect(swap.startSec).toBe(20);
    expect(swap.endSec).toBe(24);
    expect(swap.confidence).toBe("high");
    expect(swap.reason).toMatch(/Possible mid-interview swap around 0:20/);
    expect(out.signals.some((s) => s.kind === "voice_mismatch")).toBe(true);
  });

  it("also finds a swap in the other direction (stand-in first, then the real voice)", () => {
    const swap = scoreVoiceWindows(windows([0.05, 0.03, 0.08, 0.04, 0.65, 0.7, 0.66, 0.6])).signals.find((s) => s.kind === "voice_swap")!;
    expect(swap).toBeDefined();
    expect(swap.reason).toMatch(/before it the voice doesn't match/);
  });

  it("reports a whole-interview mismatch without inventing a swap", () => {
    expect(kinds([0.05, 0.04, 0.06, 0.03, 0.05, 0.02, 0.04, 0.05])).toEqual(["voice_mismatch"]);
  });

  it("gives high confidence to a clear mismatch covering at least 24 seconds, medium to a shorter one", () => {
    // 6 windows: 0..28 s
    const long = scoreVoiceWindows(windows([0.1, 0.12, 0.08, 0.1, 0.11, 0.09])).signals[0];
    expect(long.confidence).toBe("high");
    // 4 windows: 0..20 s
    const short = scoreVoiceWindows(windows([0.1, 0.12, 0.08, 0.1])).signals[0];
    expect(short.confidence).toBe("medium");
  });

  it("does not call a gradual drift within 'match' a swap", () => {
    expect(kinds([0.8, 0.75, 0.7, 0.65, 0.6, 0.55, 0.5, 0.45])).toEqual([]);
  });

  it("says 'couldn't check' instead of flagging when there is too little speech", () => {
    const out = scoreVoiceWindows(windows([0.05, null, null, 0.05, null]));
    expect(out.signals).toEqual([]);
    expect(out.couldntCheck).toMatch(/too little clear speech/);
  });

  it("never uses accusing words", () => {
    const out = scoreVoiceWindows(windows([0.6, 0.6, 0.6, 0.6, 0.02, 0.02, 0.02, 0.02, 0.02]));
    for (const s of out.signals) expect(s.reason).not.toMatch(/cheat|fraud|fake|liar|reject|fail/i);
  });
});

describe("window positions", () => {
  it("covers a recording with 8 s windows every 4 s, ending at the end", () => {
    expect(windowSpans(20, 8, 4)).toEqual([
      { startSec: 0, endSec: 8 },
      { startSec: 4, endSec: 12 },
      { startSec: 8, endSec: 16 },
      { startSec: 12, endSec: 20 },
    ]);
    const spans = windowSpans(30, 8, 4);
    expect(spans[spans.length - 1]).toEqual({ startSec: 22, endSec: 30 });
  });

  it("uses one window for a clip shorter than a window", () => {
    expect(windowSpans(6, 8, 4)).toEqual([{ startSec: 0, endSec: 6 }]);
  });
});
