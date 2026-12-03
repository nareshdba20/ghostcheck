// Limits for what the "New check" page accepts. These are about keeping the demo fast and the
// server safe, not about detecting anything. Detection thresholds live in config/thresholds.ts.

export const LIMITS = {
  /** Biggest single upload. A 10 minute 48 kHz stereo WAV is about 115 MB. */
  maxUploadBytes: 120 * 1024 * 1024,
  /**
   * Enrollment: about 20 seconds of the real applicant reading aloud.
   * The voice model works on 8-second windows, so anything under 8 s cannot be compared.
   */
  enrollment: { minSec: 8, maxSec: 120 },
  /**
   * Interview recording. Analysis scores about 2 seconds per 4-second window on a laptop CPU,
   * so the length is capped to keep a check to a few minutes.
   */
  interview: { minSec: 8, maxSec: 600 },
  maxLabelChars: 80,
  /** The recruiter's note on their review. */
  maxReviewNoteChars: 1000,
} as const;

export type AudioKind = "enrollment" | "interview";
