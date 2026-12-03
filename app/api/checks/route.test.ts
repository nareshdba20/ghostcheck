import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { audioPath, readCheck } from "../../../lib/check-store";
import { wavDurationSec } from "../../../worker/wav";
import { makeWav } from "../../../test/make-wav";
import { POST } from "./route";
import { GET } from "./[id]/route";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "ghostcheck-api-"));
  process.env.DATA_DIR = dir;
});
afterEach(() => {
  delete process.env.DATA_DIR;
  rmSync(dir, { recursive: true, force: true });
});

function upload(fields: Record<string, string | Buffer>): Request {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, typeof value === "string" ? value : new File([new Uint8Array(value)], `${key}.bin`));
  }
  return new Request("http://localhost/api/checks", { method: "POST", body: form });
}

const folders = () => (existsSync(join(dir, "checks")) ? readdirSync(join(dir, "checks")) : []);

describe("POST /api/checks", () => {
  it("saves both recordings as 16 kHz mono WAV and creates a check", async () => {
    const res = await POST(
      upload({
        consent: "yes",
        label: "  Test person  ",
        // 44.1 kHz on purpose: the server must convert it to 16 kHz
        enrollment: makeWav(12, 44100),
        interview: makeWav(20, 16000, 330),
      }),
    );
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };

    const record = readCheck(id)!;
    expect(record.status).toBe("uploaded");
    expect(record.label).toBe("Test person");
    expect(record.enrollment.durationSec).toBeCloseTo(12, 0);
    expect(record.interview.durationSec).toBeCloseTo(20, 0);
    expect(wavDurationSec(audioPath(id, "enrollment.wav"))).toBeCloseTo(12, 0);
    expect(existsSync(audioPath(id, "interview.wav"))).toBe(true);
    expect(readdirSync(join(dir, "checks", id)).sort()).toEqual(["enrollment.wav", "interview.wav", "meta.json"]);
  });

  it("refuses to record anything without consent", async () => {
    const res = await POST(upload({ enrollment: makeWav(12), interview: makeWav(12) }));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/agreed/);
    expect(folders()).toEqual([]);
  });

  it("asks for a missing file", async () => {
    const res = await POST(upload({ consent: "yes", enrollment: makeWav(12) }));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/interview recording is missing/);
  });

  it("rejects a clip that is too short and keeps nothing", async () => {
    const res = await POST(upload({ consent: "yes", enrollment: makeWav(3), interview: makeWav(12) }));
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/enrollment clip is 3\.0 seconds.*at least 8/);
    expect(folders()).toEqual([]);
  });

  it("rejects a file that is not audio and keeps nothing", async () => {
    const res = await POST(
      upload({ consent: "yes", enrollment: Buffer.from("this is not audio at all, just text"), interview: makeWav(12) }),
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: string }).error).toMatch(/enrollment clip: This file could not be read as audio/);
    expect(folders()).toEqual([]);
  });
});

describe("GET /api/checks/[id]", () => {
  it("returns the check, and 404 for unknown or malformed ids", async () => {
    const created = await POST(upload({ consent: "yes", enrollment: makeWav(10), interview: makeWav(10) }));
    const { id } = (await created.json()) as { id: string };

    const ok = await GET(new Request("http://localhost"), { params: Promise.resolve({ id }) });
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as { status: string }).status).toBe("uploaded");

    for (const bad of ["00000000-0000-4000-8000-000000000000", "../../etc/passwd"]) {
      const res = await GET(new Request("http://localhost"), { params: Promise.resolve({ id: bad }) });
      expect(res.status).toBe(404);
    }
  });
});
