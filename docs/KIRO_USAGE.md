# How Kiro was used in GhostCheck

Notes for the Kiroween 2026 write-up, updated after each task. Each entry says which Kiro feature was used and what it did.

## Steering docs (`.kiro/steering/`)
- `product.md`: the product rules every feature must follow. The key ones are "never auto-reject", "explain, don't accuse" and "fair to real people". They shaped the report wording: the status is only "No concerns", "Needs review" or "Couldn't check", never pass or fail.
- `tech.md`: the stack, plus the rule that each check is its own module returning `Signal[]`, that a check never decides on its own, and that all thresholds live in one config file.
- `structure.md`: the folder layout and naming rules (kebab-case files, PascalCase types, camelCase functions).
- `git.md` (added during the build): push only as `nareshdba20` with the `github-personal` SSH key, never the work account; stage files by name; never commit the rules PDF. The git-guard hook below enforces it.

## Spec-driven development (`.kiro/specs/ghostcheck-mvp/`)
- `requirements.md`: 8 requirements in "WHEN ... THE SYSTEM SHALL ..." form. They define the checks, the "several windows in a row" rule and the trust report.
- `design.md`: the flow, the data model, the table of checks with their false-positive risks, and the combining rule ("a single weak signal never makes the status Needs review").
- `tasks.md`: the ONE-DAY CUT (tasks A to K) built in order. Each task is ticked when it runs.

## Agent hooks (`.kiro/hooks/`)
Three hooks, each one turning a rule we kept repeating into something Kiro does on its own:
- **`run-tests-on-check-save.json`** (PostFileSave on `checks/`, `report/`, `config/`, `worker/` `.ts` files, agent action): tells Kiro to run `npm test` and `npm run typecheck`, fix failures, keep the product rules, and update a threshold's comment with the data it was checked against.
- **`update-readme-on-api-change.json`** (PostFileSave on `app/api/**/route.ts`, agent action): tells Kiro to bring the README's API section in line with every route (method, body, response, error codes).
- **`git-guard.json`** (PreToolUse on shell commands, command action): runs `scripts/hooks/git-guard.mjs`, which exits 2 to block a commit or push unless git's user is `nareshdba20` and origin is `git@github-personal:nareshdba20/ghostcheck.git`. It also blocks `git add -A` / `--all` / `.`, staging the rules PDF, and force-pushes. Tested on 10 sample commands, including a simulated push as the work account (blocked) and the real identity (allowed).

Kiro's hook tool writes to the session's workspace root, which here was the parent folder, so the hooks were written into the repo's own `.kiro/hooks/` in the same documented format. They run when `ghostcheck` is opened as the workspace. A small script checked that every file parses and that each matcher fires on the right paths and tools, and not on others.

## Property-based tests (fast-check)
Two files, 17 properties, each run on 100 random inputs per test run:
- **`report/build.property.test.ts`, the combining rule:**
  - A single weak or medium signal never makes "Needs review".
  - Any number of weak signals never does, and medium signals from only one check never do.
  - Any strong signal always does.
  - Adding a signal never lowers the concern level, and neither does a check that couldn't run.
  - The order of signals doesn't matter.
  - On random check outputs, the report always has one of the three statuses and never says pass, fail or anything accusing.
  - Every signal appears exactly once (nothing hidden).
  - "No concerns" appears only when every check ran.
- **`checks/scoring.property.test.ts`, the check rules:**
  - A flag always covers at least the minimum number of below-the-line windows in a row.
  - Match, unclear and silent windows never flag, however many.
  - Too little speech always gives "Couldn't check" instead of a flag.
  - Scores stay in 0..1, and reasons never use accusing words.

**Mutation check:** Kiro deliberately broke the rule so that one medium signal made "Needs review". Two properties failed at once, and fast-check reduced the failure to the smallest example, `["sameperson", "medium", false]`. The rule was then restored and all 89 tests passed.

## Vibe coding vs. spec
GhostCheck was built spec-first. The spec decided the rules and the boundaries; real recordings decided whether the spec's facts were true. The parts that weren't specified were closer to vibe coding.

**Where the spec did the work**
- **The requirements gave exact, testable rules.** Examples: "8-second windows, flag only when several windows in a row don't match" (4.2), "4-second windows, several in a row" (5.2), and "never pass or fail" (7.1). Each became a pure scoring function with unit tests, and later with property-based tests. There was little to decide while coding.
- **The steering settled design questions before any code.**
  - The `Signal[]` shape and "a check never decides" (`tech.md`) kept the two checks and the report separate, so each one could be tested on its own.
  - "Every threshold in one file, with the data it was tuned on" means every number in `config/thresholds.ts` says what it was checked against.
  - "Never auto-reject", "explain, don't accuse" and "fair to real people" (`product.md`) decided the report's wording, the innocent explanations on every flag, and the "Couldn't check" status.
- **The design's combining rule became tests directly.** "A single weak signal never makes Needs review; adding a signal never lowers the concern level" turned into property-based tests almost word for word.
- **The one-day cut in `tasks.md` kept the scope honest.** Each task had to end with something that ran before it was ticked, and skipped work (task F) stayed visible instead of half-built.

