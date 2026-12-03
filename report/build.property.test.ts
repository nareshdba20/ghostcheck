// Property-based tests for the combining rule (task I). fast-check generates thousands of random
// signal sets and checks that the rules from the design and the product steering always hold.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { CheckName, CheckOutput, Confidence, Signal } from "../checks/types";
import { STATUS_LABELS, STATUS_RANK, buildReport, decideStatus } from "./build";

const checkName = fc.constantFrom<CheckName>("sameperson", "realperson", "ownanswers");
const confidence = fc.constantFrom<Confidence>("low", "medium", "high");
const lite = fc.record({ check: checkName, confidence });
const liteList = fc.array(lite, { maxLength: 12 });

const fullSignal: fc.Arbitrary<Signal> = fc
  .record({
    check: checkName,
    kind: fc.constantFrom("voice_mismatch", "voice_swap", "synthetic_voice", "synthetic_enrollment", "something_new"),
    confidence,
    score: fc.double({ min: 0, max: 1, noNaN: true }),
    startSec: fc.double({ min: 0, max: 600, noNaN: true }),
    length: fc.double({ min: 0, max: 120, noNaN: true }),
  })
  .map(({ length, ...s }): Signal => ({
    ...s,
    endSec: s.startSec + length,
    reason: "A neutral reason.",
    innocentCauses: ["A bad microphone."],
    evidence: s.kind === "synthetic_enrollment" ? { clip: "enrollment" } : ({} as Record<string, string | number>),
  }));

const outputs: fc.Arbitrary<CheckOutput[]> = fc
  .uniqueArray(checkName, { maxLength: 3 })
  .chain((checks) =>
    fc.tuple(
      ...checks.map((check) =>
        fc.record({
          signals: fc.array(fullSignal.map((s) => ({ ...s, check })), { maxLength: 5 }),
          couldnt: fc.boolean(),
        }).map(({ signals, couldnt }): CheckOutput => ({
          check,
          signals: couldnt ? [] : signals,
          windows: [],
          summary: {},
          ...(couldnt ? { couldntCheck: "Too little speech." } : {}),
        })),
      ),
    ),
  );

const rank = (signals: Array<{ check: CheckName; confidence: Confidence }>, couldnt: boolean) =>
  STATUS_RANK[decideStatus(signals, couldnt)];

describe("combining rule: properties", () => {
  it("a single weak or medium signal never makes the status 'Needs review'", () => {
    fc.assert(
      fc.property(checkName, fc.constantFrom<Confidence>("low", "medium"), fc.boolean(), (check, conf, couldnt) => {
        expect(decideStatus([{ check, confidence: conf }], couldnt)).not.toBe("needs_review");
      }),
    );
  });

  it("any number of weak signals never makes the status 'Needs review'", () => {
    fc.assert(
      fc.property(fc.array(checkName, { maxLength: 20 }), fc.boolean(), (checks, couldnt) => {
        expect(decideStatus(checks.map((check) => ({ check, confidence: "low" as const })), couldnt)).not.toBe("needs_review");
      }),
    );
  });

  it("medium signals from only one check never make the status 'Needs review'", () => {
    fc.assert(
      fc.property(checkName, fc.integer({ min: 1, max: 10 }), fc.boolean(), (check, n, couldnt) => {
        const signals = Array.from({ length: n }, () => ({ check, confidence: "medium" as const }));
        expect(decideStatus(signals, couldnt)).not.toBe("needs_review");
      }),
    );
  });

  it("any strong signal always makes the status 'Needs review'", () => {
    fc.assert(
      fc.property(liteList, checkName, fc.boolean(), (others, check, couldnt) => {
        expect(decideStatus([...others, { check, confidence: "high" }], couldnt)).toBe("needs_review");
      }),
    );
  });

  it("adding a signal never lowers the concern level", () => {
    fc.assert(
      fc.property(liteList, lite, fc.boolean(), (signals, extra, couldnt) => {
        expect(rank([...signals, extra], couldnt)).toBeGreaterThanOrEqual(rank(signals, couldnt));
      }),
    );
  });

  it("a check that couldn't run never lowers the concern level", () => {
    fc.assert(
      fc.property(liteList, (signals) => {
        expect(rank(signals, true)).toBeGreaterThanOrEqual(rank(signals, false));
      }),
    );
  });

  it("the order of signals doesn't matter", () => {
    fc.assert(
      fc.property(liteList, fc.boolean(), (signals, couldnt) => {
        expect(decideStatus([...signals].reverse(), couldnt)).toBe(decideStatus(signals, couldnt));
      }),
    );
  });
});

describe("trust report: properties", () => {
  it("always has one of the three statuses, never 'pass' or 'fail', and never accuses", () => {
    fc.assert(
      fc.property(outputs, fc.double({ min: 1, max: 600, noNaN: true }), (outs, sec) => {
        const r = buildReport(outs, sec);
        expect(Object.values(STATUS_LABELS)).toContain(r.statusLabel);
        const text = [r.statusLabel, r.summary, ...r.flags.map((f) => f.title), ...r.notes.map((f) => f.title)].join(" ");
        expect(text).not.toMatch(/\b(pass|passed|fail|failed|cheat\w*|fraud\w*|fake|liar|reject\w*)\b/i);
        expect(r.summary).toMatch(/A person makes every decision\.$/);
      }),
    );
  });

  it("never hides a signal: every one appears exactly once, as a flag or a note", () => {
    fc.assert(
      fc.property(outputs, (outs) => {
        const r = buildReport(outs, 60);
        expect(r.flags.length + r.notes.length).toBe(outs.flatMap((o) => o.signals).length);
        if (r.status !== "needs_review") expect(r.flags).toEqual([]);
        else expect(r.notes).toEqual([]);
      }),
    );
  });

  it("says 'No concerns' only when every check ran", () => {
    fc.assert(
      fc.property(outputs, (outs) => {
        const r = buildReport(outs, 60);
        if (r.status === "no_concerns") {
          expect(outs.length).toBeGreaterThan(0);
          expect(outs.every((o) => !o.couldntCheck)).toBe(true);
        }
      }),
    );
  });
});
