// Runs every check on one enrollment + interview pair. Used by the worker and by the command-line tool.
// Models are loaded once per process and kept in memory (Spectra-AASIST3 takes 1-2 minutes to load).
import { runSamePerson } from "../checks/sameperson";
import type { CheckOutput } from "../checks/types";
import { SAMPLE_RATE, SpeakerModel } from "./onnx-models";

export interface Stage {
  /** Plain-language step name, shown above the progress bar. */
  stage: string;
  done: number;
  total: number;
}
export type OnStage = (p: Stage) => void;

let speaker: Promise<SpeakerModel> | null = null;

/** The voiceprint model, loaded on first use and then reused for every check. */
export function speakerModel(): Promise<SpeakerModel> {
  speaker ??= SpeakerModel.load().catch((err) => {
    speaker = null; // allow a retry after, for example, the model files are downloaded
    throw err;
  });
  return speaker;
}

export async function analyse(enrollment: Float32Array, interview: Float32Array, onStage?: OnStage): Promise<CheckOutput[]> {
  const outputs: CheckOutput[] = [];

  const stage = "Comparing the voice with the enrollment";
  onStage?.({ stage, done: 0, total: 0 });
  outputs.push(
    await runSamePerson({ enrollment, interview, sampleRate: SAMPLE_RATE }, await speakerModel(), (done, total) =>
      onStage?.({ stage, done, total }),
    ),
  );

  return outputs;
}
