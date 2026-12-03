# Real-person check (synthetic voice)

Covers requirement 5.2, and part of 2.2 (checking the enrollment itself). Face liveness (5.1) is out of scope for the hackathon.

## What it detects
- **`synthetic_voice`:** a stretch of the interview where the voice sounds machine-generated, such as text-to-speech or a voice changer played into the microphone. It flags only when 3 or more scored 4-second windows in a row sound synthetic, about 12 seconds.
- **`synthetic_enrollment`:** the enrollment clip itself sounds synthetic, in at least 2 windows and at least half of them. The enrollment is the reference for the voice match, so a fake enrollment would make that match meaningless.

## How it works
1. The audio is cut into back-to-back 4-second windows (64,600 samples), the length Spectra-AASIST3 takes.
2. Windows with less than half speech are skipped, using the speech detector in `worker/vad.ts`. **On audio longer than 60 seconds only every second window is scored**, which halves the time. Skipped windows show as "not scored" on the timeline.
3. The model gives each window a margin: its "real" score minus its "synthetic" score. Below −3 is "synthetic", 0 or above is "real", and anything between is "unclear".
4. `score.ts` turns the windows into flags. A "real" or "unclear" window ends a run.

The model loads once per worker process, which takes 1 to 2 minutes and about 1.7 GB of RAM, and stays in memory. Scoring takes 2 to 3 seconds per window on a laptop CPU.

All numbers are in `config/thresholds.ts`, with the measurements they're based on. **They are starting values, not tuned yet.**

## What it can't detect
- **Untested on modern neural voices.** So far it has only been measured on older Windows text-to-speech voices, which it scores clearly as synthetic (−4.6 to −7.6). Amazon Polly neural voices, ElevenLabs and voice clones have not been tried yet. Test with the actual demo audio before relying on it.
- Synthetic stretches shorter than about 12 seconds, such as a single generated sentence.
- A real person reading an AI-written answer. That's the own-answers check's job.

## What causes false positives
- **Heavy compression or a bad line.** This is the biggest known risk. The same real reader, converted to phone quality (8 kHz, 12 kbps), dropped from about +18 to between −1.8 and +3.0. That's still above the −3 line, but closer than any other real audio tested. Very low-bandwidth calls could cross it.
- Noise suppression, voice effects or audio filters in the call app or headset.
- Audio played from speakers in the room, such as a video or someone else's recording.

Every flag lists these causes next to its evidence. GhostCheck never rejects anyone: a person reviews the flag.
