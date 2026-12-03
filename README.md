# GhostCheck

GhostCheck catches fake candidates in remote interviews:

- **Stand-ins:** someone other than the real applicant shows up to the interview.
- **Deepfakes:** a synthetic face or voice is used instead of a real person.
- **Hidden AI helpers:** the candidate reads answers from ChatGPT or a similar tool, or gets them from an earpiece.

GhostCheck never rejects anyone by itself. It produces a **trust report** with the evidence behind each flag, and a person makes the decision.

## Status

New project, built for a Devpost hackathon. Nothing is built yet. Work happens in Kiro, starting from the spec in `.kiro/specs/ghostcheck-mvp/`.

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
npm test                 # unit tests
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
