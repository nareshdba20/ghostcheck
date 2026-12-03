// Pure scoring for the synthetic-voice check: per-window model margins in, Signals out.
// No model here, so every rule can be unit-tested.
import { REAL_PERSON } from "../../config/thresholds";
import { clamp01, formatTime, mean, round } from "../format";
import type { CheckOutput, Signal, WindowScore } from "../types";

export interface SpoofWindow {
  startSec: number;
  endSec: number;
  /**
   * Spectra-AASIST3 "real" logit minus "synthetic" logit. Positive sounds like a real voice.
   * null when the window was not scored: too little speech, or skipped to save time on long audio.
   */
  margin: number | null;
  /** Why margin is null. */
  skipped?: "no_speech" | "not_scored";
}

type Thresholds = typeof REAL_PERSON;

export const SYNTHETIC_CAUSES = [
  "Heavy compression or a very poor connection (for example a bad phone line or low-bandwidth call).",
  "Noise suppression, voice effects or audio filters in the call app or headset.",
  "Audio played back through speakers, such as a video or a colleague's recording in the background.",
];

export const SYNTHETIC_ENROLLMENT_CAUSES = [
  "Heavy compression or noise suppression on the device used for the enrollment.",
  "The enrollment was recorded from a speaker or a video instead of a live microphone.",
];

function stateOf(w: SpoofWindow, t: Thresholds): string {
  if (w.margin === null) return w.skipped ?? "no_speech";
  if (w.margin >= t.realAbove) return "real";
  if (w.margin < t.syntheticBelow) return "synthetic";
  return "unclear";
}

type Scored = SpoofWindow & { margin: number };

function summarise(windows: WindowScore[], scored: Scored[]) {
  const count = (state: string) => windows.filter((w) => w.state === state).length;
  return {
    scoredWindows: scored.length,
    realWindows: count("real"),
    unclearWindows: count("unclear"),
    syntheticWindows: count("synthetic"),
    noSpeechWindows: count("no_speech"),
    notScoredWindows: count("not_scored"),
    meanMargin: scored.length ? round(mean(scored.map((w) => w.margin)), 2) : "n/a",
  };
}

/** Requirement 5.2: flag only when several scored windows in a row sound synthetic. */
export function scoreInterview(input: SpoofWindow[], t: Thresholds = REAL_PERSON): Omit<CheckOutput, "check"> {
  const windows: WindowScore[] = input.map((w) => ({
    startSec: w.startSec,
    endSec: w.endSec,
    value: w.margin === null ? null : round(w.margin, 2),
    state: stateOf(w, t),
  }));
  const scored = input.filter((w): w is Scored => w.margin !== null);
  const summary = summarise(windows, scored);

  if (scored.length < t.minRunWindows) {
    return {
      signals: [],
      windows,
      summary,
      couldntCheck: `The interview has too little clear speech to check for a synthetic voice (${scored.length} usable ${scored.length === 1 ? "stretch" : "stretches"}; at least ${t.minRunWindows} are needed).`,
    };
  }

  const signals: Signal[] = [];
  let run: Scored[] = [];
  const flush = () => {
    if (run.length >= t.minRunWindows) {
      const margins = run.map((w) => w.margin);
      const avg = mean(margins);
      const startSec = run[0].startSec;
      const endSec = run[run.length - 1].endSec;
      signals.push({
        check: "realperson",
        kind: "synthetic_voice",
        score: round(0.5 * clamp01((t.syntheticBelow - avg) / (t.syntheticBelow - t.strongBelow)) + 0.5 * clamp01(run.length / t.strongRunWindows), 2),
        confidence: endSec - startSec >= t.strongRunSec && avg < t.strongBelow ? "high" : "medium",
        startSec,
        endSec,
        reason: `From ${formatTime(startSec)} to ${formatTime(endSec)} the voice sounds synthetic or machine-generated (${run.length} stretches in a row; average model score ${avg.toFixed(1)}, where below ${t.syntheticBelow} leans synthetic).`,
        innocentCauses: SYNTHETIC_CAUSES,
        evidence: {
          windowsInARow: run.length,
          meanMargin: round(avg, 2),
          lowestMargin: round(Math.min(...margins), 2),
          syntheticBelow: t.syntheticBelow,
        },
      });
    }
    run = [];
  };
  for (const w of scored) {
    if (w.margin < t.syntheticBelow) run.push(w);
    else flush(); // a "real" or "unclear" window ends the run
  }
  flush();
  return { signals, windows, summary };
}

/**
 * Requirement 2.2: the enrollment is the reference everything is compared with, so check it too.
 * Flags when most of its scored windows sound synthetic. Times are positions in the enrollment clip.
 */
export function scoreEnrollment(input: SpoofWindow[], t: Thresholds = REAL_PERSON): { signal?: Signal; summary: Record<string, number | string> } {
  const scored = input.filter((w): w is Scored => w.margin !== null);
  const synthetic = scored.filter((w) => w.margin < t.syntheticBelow);
  const summary = {
    enrollmentScoredWindows: scored.length,
    enrollmentSyntheticWindows: synthetic.length,
    enrollmentMeanMargin: scored.length ? round(mean(scored.map((w) => w.margin)), 2) : "n/a",
  };
  const share = scored.length ? synthetic.length / scored.length : 0;
  if (synthetic.length < t.enrollmentMinSyntheticWindows || share < t.enrollmentSyntheticShare) return { summary };

  const avg = mean(synthetic.map((w) => w.margin));
  return {
    summary,
    signal: {
      check: "realperson",
      kind: "synthetic_enrollment",
      score: round(clamp01(share), 2),
      confidence: share >= 0.8 && avg < t.strongBelow ? "high" : "medium",
      // the enrollment is a separate clip, so this flag has no position in the interview recording
      startSec: 0,
      endSec: 0,
      reason: `The enrollment clip itself sounds synthetic in ${synthetic.length} of ${scored.length} stretches, so the voice it gives may not be a trustworthy reference. A new enrollment clip would help.`,
      innocentCauses: SYNTHETIC_ENROLLMENT_CAUSES,
      evidence: {
        clip: "enrollment",
        syntheticWindows: synthetic.length,
        scoredWindows: scored.length,
        meanMargin: round(avg, 2),
        syntheticBelow: t.syntheticBelow,
      },
    },
  };
}
