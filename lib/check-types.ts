import type { CheckOutput } from "../checks/types";

export type CheckStatus = "uploaded" | "analysing" | "done" | "error";

/** Everything the worker measured for one check. Saved next to the recordings as results.json. */
export interface AnalysisResults {
  finishedAt: string;
  outputs: CheckOutput[];
}

/** Shown as a progress bar while the worker scores windows. */
export interface CheckProgress {
  /** Plain-language step name, for example "Checking for synthetic speech". */
  stage: string;
  done: number;
  total: number;
}

export interface AudioInfo {
  /** File name inside the check's folder. Always a 16 kHz mono 16-bit WAV. */
  file: string;
  durationSec: number;
}

/** One check: an enrollment clip plus an interview recording, and where the analysis has got to. */
export interface CheckRecord {
  id: string;
  /** Optional name the recruiter typed, to tell checks apart. */
  label?: string;
  createdAt: string;
  /** When the person who uploaded confirmed everyone in the recordings agreed to the check. */
  consentAt: string;
  status: CheckStatus;
  progress?: CheckProgress;
  /** Set when status is "error". Plain language, no technical detail. */
  error?: string;
  enrollment: AudioInfo;
  interview: AudioInfo;
  /** The recruiter's own decision after reviewing the report (requirement 7.4). */
  review?: Review;
}

export type ReviewOutcome = "ok" | "concern";

export interface Review {
  outcome: ReviewOutcome;
  note?: string;
  reviewedAt: string;
}