**Where we went off the spec, and why**
- **Spec facts that turned out wrong when tested:**
  - `tech.md` said ECAPA-TDNN was proven to run in Node via ONNX, but SpeechBrain only ships PyTorch weights. We used a third-party ONNX conversion and wrote the audio features ourselves.
  - The synthetic-voice model's documented preprocessing made real speech score as synthetic in its ONNX form. Testing on real and text-to-speech clips found the fix: per-window scaling.
  - Loading that model in the background, as planned, isn't possible in Node: it blocks the process for about a minute.
- **A conflict in the spec, found with real data.** With the first confidence settings, a stand-in for a whole interview produced only a medium flag. The design's combining rule would then have said "No concerns". We kept the rule and fixed the cause: confidence now depends on how many seconds a flag covers.
- **Additions the spec didn't ask for, each to keep a principle:**
  - A speech detector, so pauses are never compared.
  - A check of the enrollment clip itself for a synthetic voice.
  - `reason`, `innocentCauses` and `couldntCheck` fields on every check's output, so the report can explain itself.
  - A download that resumes after an interruption.
- **Owner decisions that changed the plan:**
  - Task F skipped (no AWS credentials).
  - A template summary instead of Bedrock.
  - Task J changed from a public deployment to running locally.
  - The review buttons (requirement 7.4) added, though they weren't in the one-day cut.
  - Face checks left for the roadmap.

**Where it was closer to vibe coding**
- **The Halloween UI and the ghost.** The spec said only "Halloween-themed but clean; the ghost appears when a flag shows up". The design was worked out by rendering pages in a headless browser and adjusting from the screenshots.
- **Problems specific to this machine:** Windows file locking between the two processes, the laptop CPU slowing down under load, and port 3000 already used by Docker. These were found by running the app end to end, not by reading the spec.

**What we'd keep:** write the rules down as requirements and steering, turn them into tests, then check every factual claim in the spec against real recordings before relying on it.

