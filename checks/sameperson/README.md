# Same-person check (voice)

Covers requirements 4.2 and 4.3. The face part of requirement 4 is out of scope for the hackathon.

## What it detects
- **Stand-ins (`voice_mismatch`):** a stretch of the interview where the voice doesn't match the enrollment voice. It flags only when several 8-second windows in a row don't match. 4 windows with a 4-second hop is about 20 seconds of audio.
- **Mid-interview swaps (`voice_swap`):** the point where the match changes sharply. Before it, the voice matches the enrollment; after it, it doesn't, or the other way round. The flag gives the timestamp.

## How it works
1. A loudness-based speech detector (`worker/vad.ts`) marks which parts are speech. Windows with less than 40% speech are not compared and show as "no speech" on the timeline. Pauses can't cause a flag.
2. The enrollment voiceprint is the average of the ECAPA-TDNN voiceprints of its 8-second windows.
3. Each 8-second interview window gets a voiceprint, compared with the enrollment by cosine similarity. The result is "match" (0.40 or more), "unclear" (0.25 to 0.40) or "mismatch" (below 0.25).
4. `score.ts` turns the windows into flags. An "unclear" or "match" window ends a run of mismatches. Only clear, sustained mismatches count.

All numbers are in `config/thresholds.ts`. **They are starting values, not tuned yet.**

## What it can't detect
- A stand-in who also recorded the enrollment clip. The check compares with the enrollment, so the enrollment has to come from the real applicant at application time.
- A voice clone of the real applicant made from enough of their audio. That can match closely. The real-person check (synthetic speech) is the safeguard there.
- Very short stand-in stretches, under about 20 seconds.
- Anything about faces.

## What causes false positives
- **Both sides of the call in one recording.** If the interviewer talks for 20 seconds or more, those windows don't match the candidate. Upload the candidate's side only where possible. This is the biggest known risk.
- A different microphone, headset or room than in the enrollment, or phone-quality audio.
- A cold, a sore throat, or reading aloud in the enrollment versus talking freely in the interview.
- Background noise, music, or another person talking.

Every flag lists these causes next to its evidence. GhostCheck never rejects anyone: a person reviews the flag.
