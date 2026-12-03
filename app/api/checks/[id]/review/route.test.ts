import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCheck, newCheckId, readCheck } from "../../../../../lib/check-store";
import type { CheckRecord, CheckStatus } from "../../../../../lib/check-types";
import { POST } from "./route";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ghostcheck-review-"));
  process.env.DATA_DIR = dir;
});
afterEach(() => {
  delete process.env.DATA_DIR;
  rmSync(dir, { recursive: true, force: true });
});

function check(status: CheckStatus): string {
  const now = new Date().toISOString();
  const r: CheckRecord = {
    id: newCheckId(), createdAt: now, consentAt: now, status,
    enrollment: { file: "enrollment.wav", durationSec: 20 }, interview: { file: "interview.wav", durationSec: 45 },
  };
  createCheck(r);
  return r.id;
}

const post = (id: string, body: unknown) =>
  POST(new Request("http://localhost", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }), {
    params: Promise.resolve({ id }),
  });

describe("POST /api/checks/[id]/review", () => {
  it("saves 'Reviewed: concern' with a note", async () => {
    const id = check("done");
    const res = await post(id, { outcome: "concern", note: "  Voice changes at 0:24, asked for a second call.  " });
    expect(res.status).toBe(200);
    expect(readCheck(id)!.review).toMatchObject({ outcome: "concern", note: "Voice changes at 0:24, asked for a second call." });
  });

  it("lets the recruiter change the review, and drops an empty note", async () => {
    const id = check("done");
    await post(id, { outcome: "concern", note: "first look" });
    await post(id, { outcome: "ok", note: "   " });
    const review = readCheck(id)!.review!;
    expect(review.outcome).toBe("ok");
    expect(review.note).toBeUndefined();
  });

  it("can review a check that couldn't finish", async () => {
    expect((await post(check("error"), { outcome: "ok" })).status).toBe(200);
  });

  it("refuses while the check is still being analysed", async () => {
    for (const status of ["uploaded", "analysing"] as const) {
      const id = check(status);
      expect((await post(id, { outcome: "ok" })).status).toBe(409);
      expect(readCheck(id)!.review).toBeUndefined();
    }
  });

  it("rejects anything other than the two outcomes", async () => {
    const id = check("done");
    for (const body of [{ outcome: "pass" }, { outcome: "reject" }, {}, "not json", { outcome: "ok", note: 42 }]) {
      expect((await post(id, body)).status).toBe(400);
    }
    expect(readCheck(id)!.review).toBeUndefined();
  });

  it("rejects an over-long note and strips control characters", async () => {
    const id = check("done");
    expect((await post(id, { outcome: "ok", note: "x".repeat(1001) })).status).toBe(400);
    await post(id, { outcome: "ok", note: "line one\nline two\u0007" });
    expect(readCheck(id)!.review!.note).toBe("line one\nline two");
  });

  it("returns 404 for an unknown or malformed id", async () => {
    expect((await post(newCheckId(), { outcome: "ok" })).status).toBe(404);
    expect((await post("../../etc", { outcome: "ok" })).status).toBe(404);
  });
});
