# How Kiro was used in GhostCheck

Notes for the Kiroween 2026 write-up, updated after each task. Each entry says which Kiro feature was used and what it did.

## Steering docs (`.kiro/steering/`)
- `product.md`: the product rules every feature must follow. The key ones are "never auto-reject", "explain, don't accuse" and "fair to real people". They shaped the report wording: the status is only "No concerns", "Needs review" or "Couldn't check", never pass or fail.
- `tech.md`: the stack, plus the rule that each check is its own module returning `Signal[]`, that a check never decides on its own, and that all thresholds live in one config file.
- `structure.md`: the folder layout and naming rules (kebab-case files, PascalCase types, camelCase functions).

## Spec-driven development (`.kiro/specs/ghostcheck-mvp/`)
- `requirements.md`: 8 requirements in "WHEN ... THE SYSTEM SHALL ..." form. They define the checks, the "several windows in a row" rule and the trust report.
- `design.md`: the flow, the data model, the table of checks with their false-positive risks, and the combining rule ("a single weak signal never makes the status Needs review").
- `tasks.md`: the ONE-DAY CUT (tasks A to K) built in order. Each task is ticked when it runs.

## Agent hooks
_Not added yet. Planned in task I._

## Property-based tests
_Not added yet. Planned in task I, for the signal-combining logic._

## Vibe coding vs. spec
_To fill in at the end. Note where the spec saved time and where we went off it._

## Log by task
- **A. Scaffold:** Kiro read the steering and spec files first, then scaffolded Next.js 16 and TypeScript by hand (not `create-next-app`, which would have overwritten the existing README). Added MIT `LICENSE`, `.env.example`, and checked that `.kiro/` is not ignored. Kiro caught two dependency problems while doing this: Vitest 3 had critical advisories in its dev dependencies, so it moved to Vitest 5 and `@types/node` 24 (`npm audit` now reports 0 vulnerabilities).
- **B. Models:** Kiro found the ONNX sources on Hugging Face, pinned each file to an exact commit and SHA-256, and wrote the download script (`models/download.ts`) and a smoke test (`worker/smoke-test.ts`). The `tech.md` steering said ECAPA-TDNN was "proven to run in Node via ONNX", but the SpeechBrain repo only ships PyTorch weights, so Kiro used a third-party ONNX conversion and wrote the missing audio feature code (`worker/fbank.ts`) from scratch. Kiro tested instead of trusting the model card: on real and text-to-speech clips, the documented preprocessing made real speech score as synthetic. Trying variants found that the ONNX needs per-window zero-mean, unit-variance scaling, after which real and synthetic separated cleanly. That finding is written up in `models/README.md`. Steering rule "no copying from the earlier proof-of-concept folder" was followed: that folder was never opened. Unit tests (`worker/audio.test.ts`) cover the audio helpers.

- **C. New check page:** Kiro read the Next.js 16 docs shipped inside 
ode_modules before writing route handlers, and used what they say (`params` is a Promise). Design choices came from the steering and spec: a consent checkbox that gates both recording and submitting (Req 1, "consent first"), a neutral "Couldn't check" error state (Req 7), and a file-based check store so the separate analysis worker (`tech.md`: models run in their own process) can share state with the web server. A `progress` field is already in the record for the progress bar. Kiro caught a build warning that would have bundled the 1.3 GB models into the deployed server, and fixed it with a `turbopackIgnore` comment. 11 new tests cover the store and the upload API, using real ffmpeg conversion. The steering file `structure.md` was updated for the new `config/`, `lib/` and `test/` folders.
