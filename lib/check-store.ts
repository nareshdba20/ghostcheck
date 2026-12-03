// Checks live in plain files, so the web server and the separate worker process can share them:
//   <DATA_DIR>/checks/<id>/meta.json        the CheckRecord
//   <DATA_DIR>/checks/<id>/enrollment.wav   16 kHz mono
//   <DATA_DIR>/checks/<id>/interview.wav    16 kHz mono
// DATA_DIR defaults to ./data (git-ignored). No candidate data is ever committed.
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { AnalysisResults, CheckRecord } from "./check-types";

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function isValidCheckId(id: string): boolean {
  return ID_PATTERN.test(id);
}

export function dataDir(): string {
  // The comment stops Next's build from tracing the whole project (models included) into the server bundle.
  return resolve(/* turbopackIgnore: true */ process.env.DATA_DIR ?? "data");
}

export function newCheckId(): string {
  return randomUUID();
}

/** Folder for one check. Throws on anything that is not a UUID, so an id can never escape DATA_DIR. */
export function checkDir(id: string): string {
  if (!isValidCheckId(id)) throw new Error("invalid check id");
  return join(dataDir(), "checks", id);
}

export function audioPath(id: string, file: string): string {
  return join(checkDir(id), file);
}

function writeMeta(record: CheckRecord): void {
  const dir = checkDir(record.id);
  mkdirSync(dir, { recursive: true });
  const target = join(dir, "meta.json");
  const temp = join(dir, `meta.${process.pid}.tmp`);
  writeFileSync(temp, JSON.stringify(record, null, 2));
  renameSync(temp, target); // readers never see a half-written file
}

export function createCheck(record: CheckRecord): void {
  writeMeta(record);
}

export function readCheck(id: string): CheckRecord | null {
  if (!isValidCheckId(id)) return null;
  const path = join(checkDir(id), "meta.json");
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as CheckRecord;
  } catch {
    return null; // caught mid-write: the caller will simply try again
  }
}

export function updateCheck(id: string, patch: Partial<Omit<CheckRecord, "id">>): CheckRecord {
  const current = readCheck(id);
  if (!current) throw new Error(`check ${id} not found`);
  const next = { ...current, ...patch };
  writeMeta(next);
  return next;
}

export function writeResults(id: string, results: AnalysisResults): void {
  const dir = checkDir(id);
  const temp = join(dir, `results.${process.pid}.tmp`);
  writeFileSync(temp, JSON.stringify(results, null, 2));
  renameSync(temp, join(dir, "results.json"));
}

export function readResults(id: string): AnalysisResults | null {
  if (!isValidCheckId(id)) return null;
  const path = join(checkDir(id), "results.json");
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as AnalysisResults;
  } catch {
    return null;
  }
}

/** Oldest first, so a worker handles checks in the order they arrived. */
export function listChecks(): CheckRecord[] {
  const root = join(dataDir(), "checks");
  if (!existsSync(root)) return [];
  return readdirSync(root)
    .map((id) => readCheck(id))
    .filter((r): r is CheckRecord => r !== null)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
