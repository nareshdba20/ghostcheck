// Runs the checks on two audio files from the command line and prints every window. Use it to try
// the checks on your own recordings and to tune config/thresholds.ts.
//   npm run analyse -- enrollment.m4a interview.webm
//   npm run analyse -- enrollment.wav interview.wav --json     (machine-readable output)
//   npm run analyse -- enrollment.wav interview.wav --voice-only (skip the synthetic-voice check, which
//                                                                takes 1-2 minutes to load)
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatTime } from "../checks/format";
import { convertToWav } from "../lib/audio-convert";
import { analyse } from "./pipeline";
import { readWav } from "./wav";

async function load(path: string, temp: string, name: string): Promise<Float32Array> {
  const out = join(temp, `${name}.wav`);
  await convertToWav(readFileSync(path), out, 3600);
  return readWav(out).samples;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const files = args.filter((a) => !a.startsWith("--"));
  if (files.length !== 2) {
    console.error("usage: npm run analyse -- <enrollment audio> <interview audio> [--json]");
    process.exit(1);
  }
  const temp = mkdtempSync(join(tmpdir(), "ghostcheck-analyse-"));
  try {
    const enrollment = await load(files[0], temp, "enrollment");
    const interview = await load(files[1], temp, "interview");
    let lastStage = "";
    const outputs = await analyse(
      enrollment,
      interview,
      (p) => {
        if (p.stage !== lastStage) process.stderr.write(`\n${p.stage}\n`);
        lastStage = p.stage;
        if (p.total) process.stderr.write(`\r  ${p.done} / ${p.total}`);
      },
      args.includes("--voice-only") ? { checks: ["sameperson"] } : {},
    );
    process.stderr.write("\n");

    if (args.includes("--json")) {
      console.log(JSON.stringify(outputs, null, 2));
      return;
    }
    for (const o of outputs) {
      console.log(`\n=== ${o.check}`);
      console.log("summary:", JSON.stringify(o.summary));
      for (const w of o.windows) {
        console.log(`  ${formatTime(w.startSec).padStart(5)}-${formatTime(w.endSec).padEnd(5)}  ${w.value === null ? "  -  " : w.value.toFixed(3)}  ${w.state}`);
      }
      if (o.couldntCheck) console.log(`COULDN'T CHECK: ${o.couldntCheck}`);
      if (!o.signals.length && !o.couldntCheck) console.log("no flags");
      for (const s of o.signals) console.log(`FLAG ${s.kind} [${s.confidence}, score ${s.score}] ${s.reason}`);
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(`ERROR: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
