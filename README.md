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

## Where to start (for Kiro)

1. Read `.kiro/steering/` (product, tech, structure).
2. Read `docs/HACKATHON.md` and fill in anything marked TODO before writing code.
3. Read `docs/PRIOR_RESEARCH.md`, which covers what was already tested on real audio.
4. Work through `.kiro/specs/ghostcheck-mvp/tasks.md` in order.

## Run it locally (Windows, fresh clone)

GhostCheck runs on your own computer. Nothing is hosted, and no accounts or API keys are needed.

**You need**
- **Windows 10 or 11, 64-bit**, with an internet connection for the first setup.
- **About 2 GB of free RAM** while it runs. The synthetic-voice model alone uses about 1.7 GB.
- **About 3 GB of free disk space**: 1.3 GB of models plus about 1 GB of packages.
- **Node.js 20 or newer.** Get the LTS installer from <https://nodejs.org>; npm comes with it.
- **Git for Windows**, from <https://git-scm.com/download/win>.

Check both in a new terminal: `node -v` should print `v20` or higher, and `git --version` should print a version.

**Steps** (PowerShell or Command Prompt)
```powershell
git clone https://github.com/nareshdba20/ghostcheck.git
cd ghostcheck
npm install          # 2-5 minutes; also downloads ffmpeg
npm run models       # once: downloads the two models (about 1.3 GB) and checks each file's SHA-256
npm run build        # once, and again after pulling changes
npm start            # starts the web app and the analysis worker together
```

Then open **<http://localhost:3000>** in your browser and click **Start a check**.

- **Model loading:** the worker needs 1 to 2 minutes to load its models after `npm start`. The terminal shows `[worker] ready. Watching for uploads.` when it's done. A check uploaded before then waits in the queue and starts on its own.
- **Analysis time:** a 60-second interview takes about 1 to 2 minutes to analyse on a laptop CPU.
- **Stopping:** press **Ctrl+C** in the terminal. This stops both the web app and the worker.
- **No `.env` is needed.** To change a setting, copy `.env.example` to `.env`; `npm start` reads it for both processes.

**If something goes wrong**
- **`npm` "cannot be loaded because running scripts is disabled"** (PowerShell): use Command Prompt instead, or run `npm.cmd` instead of `npm`. You can also allow local scripts once with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- **`EADDRINUSE: address already in use :::3000`:** another program is using port 3000. Docker Desktop and other dev servers often do. Run `$env:PORT=3001; npm start` in PowerShell, or `set PORT=3001&& npm start` in Command Prompt, then open <http://localhost:3001>.
- **`The models are missing`:** run `npm run models`. It skips files that are already downloaded, so you can rerun it after an interrupted download.
- **`The web app is not built yet`:** run `npm run build`.
- **The worker stops while loading the models:** the computer is probably short of memory. Close other programs and run `npm start` again.

Uploaded audio and check results are stored in `data/` (or `DATA_DIR`), which is git-ignored. No candidate data is ever committed. Delete the `data` folder to remove every check.

## For developers
```powershell
npm test                 # unit and property-based tests (about 2 seconds)
npm run typecheck
npm run smoke            # loads both models and checks they work (1-2 minutes)
npm run dev              # web app with hot reload ...
npm run worker           # ... and the worker, in a second terminal
npm run analyse -- enrollment.m4a interview.webm   # run the checks on two files, print every window's score
```

The worker is a separate long-running process. It loads the models once, keeps them in memory, and analyses uploaded checks one at a time. The web app and the worker share the `data/` folder. See `models/README.md` for where the models come from and how they are used.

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
