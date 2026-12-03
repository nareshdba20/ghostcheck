import { describe, expect, it } from "vitest";
import type { CheckOutput, Signal } from "../checks/types";
import { buildReport, decideStatus } from "./build";

function signal(p: Partial<Signal> & Pick<Signal, "check" | "kind" | "confidence">): Signal {
  return { score: 0.8, startSec: 10, endSec: 30, reason: "A neutral reason.", innocentCauses: ["A bad microphone."], evidence: {}, ...p };
}
function output(check: CheckOutput["check"], signals: Signal[] = [], couldntCheck?: string): CheckOutput {
  return { check, signals, windows: [], summary: {}, ...(couldntCheck ? { couldntCheck } : {}) };
}

describe("status rule", () => {
  it("is 'No concerns' when nothing was flagged and everything ran", () => {
    expect(decideStatus([], false)).toBe("no_concerns");
  });

  it("needs review for one strong (high-confidence) signal", () => {
    expect(decideStatus([{ check: "sameperson", confidence: "high" }], false)).toBe("needs_review");
  });

  it("does not need review for one medium signal on its own", () => {
    expect(decideStatus([{ check: "sameperson", confidence: "medium" }], false)).toBe("no_concerns");
  });

  it("does not need review for weak signals, however many", () => {
    const weak = Array.from({ length: 5 }, (_, i) => ({ check: i % 2 ? "sameperson" : "realperson", confidence: "low" }) as const);
    expect(decideStatus(weak, false)).toBe("no_concerns");
  });

  it("needs review for medium signals from two independent checks", () => {
    expect(decideStatus([{ check: "sameperson", confidence: "medium" }, { check: "realperson", confidence: "medium" }], false)).toBe("needs_review");
  });

  it("does not count two medium signals from the same check as independent", () => {
    expect(decideStatus([{ check: "sameperson", confidence: "medium" }, { check: "sameperson", confidence: "medium" }], false)).toBe("no_concerns");
  });

  it("says 'Couldn't check' rather than 'No concerns' when a check couldn't run", () => {
    expect(decideStatus([], true)).toBe("couldnt_check");
    expect(decideStatus([{ check: "realperson", confidence: "medium" }], true)).toBe("couldnt_check");
  });

  it("still says 'Needs review' when there is a strong signal and a check couldn't run", () => {
    expect(decideStatus([{ check: "sameperson", confidence: "high" }], true)).toBe("needs_review");
  });
});

describe("trust report", () => {
  it("lists flags in time order with the summary naming them", () => {
    const r = buildReport(
      [
        output("sameperson", [signal({ check: "sameperson", kind: "voice_swap", confidence: "high", startSec: 28, endSec: 32 })]),
        output("realperson", [signal({ check: "realperson", kind: "synthetic_voice", confidence: "high", startSec: 24, endSec: 55 })]),
      ],
      60,
    );
    expect(r.status).toBe("needs_review");
    expect(r.statusLabel).toBe("Needs review");
    expect(r.flags.map((f) => f.kind)).toEqual(["synthetic_voice", "voice_swap"]);
    expect(r.notes).toEqual([]);
    expect(r.summary).toMatch(/^2 things need a person's review: voice sounds synthetic from 0:24 to 0:55 and possible mid-interview swap around 0:28\./);
  });

  it("keeps a lone medium flag visible as a note under 'No concerns'", () => {
    const r = buildReport([output("sameperson", [signal({ check: "sameperson", kind: "voice_mismatch", confidence: "medium" })]), output("realperson")], 60);
    expect(r.status).toBe("no_concerns");
    expect(r.flags).toEqual([]);
    expect(r.notes).toHaveLength(1);
    expect(r.summary).toMatch(/One smaller observation is listed too/);
  });

  it("puts a flag about the enrollment clip first, and marks it as not in the interview", () => {
    const r = buildReport(
      [output("realperson", [
        signal({ check: "realperson", kind: "synthetic_voice", confidence: "high", startSec: 5, endSec: 30 }),
        signal({ check: "realperson", kind: "synthetic_enrollment", confidence: "high", startSec: 0, endSec: 0, evidence: { clip: "enrollment" } }),
      ])],
      60,
    );
    expect(r.flags[0].kind).toBe("synthetic_enrollment");
    expect(r.flags[0].inInterview).toBe(false);
    expect(r.flags[1].inInterview).toBe(true);
  });

  it("explains a check that couldn't run, without blaming the candidate", () => {
    const r = buildReport([output("sameperson"), output("realperson", [], "The model isn't available.")], 45);
    expect(r.status).toBe("couldnt_check");
    expect(r.couldntCheck).toEqual([{ check: "realperson", label: "Real voice", reason: "The model isn't available." }]);
    expect(r.summary).toMatch(/couldn't be checked: real voice/);
    expect(r.summary).toMatch(/not a concern about the candidate/);
    expect(r.checksRun).toEqual(["sameperson"]);
  });

  it("is 'Couldn't check' when there are no results at all", () => {
    expect(buildReport([], 30).status).toBe("couldnt_check");
  });

  it("writes a clear 'No concerns' summary", () => {
    const r = buildReport([output("sameperson"), output("realperson")], 60);
    expect(r.summary).toMatch(/^In 1:00 of interview audio, the voice matched the enrollment and no synthetic voice was found\./);
  });

  it("never says pass, fail or anything accusing", () => {
    const cases = [
      buildReport([output("sameperson"), output("realperson")], 60),
      buildReport([output("sameperson", [signal({ check: "sameperson", kind: "voice_swap", confidence: "high" })])], 60),
      buildReport([output("sameperson"), output("realperson", [], "No model.")], 60),
    ];
    for (const r of cases) {
      const text = [r.statusLabel, r.summary, ...r.flags.map((f) => f.title), ...r.notes.map((f) => f.title)].join(" ");
      expect(text).not.toMatch(/\b(pass|passed|fail|failed|cheat\w*|fraud\w*|fake|liar|reject\w*)\b/i);
    }
  });
});
