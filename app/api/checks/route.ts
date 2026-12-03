// POST /api/checks   multipart form: enrollment (audio), interview (audio), consent ("yes"), label (optional)
// Converts both recordings to 16 kHz mono WAV, saves them, and creates a check in status "uploaded".
// The analysis worker picks it up from there. Nothing is analysed or decided in this request.
import { mkdirSync, rmSync } from "node:fs";
import { LIMITS, type AudioKind } from "../../../config/limits";
import { AudioError, convertToWav } from "../../../lib/audio-convert";
import { audioPath, checkDir, createCheck, newCheckId } from "../../../lib/check-store";
import type { CheckRecord } from "../../../lib/check-types";

export const runtime = "nodejs";

const NAMES: Record<AudioKind, string> = { enrollment: "The enrollment clip", interview: "The interview recording" };

function fail(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

function isFile(value: FormDataEntryValue | null): value is File {
  return typeof value === "object" && value !== null && typeof (value as File).arrayBuffer === "function";
}

function cleanLabel(value: FormDataEntryValue | null): string | undefined {
  if (typeof value !== "string") return undefined;
  // eslint-disable-next-line no-control-regex
  const label = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, LIMITS.maxLabelChars);
  return label || undefined;
}

export async function POST(request: Request): Promise<Response> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > LIMITS.maxUploadBytes * 2 + 1024 * 1024) return fail(413, "These files are too large.");

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(400, "The upload could not be read. Please try again.");
  }

  if (form.get("consent") !== "yes") {
    return fail(400, "Please confirm that everyone in the recordings has agreed to the check.");
  }

  const files = {} as Record<AudioKind, File>;
  for (const kind of ["enrollment", "interview"] as const) {
    const value = form.get(kind);
    if (!isFile(value) || value.size === 0) return fail(400, `${NAMES[kind]} is missing.`);
    if (value.size > LIMITS.maxUploadBytes) {
      return fail(413, `${NAMES[kind]} is larger than ${Math.round(LIMITS.maxUploadBytes / 1024 / 1024)} MB.`);
    }
    files[kind] = value;
  }

  const id = newCheckId();
  mkdirSync(checkDir(id), { recursive: true });
  try {
    const audio = {} as Record<AudioKind, { file: string; durationSec: number }>;
    for (const kind of ["enrollment", "interview"] as const) {
      const file = `${kind}.wav`;
      let converted;
      try {
        converted = await convertToWav(Buffer.from(await files[kind].arrayBuffer()), audioPath(id, file), LIMITS[kind].maxSec);
      } catch (err) {
        if (err instanceof AudioError) throw new AudioError(`${NAMES[kind]}: ${err.message}`);
        throw err;
      }
      const { minSec, maxSec } = LIMITS[kind];
      if (converted.durationSec < minSec) {
        throw new AudioError(`${NAMES[kind]} is ${converted.durationSec.toFixed(1)} seconds long. It needs at least ${minSec} seconds.`);
      }
      if (converted.durationSec > maxSec) {
        throw new AudioError(`${NAMES[kind]} is longer than ${Math.round(maxSec / 60 * 10) / 10} minutes. Please upload a shorter clip.`);
      }
      audio[kind] = { file, durationSec: Math.round(converted.durationSec * 10) / 10 };
    }

    const now = new Date().toISOString();
    const record: CheckRecord = {
      id,
      label: cleanLabel(form.get("label")),
      createdAt: now,
      consentAt: now,
      status: "uploaded",
      enrollment: audio.enrollment,
      interview: audio.interview,
    };
    createCheck(record);
    return Response.json({ id }, { status: 201 });
  } catch (err) {
    rmSync(checkDir(id), { recursive: true, force: true }); // keep nothing from a failed upload
    if (err instanceof AudioError) return fail(400, err.message);
    console.error("upload failed", err);
    return fail(500, "Something went wrong while saving the recordings. Please try again.");
  }
}
