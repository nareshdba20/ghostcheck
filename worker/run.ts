// The analysis worker: a long-running process, separate from the web server, that picks up uploaded
// checks one at a time and analyses them. Models load once and stay in memory.
//   npm run worker            keep running, check for new uploads every 2 seconds
//   npm run worker -- --once  analyse whatever is waiting, then exit (handy for testing)
import { audioPath, listChecks, readCheck, updateCheck, writeResults } from "../lib/check-store";
import { SAMPLE_RATE } from "./onnx-models";
import { analyse, warmModels } from "./pipeline";
import { readWav } from "./wav";

const POLL_MS = 2000;
/** Write progress to disk at most this often, so a long check doesn't hammer the disk. */
const PROGRESS_EVERY_MS = 400;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function loadAudio(id: string, file: string): Float32Array {
  const { samples, sampleRate } = readWav(audioPath(id, file));
  if (sampleRate !== SAMPLE_RATE) throw new Error(`${file} is ${sampleRate} Hz, expected ${SAMPLE_RATE}`);
  return samples;
}

async function processCheck(id: string): Promise<void> {
  const record = readCheck(id);
  if (!record || record.status !== "uploaded") return;
  updateCheck(id, { status: "analysing", progress: { stage: "Starting", done: 0, total: 0 } });
  const started = Date.now();
  console.log(`[worker] ${id}: analysing (${record.interview.durationSec} s interview)`);
  try {
    const enrollment = loadAudio(id, record.enrollment.file);
    const interview = loadAudio(id, record.interview.file);

    let lastWrite = 0;
    const outputs = await analyse(enrollment, interview, (p) => {
      const now = Date.now();
      if (now - lastWrite < PROGRESS_EVERY_MS && p.done !== p.total && p.done !== 0) return;
      lastWrite = now;
      try {
        updateCheck(id, { progress: p });
      } catch (err) {
        // progress is only for the progress bar: a failed write must never stop the analysis
        console.warn(`[worker] ${id}: could not save progress (${err instanceof Error ? err.message : err})`);
      }
    });

    writeResults(id, { finishedAt: new Date().toISOString(), outputs });
    updateCheck(id, { status: "done", progress: undefined });
    const flags = outputs.reduce((n, o) => n + o.signals.length, 0);
    console.log(`[worker] ${id}: done in ${((Date.now() - started) / 1000).toFixed(1)} s, ${flags} flag(s)`);
  } catch (err) {
    console.error(`[worker] ${id}: failed`, err);
    updateCheck(id, {
      status: "error",
      progress: undefined,
      error: "The analysis could not finish, so this recording has not been checked.",
    });
  }
}

async function main(): Promise<void> {
  const once = process.argv.includes("--once");

  // A check left half-done by a crash or restart is simply analysed again from the start.
  for (const c of listChecks()) {
    if (c.status === "analysing") updateCheck(c.id, { status: "uploaded", progress: undefined });
  }

  // Load the models once, up front, and keep them in memory (about 2 minutes, once per start-up).
  // Uploads that arrive meanwhile wait in the queue.
  await warmModels();
  console.log(`[worker] ready. Watching for uploads${once ? " (single pass)" : ""}.`);

  for (;;) {
    const waiting = listChecks().filter((c) => c.status === "uploaded");
    for (const c of waiting) await processCheck(c.id);
    if (once) break;
    await sleep(POLL_MS);
  }
}

main().catch((err) => {
  console.error(`[worker] could not start: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