## Log by task
- **A. Scaffold:** Kiro read the steering and spec files first, then scaffolded Next.js 16 and TypeScript by hand (not `create-next-app`, which would have overwritten the existing README). Added MIT `LICENSE`, `.env.example`, and checked that `.kiro/` is not ignored. Kiro caught two dependency problems while doing this: Vitest 3 had critical advisories in its dev dependencies, so it moved to Vitest 5 and `@types/node` 24 (`npm audit` now reports 0 vulnerabilities).
- **B. Models:** Kiro found the ONNX sources on Hugging Face, pinned each file to an exact commit and SHA-256, and wrote the download script (`models/download.ts`) and a smoke test (`worker/smoke-test.ts`). The `tech.md` steering said ECAPA-TDNN was "proven to run in Node via ONNX", but the SpeechBrain repo only ships PyTorch weights, so Kiro used a third-party ONNX conversion and wrote the missing audio feature code (`worker/fbank.ts`) from scratch. Kiro tested instead of trusting the model card: on real and text-to-speech clips, the documented preprocessing made real speech score as synthetic. Trying variants found that the ONNX needs per-window zero-mean, unit-variance scaling, after which real and synthetic separated cleanly. That finding is written up in `models/README.md`. Steering rule "no copying from the earlier proof-of-concept folder" was followed: that folder was never opened. Unit tests (`worker/audio.test.ts`) cover the audio helpers.
- **C. New check page:** Kiro read the Next.js 16 docs shipped inside `node_modules` before writing route handlers, and used what they say (`params` is a Promise). Design choices came from the steering and spec: a consent checkbox that gates both recording and submitting (Req 1, "consent first"), a neutral "Couldn't check" error state (Req 7), and a file-based check store so the separate analysis worker (`tech.md`: models run in their own process) can share state with the web server. A `progress` field is already in the record for the progress bar. Kiro caught a build warning that would have bundled the 1.3 GB models into the deployed server, and fixed it with a `turbopackIgnore` comment. 11 new tests cover the store and the upload API, using real ffmpeg conversion. The steering file `structure.md` was updated for the new `config/`, `lib/` and `test/` folders.
- **D. Same-person check:** Built straight from requirements 4.2 and 4.3 and the steering rules. Each check returns `Signal[]` and never decides (`tech.md`). Every threshold lives in `config/thresholds.ts` with a note on the data it was checked against. Flags use neutral language with the innocent explanations next to them (`product.md`: "explain, don't accuse", "fair to real people"). Kiro split the check into a pure scoring function (`checks/sameperson/score.ts`, 13 unit tests, no models) and a model-running part, so the rules are testable without a 1.3 GB download. Kiro then tested it on real speech instead of trusting synthetic voices: a public-domain LibriVox reading (one reader) against other speakers, in six cases. The cases were a normal interview, the same reader 40 minutes later, phone-quality audio, a 15-second pause, a swap at 0:30 and a full stand-in. All six gave the expected result, and the swap was placed at 0:28. The fairness cases (phone audio, pauses) raised no flags. Kiro also profiled a slowdown and traced it to the laptop CPU throttling, not the code. The worker is a long-running process that loads models once and reports progress per window, as the user asked. The steering file `git.md` records the rule to push only with the nareshdba20 account via its SSH key.
- **E. Real-person check:** Kiro set the thresholds from measurements, not guesses. It scored 99 four-second windows across clean real speech, other real speakers, phone-quality real speech, and text-to-speech (clean and phone-quality), then placed the "synthetic" line at -3. That sits between phone-quality real speech (lowest -1.8) and TTS (highest -4.6), and the data is written next to the threshold in `config/thresholds.ts`. It followed the user's instructions for this task: the model loads once per worker and stays in memory, the page shows a progress bar per window, and audio over 60 seconds has every second window scored. It also checks the enrollment itself for a synthetic voice (requirement 2.2 and `PRIOR_RESEARCH.md`). End-to-end tests on the built app found two real problems that unit tests could not. First, loading the 1.3 GB model blocks the Node process, so "background loading" was not real; loading is now sequential and the comments say so. Second, on Windows the worker's file rename failed while the web server was reading the same file, which crashed one analysis; saves now retry, and progress writes can never stop an analysis. A rerun with polling 5 times a second passed. 14 new unit tests (49 in total).
- **G. Trust report:** The report follows requirement 7 and the design's combining rule. Before building it, Kiro checked the rule against real results and found a conflict: with the old confidence settings, a stand-in for a whole 41-second interview produced only a medium flag, so the design's rule ("a strong signal, or two independent medium ones") would have shown "No concerns". Kiro kept the rule and fixed the cause instead. Confidence now depends on how many seconds a flag covers, not how many windows were scored, which also keeps it consistent when only every second window is scored. Lone medium flags are still shown with their evidence, under "Noted, but not enough on its own to need review". `report/build.ts` is a pure function with 16 unit tests, including one that the report never says pass, fail or anything accusing. The summary comes from a template, since there is no Bedrock without AWS credentials. Kiro checked the page by rendering three real reports in headless Edge (deepfake, normal, full stand-in) and reading the screenshots, not just asserting on HTML. Timestamps and the timeline play the recording from that moment (requirement 7.2) through an audio endpoint that supports seeking.
- **H. Halloween UI:** Kiro designed the theme around the product steering: the ghost is friendly and only points at moments worth a listen, never "ghost detected", which keeps to "explain, don't accuse". It appears only when the report has flags: one in the status card, and small ghosts above each flagged stretch on the timeline that play the recording when clicked. The dark night palette keeps the status colours readable on dark cards, native controls follow the theme (`color-scheme: dark`), and all animation stops under `prefers-reduced-motion`. Kiro checked every page by screenshotting it in headless Edge and reading the images. When the phone-width screenshot looked broken, Kiro measured the browser first and found headless Edge enforces a 504 px minimum window. It re-checked at a real 390 px inside a frame instead of "fixing" CSS that wasn't broken.
- **Review buttons (requirement 7.4, added on request):** "Reviewed: OK" / "Reviewed: concern" with an optional note, saved with the check and changeable later. Kiro built it from the requirement text and the "never auto-reject" principle: both outcomes are always offered whatever the status, the API accepts only those two values (7 tests, including that "pass" and "reject" are refused), and reviews are refused while a check is still being analysed. Checked in headless Edge before and after saving a review.
- **I. Kiro features for judging:** three agent hooks and 17 property-based tests (details in the sections above). Kiro checked its own first attempt at the mutation test and caught that it proved nothing: the edit, the test run and the revert had been issued in parallel, so the revert may have landed first. It redid them one step at a time, and the tests then failed as they should. Kiro also replaced a `(?i)` regex flag in a hook matcher that JavaScript regular expressions don't support, and tested the git guard against a wrong identity through git's environment overrides rather than by changing the repo's config. The README got an API section, which the second hook now keeps in sync.
- **J. Run locally (changed by the owner from "deploy to a public URL"):** Kiro rewrote the task in `tasks.md`, kept the old deployment step visible but marked out of scope, and wrote fresh-clone steps for Windows in the README. It added one start command (`npm start`, `scripts/start-local.mjs`) that runs the web app and the worker together, gives both the same `.env`, checks for missing models or build with a plain message, and stops both if either one stops. Kiro then tested the README exactly as written, from a fresh `git clone` of the public repo in a separate folder. That found four real problems that reading the steps would not have: (1) the 1.3 GB model download restarted from zero after an interruption, so the download script now resumes with an HTTP Range request (tested: it continued from 964 MB and passed the SHA-256 check); (2) port 3000 was taken on this machine by Docker Desktop and WSL, so the README now names that error and its fix, which was tested; (3) the Command Prompt fix `set PORT=3001 && npm start` sets the port to "3001 " with a trailing space, now corrected; (4) worker log lines were tagged twice. Kiro also found three of its own test servers still running from earlier tasks and stopped them, without touching the Docker process it did not start.
