// What every check returns. A check only describes what it measured; it never decides.
// The report (report/) combines Signals from all checks into "No concerns", "Needs review" or "Couldn't check".

export type CheckName = "sameperson" | "realperson" | "ownanswers";
export type Confidence = "low" | "medium" | "high";

export interface Signal {
  check: CheckName;
  /** For example "voice_mismatch", "voice_swap", "synthetic_voice". */
  kind: string;
  /** 0..1, how strong the concern is. */
  score: number;
  confidence: Confidence;
  /** Where in the interview recording it happened. */
  startSec: number;
  endSec: number;
  /** One neutral, plain-language sentence for the recruiter. Never "cheater" or "fraud". */
  reason: string;
  /** Known reasons a real, honest person could trigger this flag. Shown next to the flag. */
  innocentCauses: string[];
  /** The numbers behind the flag. */
  evidence: Record<string, number | string>;
}

/** One analysed stretch of the interview, for the timeline bar. */
export interface WindowScore {
  startSec: number;
  endSec: number;
  /** The measured value (for example voice similarity), or null when there was nothing to measure. */
  value: number | null;
  /** For example "match", "unclear", "mismatch", "no_speech". */
  state: string;
}

export interface CheckOutput {
  check: CheckName;
  signals: Signal[];
  windows: WindowScore[];
  /** Set when the check could not run properly, in plain language. Leads to "Couldn't check", never to a flag. */
  couldntCheck?: string;
  /** Headline numbers, for the report and for tuning. */
  summary: Record<string, number | string>;
}

export type OnProgress = (done: number, total: number) => void;
