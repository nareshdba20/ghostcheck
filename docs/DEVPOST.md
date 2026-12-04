# GhostCheck: Devpost write-up

**Category:** Frankenstein. GhostCheck stitches together browser audio recording, two open-source voice models running in Node through ONNX, and a spec-driven Next.js app.

**Tagline:** Is the voice in the interview the person who applied? GhostCheck points to the moments worth a listen. A person always decides.

## The problem

Remote hiring has a fake-candidate problem:
- **Stand-ins:** someone stronger takes the interview for the real applicant.
- **Deepfakes:** a cloned or synthetic voice stands in for a real person.
- **Hidden AI helpers:** answers are read from an AI tool during the call.

Recruiters can't check for them across dozens of interviews a week, and a gut feeling is a poor and unfair basis for rejecting someone.

## What GhostCheck does, and who it is for

GhostCheck is for **recruiters and hiring managers** who run remote interviews, and it is meant to be fair to the **candidates** being interviewed.

The recruiter uploads, or records in the browser, two clips:
1. a short **enrollment clip** of the real applicant reading a sentence, captured at application time;
2. the **interview recording**.

GhostCheck then produces a **trust report** with one of three statuses: **"No concerns"**, **"Needs review"** or **"Couldn't check"**. It never says pass or fail, and it never rejects anyone. Every flag shows:
- which check raised it, a plain-language reason, and a confidence level;
- the time range, which plays the recording from that moment when clicked;
- the numbers behind it;
- **innocent reasons a real candidate could cause it**, such as a different microphone, a cold, phone-quality audio, or the interviewer's voice in the same recording.

At the bottom, the recruiter records their own decision, "Reviewed: OK" or "Reviewed: concern", with a note. That is the only place a decision is recorded.

What the hackathon build checks:
- **Same person.** Is the interview voice the enrollment voice, all the way through? It flags a voice that doesn't match, and a **mid-interview swap** with its timestamp.
- **Real voice.** Does the voice sound synthetic or machine-generated? It also checks the enrollment clip itself, because a fake reference would make the voice match meaningless.

Consent comes first: nothing can be recorded or uploaded until a checkbox confirms that everyone in the recordings has agreed. GhostCheck runs on your own computer, and recordings stay in a local, git-ignored folder.

## How it works

1. **Upload.** Any audio format ffmpeg can read, including browser WebM recordings, is converted to 16 kHz mono WAV.
2. **Speech detection.** A loudness-based speech detector marks which parts are speech, so silence and nervous pauses are never compared as if they were a voice.
3. **Same-person check.** The enrollment and interview are cut into 8-second windows every 4 seconds. Each window gets a 192-number voiceprint from **ECAPA-TDNN**. Each interview window is compared with the enrollment by cosine similarity and labelled "match", "unclear" or "mismatch".
   - A **voice mismatch** is flagged only when 4 or more compared windows in a row don't match, about 20 seconds.
   - A **swap** is flagged where the average match changes sharply: matching before, not matching after, or the other way round.
4. **Real-voice check.** Back-to-back 4-second windows are scored by **Spectra-AASIST3**, an anti-spoofing model. A **synthetic voice** is flagged only when 3 or more scored windows in a row sound synthetic. On audio longer than a minute, every second window is scored to halve the time.
5. **Trust report.**
   - "Needs review" takes a high-confidence flag, or medium flags from two independent checks. A single weak signal never does.
   - If a check couldn't run, for example because there was too little speech, the report says "Couldn't check" rather than "No concerns".
   - Smaller observations are still shown, under "Noted, but not enough on its own to need review". Nothing is hidden.

The models run locally with `onnxruntime-node`, in a separate worker process that loads them once and keeps them in memory. The web app and the worker share a local folder, and the page shows a progress bar while windows are scored.

## What we measured (a small set, not a benchmark)

Every threshold lives in one file, `config/thresholds.ts`, with the data it was checked against. So far that data is small: a public-domain LibriVox reading, public LibriSpeech and VoxCeleb samples, and Windows text-to-speech voices.
- **Voice match:** the same reader 40 minutes later in the book scored 0.70 to 0.80; different speakers scored about 0.01 to 0.2.
- **Synthetic voice:** clean real speech scored +6 to +20, and text-to-speech −4.6 to −7.6. The line is at −3.
- **Fairness cases:**
  - The same reader at phone quality (8 kHz, 12 kbps, background noise) raised no flags. It came closest to the synthetic line, at −1.8.
  - A 15-second pause raised no flags.
- **End to end:**
  - A swap at 0:30 was placed at 0:28.
  - Text-to-speech played in after 24 seconds was flagged from 0:24 to 0:55.
  - A full stand-in was flagged as a voice mismatch.

These are **starting values**. They need tuning on many more real, consented recordings, with different microphones, accents and phone lines, before anyone relies on them. Modern neural voices and voice clones have not been tested yet.

## How we built it with Kiro

