# Tasks: GhostCheck MVP

## ONE-DAY CUT: do these first (deadline Dec 4, 2:00 PM PT)

The full list below won't fit in one day. Build only this, in this order:

- [x] A. Scaffold a Next.js and TypeScript app, add an MIT LICENSE and `.env.example`. Keep `.kiro/` committed.
- [x] B. A model download script for Spectra-AASIST3 and ECAPA-TDNN (ONNX). Load both with onnxruntime-node in a small worker, and smoke-test them.
- [x] C. A "New check" page. The recruiter uploads two audio files: the enrollment clip (about 20 seconds) and the interview recording. Optionally, the browser records them directly with MediaRecorder.
- [x] D. Same-person check: ECAPA embeddings in 8-second windows, compared with the enrollment, with several windows in a row needed before flagging. Also flag a swap point.
- [x] E. Real-person check: AASIST3 synthetic-voice scores in 4-second windows, with several in a row needed before flagging.
- [ ] F. SKIPPED for the hackathon (no AWS credentials). Own-answers check (if time allows): Amazon Transcribe word timings, then an even-delay check on answer starts.
- [x] G. Trust report page (summary from a template; no Bedrock without AWS credentials):
  - status "No concerns", "Needs review" or "Couldn't check"
  - a timeline bar showing where each flag happens
  - each flag with its reason and confidence
  - a plain summary from Bedrock Nova, or a template if time is short
- [x] H. A Halloween-themed but clean UI. The "ghost" appears when a flag shows up.
- [x] I. Kiro features for judging. Technical implementation is worth 20% and scores how well Kiro was used.
  - Add 2 or 3 agent hooks, for example: run the tests when a check file is saved, and update the README when the API changes.
  - Add property-based tests for the signal-combining logic. For example, a single weak signal must never produce "Needs review", and adding a signal never lowers the concern level.
  - Note what each Kiro feature did, for the write-up.
- [x] J. Run locally. GhostCheck stays a local project.
  - The README has clear steps for a fresh clone on Windows: what to install, downloading the models (about 2 GB of RAM needed to run them), `npm install`, the start command, and the local address to open.
  - One start command (`npm start`) runs the web app and the analysis worker together.
  - Test the steps from a fresh clone in a separate folder, exactly as written.
  - OUT OF SCOPE (owner's choice): the old step "deploy to a public URL that judges can use" on a server or container, and the "Try a sample" button that went with it. No server, AWS Lightsail, EC2 or container hosting.
- [ ] K. Demo and submission:
  - three consented recordings by the team: a normal one, one where a person swaps mid-way, and one with Amazon Polly synthetic voice played in
  - a video under 3 minutes on YouTube
  - the Devpost description and the Kiro write-up (disclose the open-source models used)
  - an MIT LICENSE
  - remove the rules PDF from the repo

Skip for the hackathon: face checks (Rekognition), consent flow beyond one checkbox, database (keep results in memory or a JSON file), retention jobs.

## Full plan (after the hackathon)

Work top to bottom. Each task should end with something that runs.

- [ ] 0. Fill in `docs/HACKATHON.md` (rules, deadline, required tech). Adjust `.kiro/steering/tech.md` if the rules require other services.
- [ ] 1. Scaffold:
  - Next.js and TypeScript app
  - Prisma schema from the design
  - `.env.example`
  - lint and test setup
  - _Req: all_
- [ ] 2. Consent screen and session link. Camera and microphone stay off until consent. _Req 1_
- [ ] 3. Enrollment capture:
  - Rekognition Face Liveness component
  - a 20-second read-aloud recording
  - upload to S3
  - _Req 2_
- [ ] 4. Model setup:
  - script to download the Spectra-AASIST3 and ECAPA-TDNN ONNX models
  - a worker that loads both models
  - a smoke test on the fixtures
  - _Req 2, 4, 5_
- [ ] 5. Enrollment verification: run the synthetic-voice and liveness checks on the enrollment, store the voice embedding and face reference, and handle re-record or "unverified". _Req 2_
- [ ] 6. Interview capture:
  - questions with follow-ups
  - audio and video recording
  - focus event log
  - upload
  - queue the analysis job
  - _Req 3_
- [ ] 7. Same-person check: face match every 5 seconds, voice match in windows, swap detection. _Req 4_
- [ ] 8. Real-person check: liveness result, synthetic voice in windows. _Req 5_
- [ ] 9. Own-answers check:
  - transcribe with word timings
  - even-delay check
  - follow-up drop check (Bedrock)
  - focus changes
  - second voice
  - _Req 6_
- [ ] 10. Report builder: combining rules, thresholds config, plain summary (Bedrock), unit tests. _Req 7_
- [ ] 11. Recruiter pages: session list, trust report with clickable timestamps, review buttons. _Req 7_
- [ ] 12. Retention job: an S3 lifecycle rule and a cleanup task for enrollment references. _Req 8_
- [ ] 13. Measure false positives:
  - run all checks on real consented recordings with no cheating (bad microphone, phone audio, accents)
  - write down the results
  - tune thresholds
  - _Principle: fair to real people_
- [ ] 14. Demo: record the 4 demo sessions from the design, write `docs/DEMO.md` and the Devpost write-up, and include how Kiro was used.
