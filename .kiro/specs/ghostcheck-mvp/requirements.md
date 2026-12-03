# Requirements: GhostCheck MVP

## Introduction

This is the hackathon MVP of GhostCheck. A candidate gives consent, records a short reference ("enrollment") and does a short browser interview. A recruiter then sees a trust report that flags stand-ins, deepfakes and hidden AI help, with evidence. A person always makes the decision.

## Requirement 1: Consent

**User story:** As a candidate, I want to know what is checked before I start, so that nothing is hidden from me.

1. WHEN a candidate opens an interview link, THE SYSTEM SHALL show a plain-language notice listing what is recorded (camera, microphone, tab focus), what it is checked for, how long it is kept, and who sees it.
2. THE SYSTEM SHALL NOT turn on the camera or microphone until the candidate clicks "I agree".
3. IF the candidate declines, THEN THE SYSTEM SHALL end the session without recording and tell the recruiter "candidate declined checks", with no other penalty shown.

## Requirement 2: Enrollment (reference capture)

**User story:** As a recruiter, I want a trusted reference of the real applicant, so that later sessions can be compared with it.

1. WHEN a candidate applies, THE SYSTEM SHALL capture a face liveness check and about 20 seconds of the candidate reading a short sentence aloud.
2. THE SYSTEM SHALL run the synthetic-voice check and the liveness result on the enrollment itself. IF either fails, THEN THE SYSTEM SHALL ask the candidate to re-record once, and mark the enrollment "unverified" if it fails again.
3. THE SYSTEM SHALL store only the face reference image and the voice embedding needed for matching, not the full enrollment video.

## Requirement 3: Interview capture

**User story:** As a candidate, I want a simple interview in my browser.

1. THE SYSTEM SHALL ask 3 to 5 questions, each followed by at least one follow-up that asks for a specific detail from the candidate's answer.
2. THE SYSTEM SHALL record audio and video, and log tab or window focus changes with timestamps.
3. THE SYSTEM SHALL work on a laptop browser with a normal webcam and microphone.

## Requirement 4: Same-person check (stand-ins)

1. THE SYSTEM SHALL compare interview face frames with the enrollment face at regular intervals, and flag time ranges where the face doesn't match or isn't visible.
2. THE SYSTEM SHALL compare the interview voice with the enrollment voice in 8-second windows, and flag a stretch only when several windows in a row don't match.
3. WHEN the voice match changes sharply partway through the interview, THE SYSTEM SHALL flag it as "possible mid-interview swap", with the timestamp.

## Requirement 5: Real-person check (deepfakes)

1. THE SYSTEM SHALL run face liveness at the start of the interview.
2. THE SYSTEM SHALL score interview audio for synthetic speech in 4-second windows, and flag only when several windows in a row score as synthetic.

## Requirement 6: Own-answers check (hidden AI helpers)

1. THE SYSTEM SHALL measure the delay between the end of each question and the start of each answer, and flag an unusually even delay across all answers.
2. THE SYSTEM SHALL compare answer depth on the main question against its follow-up, and flag answers that are fluent on the main question but can't give specifics on the follow-up.
3. THE SYSTEM SHALL flag tab or window focus changes that happen during answers.
4. THE SYSTEM SHALL flag a second voice that speaks quietly during the candidate's answers.

## Requirement 7: Trust report

**User story:** As a recruiter, I want one clear page per session, so that I can decide quickly and fairly.

1. THE SYSTEM SHALL show an overall status: "No concerns", "Needs review" or "Couldn't check" (for example, no camera). It SHALL NOT show "pass" or "fail".
2. Each flag SHALL show:
   - which check raised it
   - a plain-language reason
   - a confidence level
   - timestamps that jump to that moment in the recording
3. THE SYSTEM SHALL show a short summary in plain language, and list known reasons a real person could trigger each flag, such as a bad microphone or a noisy room.
4. THE SYSTEM SHALL let the recruiter mark the session "Reviewed: OK" or "Reviewed: concern", with a note.

## Requirement 8: Data retention

1. THE SYSTEM SHALL delete recordings after a configurable period, 30 days by default.
2. THE SYSTEM SHALL delete enrollment references when the hiring process for that candidate ends, or after 90 days at the latest.
