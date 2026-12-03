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

/**
 * Real-person check: does the voice sound synthetic? (Spectra-AASIST3)
 * The value per window is the model's "real" logit minus its "synthetic" logit. Positive sounds real.
 *
 * Measured per 4 s window (Dec 3), with this project's preprocessing:
 *   real reader, clean (LibriVox, 3 clips, 32 windows) ........ +6.2 to +20.2
 *   other real speakers (LibriSpeech + VoxCeleb, 10 windows) ... +0.5 to +20.4
 *   SAME real reader at phone quality (8 kHz, 12 kbps Opus, noise, 14 windows) ... -1.8 to +3.0   <- closest to the line
 *   Windows text-to-speech, 2 voices (14 windows) ............. -4.6 to -7.6
 *   text-to-speech at phone quality (7 windows) ................ -5.3 to -7.2
 * Not yet measured: modern neural TTS (Amazon Polly, ElevenLabs), voice clones, real calls on bad lines.
 */
export const REAL_PERSON = {
  /** A window below this counts as "synthetic". Sits between phone-quality real speech (-1.8) and TTS (-4.6). */
  syntheticBelow: -3,
  /** A window at or above this counts as "real". Between the two is "unclear" and never flags. */
  realAbove: 0,
  /** Requirement 5.2: flag only when this many scored windows in a row are "synthetic" (3 = about 12 s). */
  minRunWindows: 3,
  /**
   * A synthetic stretch covering at least this many seconds, with an average below strongBelow, is "high".
   * Measured in seconds, not windows, so it means the same when only every second window is scored.
   * Checked on: 30 s of TTS in a 55 s interview (31 s, -6.5) and in a 71 s one (29 s, -5.7), both high.
   */
  strongRunSec: 20,
  strongBelow: -5,
  /** For the score only: a run this many windows long counts as full strength. */
  strongRunWindows: 5,
  /** A window is scored only if at least half of it is speech. */
  minSpeechFraction: 0.5,
  /** Audio longer than this (seconds) only has every second window scored, to halve the time. */
  longAudioSec: 60,
  /** The enrollment is flagged when at least this many of its windows, and at least this share, sound synthetic. */
  enrollmentMinSyntheticWindows: 2,
  enrollmentSyntheticShare: 0.5,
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
  /**
   * A mismatch covering at least this many seconds, with an average below strongBelow, is "high" confidence.
   * Checked on: a stand-in for a whole 41 s interview (25 s run, average 0.10) and a swap (27 s run, 0.10),
   * both high. A borderline 20 s run stays "medium", which alone doesn't make a report "Needs review".
   */
  strongRunSec: 24,
  strongBelow: 0.15,
  /** For the score only: a run this many windows long counts as full strength. */
  strongRunWindows: 6,

  /** Requirement 4.3, mid-interview swap: each side of the change needs at least this many compared windows... */
  swapMinSideWindows: 3,
  /** ...and the average similarity must change by at least this much across it. */
  swapMinChange: 0.3,
  /** A change this large is "high" confidence. */
  swapStrongChange: 0.45,
} as const;
