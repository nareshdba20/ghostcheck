# GhostCheck

GhostCheck catches fake candidates in remote interviews:

- **Stand-ins:** someone other than the real applicant shows up to the interview.
- **Deepfakes:** a synthetic face or voice is used instead of a real person.
- **Hidden AI helpers:** the candidate reads answers from ChatGPT or a similar tool, or gets them from an earpiece.

GhostCheck never rejects anyone by itself. It produces a **trust report** with the evidence behind each flag, and a person makes the decision.

## Status

Built for the Kiroween 2026 hackathon, in Kiro, from the spec in `.kiro/specs/ghostcheck-mvp/`. The hackathon build covers the **voice** checks:

- **Same person:** does the interview voice match the enrollment voice, all the way through? It also catches mid-interview swaps.
- **Real voice:** does the voice sound synthetic?
- **Trust report:** "No concerns", "Needs review" or "Couldn't check", with a timeline, evidence and innocent explanations for every flag, plus the recruiter's own review.

Not built yet: face checks, and the hidden-AI-helper ("own answers") check, which needs Amazon Transcribe.

## Where to start (for Kiro)

1. Read `.kiro/steering/` (product, tech, structure).
2. Read `docs/HACKATHON.md` and fill in anything marked TODO before writing code.
3. Read `docs/PRIOR_RESEARCH.md`, which covers what was already tested on real audio.
4. Work through `.kiro/specs/ghostcheck-mvp/tasks.md` in order.

## Run it
Needs Node 20 or newer.
```bash
npm install
cp .env.example .env     # fill in values only if you use the AWS steps
npm run models           # one-time download of the two ONNX models (about 1.3 GB)
npm run smoke            # loads both models and checks they work (takes 1-2 minutes)
npm test                 # unit and property-based tests
npm run dev              # the web app
npm run worker           # the analysis worker: run it next to the web app, in a second terminal
```

The worker is a separate long-running process. It loads the models once, keeps them in memory, and analyses uploaded checks one at a time. Both processes share the `data/` folder.

To try the checks on two files without the web app, and to see every window's score:
```bash
npm run analyse -- enrollment.m4a interview.webm
```
See `models/README.md` for where the models come from and how they are used.

Open `/check/new` to upload or record the two clips. Uploaded audio and check results are stored in `data/` (or `DATA_DIR`), which is git-ignored. No candidate data is ever committed.

## API

All routes are in `app/api/`. A check id is a random UUID; anything else gets 404.

- **`POST /api/checks`** creates a check. Multipart form with `consent` (must be `yes`), `enrollment` (audio file, 8 to 120 s), `interview` (audio file, 8 s to 10 min) and an optional `label`. Any format ffmpeg can read is accepted and converted to 16 kHz mono WAV. Returns `201 { id }`. Errors: `400` (no consent, missing, unreadable, too short or too long file), `413` (file over 120 MB), `500`.
- **`GET /api/checks/<id>`** returns the check: `status` (`uploaded`, `analysing`, `done` or `error`), `progress` while analysing, `review` if saved, and `results` once done. Errors: `404`.
- **`GET /api/checks/<id>/audio`** streams the interview recording as WAV. Supports `Range` requests for seeking (`206`). Errors: `404`, `416` (range outside the file).
- **`POST /api/checks/<id>/review`** saves the recruiter's review. JSON `{ outcome: "ok" | "concern", note?: string }`; the note is at most 1,000 characters. Can be changed later. Returns `{ review }`. Errors: `400` (other outcome, bad note), `404`, `409` (still being analysed).

## Kiro hooks

`.kiro/hooks/` has three agent hooks. They run when this folder is opened as the workspace in Kiro:

- **Run the tests when detection or report logic changes:** after a file in `checks/`, `report/`, `config/` or `worker/` is saved, Kiro runs the unit and property-based tests and fixes failures.
- **Keep the README's API section in sync:** after an API route is saved, Kiro updates the section above.
- **Git guard:** before a shell command, `scripts/hooks/git-guard.mjs` blocks commits and pushes that wouldn't go as `nareshdba20` via `github-personal`, `git add -A` / `.`, staging the rules PDF, and force-pushes.
