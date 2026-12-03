// Pure scoring for the same-person voice check: per-window similarities in, Signals out.
// No models here, so every rule can be unit-tested.
import { SAME_PERSON } from "../../config/thresholds";
import { clamp01, formatTime, mean, round } from "../format";
import type { CheckOutput, Confidence, Signal, WindowScore } from "../types";

export interface VoiceWindow {
  startSec: number;
  endSec: number;
  /** Cosine similarity with the enrollment voice, or null when the window had too little speech. */
  similarity: number | null;
}

type Thresholds = typeof SAME_PERSON;

export const MISMATCH_CAUSES = [
  "A different microphone, headset or room than in the enrollment, or phone-quality audio.",
  "A cold, a sore throat, or a very different way of speaking (reading aloud versus talking freely).",
  "Background noise, music, or someone else talking over the candidate.",
  "The interviewer's voice, if both sides of the call are in one recording.",
];

export const SWAP_CAUSES = [
  "The interviewer talking for a long stretch, if both sides of the call are in one recording.",
  "Switching microphone or headset partway through, or moving to a noisier room.",
  "A long section of reading aloud next to a section of free conversation.",
];

function stateOf(sim: number | null, t: Thresholds): string {
  if (sim === null) return "no_speech";
  if (sim >= t.matchAbove) return "match";
  if (sim < t.mismatchBelow) return "mismatch";
  return "unclear";
}

export function scoreVoiceWindows(input: VoiceWindow[], t: Thresholds = SAME_PERSON): Omit<CheckOutput, "check"> {
  const windows: WindowScore[] = input.map((w) => ({
    startSec: w.startSec,
    endSec: w.endSec,
    value: w.similarity === null ? null : round(w.similarity),
    state: stateOf(w.similarity, t),
  }));
  const compared = input.filter((w) => w.similarity !== null) as Array<VoiceWindow & { similarity: number }>;
  const sims = compared.map((w) => w.similarity);
  const count = (state: string) => windows.filter((w) => w.state === state).length;
  const summary = {
    comparedWindows: compared.length,
    matchWindows: count("match"),
    unclearWindows: count("unclear"),
    mismatchWindows: count("mismatch"),
    noSpeechWindows: count("no_speech"),
    meanSimilarity: compared.length ? round(mean(sims)) : "n/a",
  };

  if (compared.length < t.minRunWindows) {
    return {
      signals: [],
      windows,
      summary,
      couldntCheck: `The interview has too little clear speech to compare with the enrollment (${compared.length} usable ${compared.length === 1 ? "stretch" : "stretches"} of ${t.windowSec} seconds; at least ${t.minRunWindows} are needed).`,
    };
  }

  return { signals: [...mismatchRuns(compared, t), ...swapPoint(compared, t)], windows, summary };
}

/** Requirement 4.2: flag only stretches where several compared windows in a row don't match. */
function mismatchRuns(compared: Array<VoiceWindow & { similarity: number }>, t: Thresholds): Signal[] {
  const signals: Signal[] = [];
  let run: Array<VoiceWindow & { similarity: number }> = [];
  const flush = () => {
    if (run.length >= t.minRunWindows) {
      const sims = run.map((w) => w.similarity);
      const avg = mean(sims);
      const startSec = run[0].startSec;
      const endSec = run[run.length - 1].endSec;
      const strong = endSec - startSec >= t.strongRunSec && avg < t.strongBelow;
      signals.push({
        check: "sameperson",
        kind: "voice_mismatch",
        score: round(0.5 * clamp01(1 - avg / t.mismatchBelow) + 0.5 * clamp01(run.length / t.strongRunWindows), 2),
        confidence: (strong ? "high" : "medium") as Confidence,
        startSec,
        endSec,
        reason: `From ${formatTime(startSec)} to ${formatTime(endSec)} the voice doesn't match the enrollment voice (average similarity ${avg.toFixed(2)} over ${run.length} stretches in a row).`,
        innocentCauses: MISMATCH_CAUSES,
        evidence: {
          windowsInARow: run.length,
          meanSimilarity: round(avg),
          lowestSimilarity: round(Math.min(...sims)),
          mismatchBelow: t.mismatchBelow,
        },
      });
    }
    run = [];
  };
  for (const w of compared) {
    if (w.similarity < t.mismatchBelow) run.push(w);
    else flush(); // a "match" or "unclear" window ends the run: only clear, sustained mismatches count
  }
  flush();
  return signals;
}

/** Requirement 4.3: the point where the voice match changes sharply, in either direction. */
function swapPoint(compared: Array<VoiceWindow & { similarity: number }>, t: Thresholds): Signal[] {
  const sims = compared.map((w) => w.similarity);
  let best: { k: number; before: number; after: number; change: number } | null = null;
  for (let k = t.swapMinSideWindows; k <= sims.length - t.swapMinSideWindows; k++) {
    const before = mean(sims.slice(0, k));
    const after = mean(sims.slice(k));
    const change = Math.abs(after - before);
    const high = Math.max(before, after);
    const low = Math.min(before, after);
    // one side must clearly match the enrollment and the other must clearly not
    if (change >= t.swapMinChange && high >= t.matchAbove && low < t.mismatchBelow && (!best || change > best.change)) {
      best = { k, before, after, change };
    }
  }
  if (!best) return [];

  const last = compared[best.k - 1];
  const next = compared[best.k];
  const startSec = (last.startSec + last.endSec) / 2;
  const endSec = (next.startSec + next.endSec) / 2;
  const strongSides = best.k >= t.minRunWindows && sims.length - best.k >= t.minRunWindows;
  const lostMatch = best.after < best.before;
  return [
    {
      check: "sameperson",
      kind: "voice_swap",
      score: round(clamp01(best.change / t.swapStrongChange), 2),
      confidence: best.change >= t.swapStrongChange && strongSides ? "high" : "medium",
      startSec,
      endSec,
      reason: lostMatch
        ? `Possible mid-interview swap around ${formatTime(startSec)}: before it the voice matches the enrollment (average ${best.before.toFixed(2)}), after it the voice doesn't (average ${best.after.toFixed(2)}).`
        : `Possible mid-interview swap around ${formatTime(startSec)}: before it the voice doesn't match the enrollment (average ${best.before.toFixed(2)}), after it the voice does (average ${best.after.toFixed(2)}).`,
      innocentCauses: SWAP_CAUSES,
      evidence: {
        meanBefore: round(best.before),
        meanAfter: round(best.after),
        change: round(best.change),
        windowsBefore: best.k,
        windowsAfter: sims.length - best.k,
      },
    },
  ];
}
