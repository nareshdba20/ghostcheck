import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkDir, createCheck, isValidCheckId, listChecks, newCheckId, readCheck, updateCheck } from "./check-store";
import type { CheckRecord } from "./check-types";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ghostcheck-store-"));
  process.env.DATA_DIR = dir;
});
afterEach(() => {
  delete process.env.DATA_DIR;
  rmSync(dir, { recursive: true, force: true });
});

function record(createdAt = "2026-12-03T10:00:00.000Z"): CheckRecord {
  return {
    id: newCheckId(),
    createdAt,
    consentAt: createdAt,
    status: "uploaded",
    enrollment: { file: "enrollment.wav", durationSec: 20 },
    interview: { file: "interview.wav", durationSec: 45 },
  };
}

describe("check store", () => {
  it("saves and reads a check", () => {
    const r = record();
    createCheck(r);
    expect(readCheck(r.id)).toEqual(r);
  });

  it("updates status and progress without losing other fields", () => {
    const r = record();
    createCheck(r);
    updateCheck(r.id, { status: "analysing", progress: { stage: "Scoring", done: 3, total: 10 } });
    const after = readCheck(r.id)!;
    expect(after.status).toBe("analysing");
    expect(after.progress).toEqual({ stage: "Scoring", done: 3, total: 10 });
    expect(after.interview.durationSec).toBe(45);
  });

  it("returns null for a check that does not exist", () => {
    expect(readCheck(newCheckId())).toBeNull();
  });

  it("refuses ids that could point outside the data folder", () => {
    for (const bad of ["..", "../secret", "a/b", "..\\x", "", "not-a-uuid"]) {
      expect(isValidCheckId(bad)).toBe(false);
      expect(readCheck(bad)).toBeNull();
      expect(() => checkDir(bad)).toThrow();
    }
  });

  it("lists checks oldest first", () => {
    const late = record("2026-12-03T12:00:00.000Z");
    const early = record("2026-12-03T09:00:00.000Z");
    createCheck(late);
    createCheck(early);
    expect(listChecks().map((c) => c.id)).toEqual([early.id, late.id]);
  });
});
