# Tech

This is a **proposed** stack. Check it against the hackathon rules in `docs/HACKATHON.md` first, since some hackathons require specific services.

## Stack

- **Language:** TypeScript everywhere (Node 20+).
- **Web app:** Next.js. The candidate side has consent, enrollment capture and the interview. The recruiter side has the session list and the trust report.
- **Backend:** Next.js API routes, plus one background worker for the audio and video analysis.
- **Storage:** Postgres (via Prisma) for sessions, flags and reports. S3 for recordings, with an expiry lifecycle rule.
- **AWS services:**
  - Amazon Rekognition Face Liveness, for the deepfake and replay check on the face.
  - Rekognition CompareFaces, to match the enrollment face with interview frames.
  - Amazon Transcribe, for transcripts with word timings.
  - Amazon Bedrock (Nova models), for judging whether answers hold up on follow-ups and for writing the plain-language summary in the report.
- **Open models, run locally with onnxruntime-node** (both free, Apache-2.0-style licences; check before shipping):
  - Spectra-AASIST3 (Hugging Face `lab260/Spectra-AASIST3`): synthetic-speech detection. Already proven to run in Node via ONNX, bit-exact with Python.
  - ECAPA-TDNN (`speechbrain/spkrec-ecapa-voxceleb`): speaker verification, to tell whether it's the same voice as at enrollment.

## Rules

- Secrets come from environment variables only, never committed. Keep a `.env.example` with placeholder values.
- Each check is its own module with one function: input is session media, output is a list of `Signal { check, score, confidence, startSec, endSec, evidence }`. The report combines the signals; a check never decides on its own.
- Every threshold lives in one config file, with a comment saying what real data it was tuned on.
- Write unit tests for the scoring and combining logic. Build a fixtures folder of short real and synthetic samples, with consent and no real candidate data.
- No candidate data in the repo, ever.
