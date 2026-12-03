// Same-person check (requirement 4.2 and 4.3): is the interview voice the enrollment voice all the way through?
// ECAPA-TDNN voiceprints of 8-second windows, compared with the enrollment by cosine similarity.
import { SAME_PERSON } from "../../config/thresholds";
import { cosineSimilarity, type SpeakerModel } from "../../worker/onnx-models";
import { speechProfile, speechSeconds } from "../../worker/vad";
import { round } from "../format";
import type { CheckOutput, OnProgress } from "../types";
import { scoreVoiceWindows, type VoiceWindow } from "./score";

export interface SamePersonInput {
  enrollment: Float32Array;
  interview: Float32Array;
  sampleRate: number;
}

interface Span {
  startSec: number;
  endSec: number;
  speechSec: number;
}

/** Window positions over a recording. The last window is pulled back to end exactly at the end of the audio. */
export function windowSpans(durationSec: number, windowSec: number, hopSec: number): Array<{ startSec: number; endSec: number }> {
  if (durationSec <= windowSec) return [{ startSec: 0, endSec: durationSec }];
  const spans: Array<{ startSec: number; endSec: number }> = [];
  let start = 0;
  for (; start + windowSec <= durationSec; start += hopSec) spans.push({ startSec: start, endSec: start + windowSec });
  const lastEnd = spans[spans.length - 1].endSec;
  if (durationSec - lastEnd > 1) spans.push({ startSec: durationSec - windowSec, endSec: durationSec });
  return spans;
}

function spansWithSpeech(audio: Float32Array, sampleRate: number): Span[] {
  const profile = speechProfile(audio, sampleRate);
  return windowSpans(audio.length / sampleRate, SAME_PERSON.windowSec, SAME_PERSON.hopSec).map((s) => ({
    ...s,
    speechSec: speechSeconds(profile, s.startSec, s.endSec),
  }));
}

const slice = (audio: Float32Array, rate: number, s: { startSec: number; endSec: number }) =>
  audio.subarray(Math.round(s.startSec * rate), Math.round(s.endSec * rate));

const usable = (s: Span) => s.speechSec >= SAME_PERSON.minSpeechFraction * (s.endSec - s.startSec);

function normalise(v: Float32Array): Float32Array {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return v.map((x) => x / n);
}

export async function runSamePerson(input: SamePersonInput, model: SpeakerModel, onProgress?: OnProgress): Promise<CheckOutput> {
  const { sampleRate } = input;
  const enrollSpans = spansWithSpeech(input.enrollment, sampleRate);
  const interviewSpans = spansWithSpeech(input.interview, sampleRate);
  const enrollSpeech = speechSeconds(speechProfile(input.enrollment, sampleRate), 0, input.enrollment.length / sampleRate);

  if (enrollSpeech < SAME_PERSON.minEnrollmentSpeechSec) {
    return {
      check: "sameperson",
      signals: [],
      windows: [],
      summary: { enrollmentSpeechSec: round(enrollSpeech, 1) },
      couldntCheck: `The enrollment clip has only ${enrollSpeech.toFixed(1)} seconds of clear speech, so there is no reliable voice to compare with. Ask for a new enrollment clip.`,
    };
  }

  const enrollUse = enrollSpans.filter(usable);
  const total = Math.max(1, enrollUse.length) + interviewSpans.filter(usable).length;
  let done = 0;
  const tick = () => onProgress?.(++done, total);

  // Enrollment voiceprint: the average of its windows' voiceprints (each scaled to length 1), so it is
  // built from the same window length as the interview. A short or patchy clip falls back to the whole clip.
  let reference: Float32Array;
  if (enrollUse.length) {
    const sum = new Float32Array(192);
    for (const s of enrollUse) {
      const e = normalise(await model.embed(slice(input.enrollment, sampleRate, s)));
      for (let i = 0; i < sum.length; i++) sum[i] += e[i];
      tick();
    }
    reference = normalise(sum);
  } else {
    reference = normalise(await model.embed(input.enrollment));
    tick();
  }

  const voiceWindows: VoiceWindow[] = [];
  for (const s of interviewSpans) {
    if (!usable(s)) {
      voiceWindows.push({ startSec: s.startSec, endSec: s.endSec, similarity: null });
      continue;
    }
    const e = await model.embed(slice(input.interview, sampleRate, s));
    voiceWindows.push({ startSec: s.startSec, endSec: s.endSec, similarity: cosineSimilarity(reference, e) });
    tick();
  }

  const scored = scoreVoiceWindows(voiceWindows);
  return {
    check: "sameperson",
    ...scored,
    summary: { ...scored.summary, enrollmentSpeechSec: round(enrollSpeech, 1), enrollmentWindows: enrollUse.length },
  };
}
