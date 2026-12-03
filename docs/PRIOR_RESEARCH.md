# Prior research (already tested, Sept 2026)

These are findings from an earlier proof of concept, kept in a separate folder on the same machine: `N:/Software/ai-voice-detector-poc` (see its `VOICE_INTEGRITY_PLAN.md`). Read them for the findings. Don't copy that code if the hackathon only allows new code.

## Synthetic voice detection: Spectra-AASIST3

- Runs in Node.js through ONNX and `onnxruntime-node`, a bit-exact match with the Python reference.
- **Synthetic test:** 140 seconds of real speech, then 45 seconds of AI voice, then real speech, then WhatsApp-compressed real speech. All 35 four-second windows were scored correctly: no false positives, no misses.
- **Not yet stress-tested:** a single misfire on real speech. Use a "several windows in a row" rule before flagging.
- It was noisier and less certain on some real recordings, so don't rely on it alone.
- Needs about 1.7 GB of RAM, so run it in its own worker, not inside the web server.

## Same voice the whole way through: ECAPA-TDNN speaker verification

- **Real test:** an 11 minute 45 second recording with a genuine mid-session switch to a ChatGPT voice, scanned in 8-second windows.
  - Before the switch, 83.9% of windows matched the reference voice.
  - After the switch, 0% matched.
  - The split was clean, with no drift.
- This was a clearer signal than synthetic-voice detection alone.
- **The reference sample is what matters most.** Capture it once at application time, before there's any reason to bring in a stand-in. Check the reference itself for synthetic voice before trusting it, and ask for a re-record if it fails.

## What recruiters say gives cheaters away (from Reddit threads, Dec 2026)

- The same-length pause before every answer.
- Eyes moving side to side, as if reading.
- Answers falling apart on the second or third follow-up question.
- These are hard to see on phone calls, with no video. Voice and timing signals matter most there.
