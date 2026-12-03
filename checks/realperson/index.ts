// Real-person check (requirement 5.2, plus 2.2 for the enrollment): does the voice sound synthetic?
// Spectra-AASIST3 scores back-to-back 4-second windows. On audio longer than a minute only every
// second window is scored, which halves the time.
import { REAL_PERSON } from "../../config/thresholds";
import { SPOOF_WINDOW, type SpoofModel } from "../../worker/onnx-models";
import { speechProfile, speechSeconds } from "../../worker/vad";
import type { CheckOutput, OnProgress } from "../types";
import { windowSpans } from "../windows";
import { scoreEnrollment, scoreInterview, type SpoofWindow } from "./score";

export interface RealPersonInput {
  enrollment: Float32Array;
  interview: Float32Array;
  sampleRate: number;
}

interface Planned {
  startSec: number;
  endSec: number;
  /** true when the window will go through the model */
  score: boolean;
  skipped?: "no_speech" | "not_scored";
}

/** Which windows to score: speech only, and only every second window when the audio is longer than a minute. */
export function planWindows(audio: Float32Array, sampleRate: number, t = REAL_PERSON): Planned[] {
  const windowSec = SPOOF_WINDOW / sampleRate;
  const duration = audio.length / sampleRate;
  const profile = speechProfile(audio, sampleRate);
  const everySecond = duration > t.longAudioSec;
  return windowSpans(duration, windowSec, windowSec).map((s, i) => {
    if (everySecond && i % 2 === 1) return { ...s, score: false, skipped: "not_scored" as const };
    const speech = speechSeconds(profile, s.startSec, s.endSec) / (s.endSec - s.startSec);
    return speech >= t.minSpeechFraction ? { ...s, score: true } : { ...s, score: false, skipped: "no_speech" as const };
  });
}

export async function runRealPerson(input: RealPersonInput, model: SpoofModel, onProgress?: OnProgress): Promise<CheckOutput> {
  const { sampleRate } = input;
  const enrollPlan = planWindows(input.enrollment, sampleRate);
  const interviewPlan = planWindows(input.interview, sampleRate);
  const total = [...enrollPlan, ...interviewPlan].filter((w) => w.score).length;
  let done = 0;
  onProgress?.(0, total);

  async function scoreAll(audio: Float32Array, plan: Planned[]): Promise<SpoofWindow[]> {
    const out: SpoofWindow[] = [];
    for (const w of plan) {
      if (!w.score) {
        out.push({ startSec: w.startSec, endSec: w.endSec, margin: null, skipped: w.skipped });
        continue;
      }
      const r = await model.score(audio.subarray(Math.round(w.startSec * sampleRate), Math.round(w.endSec * sampleRate)));
      out.push({ startSec: w.startSec, endSec: w.endSec, margin: r.bonafideLogit - r.spoofLogit });
      onProgress?.(++done, total);
    }
    return out;
  }

  const enrollment = scoreEnrollment(await scoreAll(input.enrollment, enrollPlan));
  const interview = scoreInterview(await scoreAll(input.interview, interviewPlan));
  return {
    check: "realperson",
    ...interview,
    signals: [...(enrollment.signal ? [enrollment.signal] : []), ...interview.signals],
    summary: {
      ...interview.summary,
      ...enrollment.summary,
      everySecondWindow: input.interview.length / sampleRate > REAL_PERSON.longAudioSec ? "yes" : "no",
    },
  };
}
