# Product: GhostCheck

## The problem

Remote hiring has a growing fake-candidate problem. A stronger person takes the interview for the real applicant. Deepfake video and cloned voices pass as a real person. And candidates quietly read answers from an AI tool while they talk.

Recruiters describe the same tells again and again: the same-length pause before every answer, eyes moving like they're reading, and answers that fall apart on the second follow-up question. They can't check for these at volume.

## What GhostCheck does

For each interview session, GhostCheck runs three checks and combines them into one trust report.

1. **Same person (stand-in check).**
   - A reference face and voice are captured once, at application time.
   - They're compared against the face and voice in the interview.
   - A mid-interview swap is flagged too.
2. **Real person (deepfake check).**
   - Liveness detection on the face.
   - Synthetic-speech detection on the voice.
3. **Own answers (hidden AI helper check).**
   - Answer timing patterns, such as an even delay before every answer.
   - Reading cadence.
   - Answer quality dropping on follow-up questions.
   - Tab and focus changes.
   - A second voice whispering.

## Principles (must hold in every feature)

- **Never auto-reject.** GhostCheck flags; a person decides. Every flag shows its evidence: timestamps, clips, scores.
- **Explain, don't accuse.** The report language is neutral ("needs review", "couldn't confirm"), never "cheater" or "fraud".
- **Consent first.** The candidate is told before the interview what is checked and why, and agrees to it. No hidden recording.
- **Minimum data.** Keep biometric data (face and voice templates) only as long as needed, delete it on a schedule, and never sell or reuse it. Laws such as Illinois BIPA, GDPR and CCPA apply to face and voice data.
- **Fair to real people.** Bad microphones, compressed phone audio, accents and nervous pauses must not trigger flags on their own. Measure false positives on real recordings before tuning thresholds.

## Users

- **Recruiter or hiring manager:** sees the trust report and decides.
- **Candidate:** gives consent, does the enrollment capture and the interview, and gets a fair process.

## Out of scope for the hackathon MVP

- ATS integrations.
- Billing.
- Mobile apps.
- Automatic decisions of any kind.
