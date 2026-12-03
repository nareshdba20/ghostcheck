// Every detection threshold lives in this one file. Each value says what data it was checked against.
//
// STATUS: STARTING VALUES, NOT TUNED. So far they have only been checked against a handful of clips:
//   - two real speakers from public VoxCeleb samples (4 s and 18 s)
//   - two Windows text-to-speech voices (30 s each)
// Before trusting them, run the checks on the team's own consented recordings (normal, phone audio,
// accents, a noisy room) and adjust. That is task 13 in tasks.md ("measure false positives").

/** Decides which 25 ms frames contain speech, so silence and pauses are never compared. */
export const VOICE_ACTIVITY = {
  frameSec: 0.025,
  hopSec: 0.01,
  /** Anything quieter than this is never speech (dB relative to full scale). */
  absMinDb: -60,
  /** A frame is speech when it is this much louder than the recording's own quiet level... */
  aboveNoiseDb: 10,
  /** ...where the quiet level is the 10th-percentile frame loudness of the whole recording. */
  noisePercentile: 0.1,
} as const;

/** Same-person check: does the interview voice match the enrollment voice? (ECAPA-TDNN, cosine similarity) */
export const SAME_PERSON = {
  /** Requirement 4.2: 8-second windows. A 4-second hop means each moment is covered by two windows. */
  windowSec: 8,
  hopSec: 4,
  /** A window is compared only if at least 40% of it (3.2 s) is speech. Fewer pauses are flagged that way. */
  minSpeechFraction: 0.4,
  /** The enrollment needs this much clear speech, or the check says "Couldn't check". */
  minEnrollmentSpeechSec: 6,

  /**
   * Similarity at or above this counts as "match".
   * Checked on: the same real speaker, two 9 s halves of one clip: 0.70.
   */
  matchAbove: 0.4,
  /**
   * Similarity below this counts as "mismatch". Between the two is "unclear" and never flags.
   * Checked on: two different real speakers: 0.01 to 0.02. Two different TTS voices: 0.20 to 0.23.
   * Real speaker vs a TTS voice: 0.02 to 0.13. SpeechBrain's own default verification threshold for
   * this model is 0.25, on full-length utterances.
   */
  mismatchBelow: 0.25,
  /** Requirement 4.2: flag only when this many compared windows in a row are "mismatch" (4 = 20 s of audio). */
  minRunWindows: 4,
  /** A run this long, with an average below strongBelow, is "high" confidence. */
  strongRunWindows: 8,
  strongBelow: 0.15,

  /** Requirement 4.3, mid-interview swap: each side of the change needs at least this many compared windows... */
  swapMinSideWindows: 3,
  /** ...and the average similarity must change by at least this much across it. */
  swapMinChange: 0.3,
  /** A change this large is "high" confidence. */
  swapStrongChange: 0.45,
} as const;
