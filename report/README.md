# Trust report

Combines the Signals from every check into one report per check session (requirement 7).

## What it shows
- **Overall status:** "No concerns", "Needs review" or "Couldn't check". Never "pass" or "fail".
- **A plain summary.** In the hackathon build it comes from a template (`writeSummary`), so it works without any AI service. Bedrock Nova could replace it later.
- **A timeline bar** for each check, coloured by what each stretch measured: match or real, unclear, mismatch or synthetic, no speech. Clicking it plays the recording from that moment.
- **Each flag** with its check, reason, confidence, timestamps (click to listen), evidence numbers, and the innocent explanations a real candidate could cause (requirement 7.3).

## The status rule (`decideStatus`)
From the design: a single weak signal never makes the status "Needs review".
1. **Needs review:** any high-confidence signal, or medium-confidence signals from **two different checks**. Two signals from the same check, such as a voice swap and a voice mismatch over the same stretch, describe one observation, so they don't count as independent.
2. **Couldn't check:** otherwise, if any check couldn't run (too little speech, model not available).
3. **No concerns:** otherwise.

Signals that don't reach "Needs review" are still shown under "Noted, but not enough on its own to need review", with their evidence. Nothing is hidden from the recruiter.

The concern level only goes up as signals are added: No concerns < Couldn't check < Needs review.

## What it can't do
- It can't decide anything. A person reviews every flag.
- It is only as good as the checks. Thresholds are starting values (see `config/thresholds.ts`).

## Not in the hackathon build
- The "Reviewed: OK" / "Reviewed: concern" buttons with a note (requirement 7.4).
- A Bedrock-written summary.
