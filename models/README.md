# Models

The ONNX files are not committed (they are about 1.3 GB). Download them once:

```bash
npm run models             # downloads what is missing, checks every file's SHA-256
npm run models -- --verify # also re-checks files that are already there
```

Files go to this folder, or to `MODELS_DIR` if you set it in `.env`. Each download is pinned to an exact Hugging Face commit, so everyone gets identical bytes.

| File | What it does | Source | Licence |
|---|---|---|---|
| `spectra-aasist3.onnx` (1.28 GB) | Scores 4-second windows as real or synthetic speech | [lab260/Spectra-AASIST3](https://huggingface.co/lab260/Spectra-AASIST3), ONNX file published by the authors | Apache-2.0 |
| `ecapa-speaker-v1.onnx` (83 MB) | Turns speech into a 192-number voiceprint | ONNX conversion by [vedk00](https://huggingface.co/vedk00/ecapa-voxceleb-speaker-embedding-onnx) of [speechbrain/spkrec-ecapa-voxceleb](https://huggingface.co/speechbrain/spkrec-ecapa-voxceleb) (ECAPA-TDNN, trained on VoxCeleb) | Apache-2.0 |
| `ecapa-fbank-201x80.bin` (64 KB) | Mel filterbank matrix that the ECAPA model's input features are built with | same package as above | Apache-2.0 |

For the submission write-up: both models are open-source and used unchanged. The ECAPA ONNX conversion is third-party; the original SpeechBrain model is by Ravanelli et al.

## How we feed them (all of this lives in `worker/`)

- **Spectra-AASIST3:** 16 kHz mono audio, pre-emphasis 0.97, cut or repeated to exactly 64,600 samples (about 4.04 s), then scaled to zero mean and unit variance. Output is two logits; index 1 is "real". The scaling step is not in the model card. Without it, real speech scored as synthetic in our tests, so it was found by trying it on real and text-to-speech clips.
- **ECAPA-TDNN:** 80-band log-mel features (25 ms Hamming window, 10 ms hop, 80 dB floor, mean removed per band), computed in `worker/fbank.ts`. Compare two embeddings with cosine similarity.

## Measured on this project's machine (12-core laptop CPU)

- Spectra-AASIST3 takes 80 to 100 seconds to load and uses about 1.7 GB of RAM. Scoring one 4 s window takes about 2 s. Load it once per process.
- ECAPA loads in under a second. 8 seconds of audio takes about 0.7 s.

## Early sanity checks (not a benchmark)

Four clips: two real speakers from public VoxCeleb samples (4 s and 18 s), and two Windows text-to-speech voices (30 s each).

- Real-minus-synthetic margin per window: real +2.3 to +4.7, text-to-speech -4.6 to -7.6.
- Voice similarity: same real speaker (two halves of one clip) 0.70; different real speakers about 0.02.

This is far too small to set thresholds on. Task E and the fairness work need the team's own recordings.