GhostCheck was built spec-first in Kiro:
- **Steering docs** set the product rules ("never auto-reject", "explain, don't accuse", "fair to real people"), the code shape (each check returns signals and never decides), and the git rules.
- **A spec** (requirements, design and a one-day task list) was built task by task. Each task was ticked only when it ran.
- **Three agent hooks:**
  - one runs the tests when detection logic changes;
  - one keeps the README's API section in sync with the routes;
  - one blocks commits and pushes from the wrong account.
- **17 property-based tests** (fast-check) cover the combining rule. A single weak signal never makes "Needs review", adding a signal never lowers the concern level, nothing is hidden, and no accusing words are used. We checked they catch real bugs by breaking the rule on purpose.

The full account, including where we went off the spec, is in [`docs/KIRO_USAGE.md`](KIRO_USAGE.md).

## Open-source models and licences

| Model | What GhostCheck uses it for | Source | Licence |
|---|---|---|---|
| **Spectra-AASIST3** | Synthetic-voice detection, per 4-second window | [lab260/Spectra-AASIST3](https://huggingface.co/lab260/Spectra-AASIST3). We use the ONNX file published by its authors, unchanged. It bundles a wav2vec 2.0 XLS-R-300m front-end. | Apache-2.0 |
| **ECAPA-TDNN** (`speechbrain/spkrec-ecapa-voxceleb`) | Voiceprints for the voice match, per 8-second window | Trained by SpeechBrain on VoxCeleb ([model card](https://huggingface.co/speechbrain/spkrec-ecapa-voxceleb)). We use a third-party ONNX conversion and its frozen filterbank matrix by [vedk00](https://huggingface.co/vedk00/ecapa-voxceleb-speaker-embedding-onnx), unchanged. | Apache-2.0 (model and conversion) |

The models are not committed to the repo. `npm run models` downloads each file from a pinned commit and checks its SHA-256.

**Key libraries:**
- Next.js, React, onnxruntime-node, tsx, Vitest and fast-check (all MIT)
- sharp (Apache-2.0)
- ffmpeg, downloaded at install time by the `ffmpeg-static` package (GPL-3.0-or-later). It isn't bundled in the repo.

**Pre-existing work:** findings from an earlier proof of concept by the same author are written up in `docs/PRIOR_RESEARCH.md`. They include that both models run in Node, that a "several windows in a row" rule is needed, and that the reference clip matters most. **No code was copied from it**; all GhostCheck code was written new during the hackathon.

**Test audio:** the LibriVox, LibriSpeech and VoxCeleb clips used during development stayed on the developer's machine and are not in the repo. No candidate data is in the repo.

## How to try it

GhostCheck runs locally; there is no hosted version. The [README](../README.md) has step-by-step instructions for a fresh clone on Windows: Node.js 20+, Git, about 2 GB of free RAM, then `npm install`, `npm run models`, `npm run build` and `npm start`, and open <http://localhost:3000>.

## Challenges

- **Model facts that didn't hold.** The speaker model had no official ONNX export. The synthetic-voice model's documented preprocessing gave wrong answers in its ONNX form. We only found these by testing on real and synthetic clips.
- **Fairness versus sensitivity.** Phone-quality real speech moved most of the way towards the synthetic line. We placed the line between that and the synthetic samples, made "unclear" never flag, and required several windows in a row.
- **The combining rule against real results.** The design's rule would have called a full stand-in "No concerns" with the first confidence settings. Confidence now depends on how long the flagged stretch lasts.

## Roadmap (not built yet)

**These are planned. None of them are in the current build.**

- **ID photo and face match.**
  - Compare a government ID photo or an enrollment selfie with interview video frames, using Amazon Rekognition CompareFaces.
  - Face data is biometric data, so this needs explicit, written consent before capture, a published retention schedule, and deletion when the hiring process ends. That's what Illinois BIPA and the GDPR (special-category data) require.
  - The match would be shown as evidence for a person, never as a decision.
- **Face liveness.** Run Amazon Rekognition Face Liveness at enrollment and at the start of the interview, to catch photos, replayed video and face-swap deepfakes.
- **"Hand over face" and "turn your head" prompts during the interview.** Some real-time face-swap tools still glitch when the face is partly covered or seen in profile. Short prompts at random moments, with an accessible alternative for candidates who can't do them, would give a person something concrete to look at.
- **Eye-gaze and answer-timing signals.** These include eyes moving as if reading, and the same length of pause before every answer. They would be shown only as **"worth a follow-up question"**, never as a flag that changes the status. Nervousness, glasses, second monitors and neurodivergent speaking styles can all produce them.
- **Detecting hidden AI helpers like Cluely.** These tools run as separate desktop apps, often hidden from screen sharing. **A web page can't see other apps or windows on the computer**, so this would need an opt-in desktop helper app that the candidate installs and can see working, with clear consent and nothing collected beyond what the check needs.
