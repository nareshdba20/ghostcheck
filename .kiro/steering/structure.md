# Structure

```
ghostcheck/
  app/                  Next.js app (candidate + recruiter pages, API routes)
  worker/               background analysis worker
  checks/
    sameperson/         face match + speaker verification
    realperson/         face liveness + synthetic speech
    ownanswers/         timing, reading cadence, follow-up drop, focus, second voice
  report/               combines signals into a trust report + plain summary
  config/               limits and detection thresholds (one place for every number)
  lib/                  shared server code: check store, audio conversion
  test/                 test helpers
  models/               ONNX model download script (models are not committed)
  fixtures/             short consented test clips (real + synthetic)
  prisma/               schema + migrations
  docs/                 hackathon notes, prior research, demo script
```

Naming:
- Folders and files are kebab-case.
- Types are PascalCase.
- Functions are camelCase.

Every check folder has a `README.md` covering:
- what the check detects
- what it can't detect
- what causes false positives
