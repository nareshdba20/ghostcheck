# Design: GhostCheck MVP

## Flow

1. Recruiter creates a session and gets a candidate link.
2. Candidate opens the link, then:
   - sees the consent screen
   - does the enrollment (face liveness, then reads a sentence)
   - does the interview (questions with follow-ups)
3. Browser uploads the recordings and focus log to S3, and the API queues an analysis job.
4. Worker runs the three checks in parallel, and each returns `Signal[]`.
5. Report builder combines the signals and writes the status and summary.
6. Recruiter opens the trust report and marks it reviewed.

## Data model (Prisma, first pass)

- **Session:** id, candidateName, status (`created | enrolled | interviewed | analysed | reviewed`), consentAt, createdAt.
- **Enrollment:** sessionId, faceRefKey (S3), voiceEmbedding (float array), verified (bool).
- **Recording:** sessionId, kind (`enrollment | interview`), s3Key, durationSec, expiresAt.
- **FocusEvent:** sessionId, atSec, type (`blur | focus | hidden | visible`).
- **Signal:** sessionId, check (`sameperson | realperson | ownanswers`), kind, score, confidence, startSec, endSec, evidence (json).
- **Report:** sessionId, status (`no_concerns | needs_review | couldnt_check`), summary, reviewedBy, reviewOutcome, reviewNote.

## Checks

| Check | Signal kind | Method | Main false-positive risk |
|---|---|---|---|
| sameperson | face_mismatch | Rekognition CompareFaces on a frame every 5 seconds | Bad lighting, face turned away |
| sameperson | voice_mismatch, voice_swap | ECAPA-TDNN embeddings, 8-second windows, cosine similarity against enrollment, N windows in a row | Phone-quality audio, a cold |
| realperson | liveness_fail | Rekognition Face Liveness at the start | Very low-end webcam |
| realperson | synthetic_voice | Spectra-AASIST3, 4-second windows, N in a row | Heavy compression |
| ownanswers | even_delay | Variance of answer start delays (Transcribe word timings) | Very calm, prepared speakers |
| ownanswers | followup_drop | Bedrock scores how specific the main answer and the follow-up answer are, then compares them | Nervous candidates |
| ownanswers | focus_change | Focus or visibility events during answers | Notifications, second monitor |
| ownanswers | second_voice | Speaker diarization finds a second quiet speaker | Others at home |

Combining: a single weak signal never makes the status "Needs review". It takes a strong signal, or two independent medium ones. All thresholds live in `config/thresholds.ts`.

## Demo plan

For the video, record three consented sessions with team members:

1. A normal candidate, which should show "No concerns".
2. Halfway through, a different team member takes over, which should flag a voice swap and a face mismatch.
3. The candidate reads ChatGPT answers off a second screen, which should flag an even delay, a follow-up drop and focus changes.

For the deepfake case, play synthetic speech made with Amazon Polly into the microphone. The result should be a synthetic_voice flag.
