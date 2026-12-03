// Runs every check on one enrollment + interview pair. Used by the worker and by the command-line tool.
// Each model is loaded once per process and kept in memory. The worker loads both at start-up
// (warmModels); the command-line tool loads them on first use.
import { runRealPerson } from "../checks/realperson";
import { runSamePerson } from "../checks/sameperson";
import type { CheckName, CheckOutput } from "../checks/types";
import { SAMPLE_RATE, SpeakerModel, SpoofModel } from "./onnx-models";

export interface Stage {
  /** Plain-language step name, shown above the progress bar. */
  stage: string;
  done: number;
  total: number;
}
export type OnStage = (p: Stage) => void;

/** Loads a model once; if loading fails, the next call tries again. */
function once<T>(load: () => Promise<T>): { get: () => Promise<T>; ready: () => boolean } {
  let promise: Promise<T> | null = null;
  let loaded = false;
  return {
    get() {
      promise ??= load().then(
        (m) => ((loaded = true), m),
        (err) => {
          promise = null;
          throw err;
        },
      );
      return promise;
    },
    ready: () => loaded,
  };
}

const speaker = once(() => SpeakerModel.load());
const spoof = once(() => SpoofModel.load());

export const speakerModel = speaker.get;
export const spoofModel = spoof.get;

/**
 * Loads both models once, at worker start-up, so no check waits for them later.
 * They load one after the other: building the Spectra-AASIST3 session blocks this Node process for
 * 1-2 minutes, so it can't usefully happen "in the background". The web server is a separate process
 * and keeps accepting uploads meanwhile; they wait in the queue.
 * If the synthetic-voice model fails to load, the worker still runs; that check then says "Couldn't check".
 */
export async function warmModels(): Promise<void> {
  let t = Date.now();
  await speaker.get();
  console.log(`[models] voice-match model ready (${((Date.now() - t) / 1000).toFixed(1)} s)`);
  console.log("[models] loading the synthetic-voice model, 1-2 minutes ...");
  t = Date.now();
  try {
    await spoof.get();
    console.log(`[models] synthetic-voice model ready (${((Date.now() - t) / 1000).toFixed(0)} s)`);
  } catch (err) {
    console.error("[models] synthetic-voice model failed to load:", err instanceof Error ? err.message : err);
  }
}

export interface AnalyseOptions {
  /** Which checks to run. Default: all. */
  checks?: CheckName[];
}

export async function analyse(
  enrollment: Float32Array,
  interview: Float32Array,
  onStage?: OnStage,
  opts: AnalyseOptions = {},
): Promise<CheckOutput[]> {
  const run = (c: CheckName) => !opts.checks || opts.checks.includes(c);
  const input = { enrollment, interview, sampleRate: SAMPLE_RATE };
  const outputs: CheckOutput[] = [];

  if (run("sameperson")) {
    const stage = "Comparing the voice with the enrollment";
    onStage?.({ stage, done: 0, total: 0 });
    outputs.push(await runSamePerson(input, await speakerModel(), (done, total) => onStage?.({ stage, done, total })));
  }

  if (run("realperson")) {
    let model: SpoofModel | null = null;
    try {
      if (!spoof.ready()) onStage?.({ stage: "Loading the synthetic-voice model (only after a restart, 1-2 minutes)", done: 0, total: 0 });
      model = await spoofModel();
    } catch (err) {
      console.error("[pipeline] synthetic-voice model unavailable:", err instanceof Error ? err.message : err);
    }
    if (model) {
      const stage = "Checking for a synthetic voice";
      outputs.push(await runRealPerson(input, model, (done, total) => onStage?.({ stage, done, total })));
    } else {
      outputs.push({
        check: "realperson",
        signals: [],
        windows: [],
        summary: {},
        couldntCheck: "The synthetic-voice model isn't available on the server right now, so this part wasn't checked.",
      });
    }
  }

  return outputs;
}
