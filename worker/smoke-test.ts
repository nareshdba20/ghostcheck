// Smoke test for the two ONNX models.
//   npm run smoke                         load both models, check shapes / finite values / repeatability
//   npm run smoke -- --fast               skip Spectra-AASIST3 (its load takes 1-2 minutes)
//   npm run smoke -- a.wav b.wav          also compare two 16 kHz mono 16-bit WAV files:
//                                         same-voice score, and a real-vs-synthetic score for each
import { SPOOF_WINDOW, SAMPLE_RATE, SpeakerModel, SpoofModel, cosineSimilarity } from "./onnx-models";
import { readWav } from "./wav";

let failures = 0;
function check(ok: boolean, what: string, detail = ""): void {
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
}
const secs = (t0: number) => `${((Date.now() - t0) / 1000).toFixed(1)} s`;
const rssMb = () => `${Math.round(process.memoryUsage().rss / 1048576)} MB RAM`;

/** Deterministic pseudo-random noise, so runs are repeatable. */
function noise(seconds: number, seed: number): Float32Array {
  let s = seed >>> 0;
  return Float32Array.from({ length: Math.round(seconds * SAMPLE_RATE) }, () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return ((s / 0xffffffff) * 2 - 1) * 0.1;
  });
}

function loadWavFile(path: string): Float32Array {
  const { samples, sampleRate } = readWav(path);
  if (sampleRate !== SAMPLE_RATE) {
    throw new Error(`${path} is ${sampleRate} Hz; convert it first, for example: ffmpeg -i in.wav -ar 16000 -ac 1 out.wav`);
  }
  return samples;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const fast = args.includes("--fast");
  const files = args.filter((a) => !a.startsWith("--"));

  // ---- speaker model (ECAPA-TDNN)
  let t0 = Date.now();
  const speaker = await SpeakerModel.load();
  console.log(`loaded ECAPA-TDNN in ${secs(t0)}, ${rssMb()}`);
  const a = noise(8, 1);
  const b = noise(8, 2);
  t0 = Date.now();
  const ea = await speaker.embed(a);
  console.log(`embedded 8 s of audio in ${secs(t0)}`);
  const ea2 = await speaker.embed(a);
  const eb = await speaker.embed(b);
  check(ea.length === 192, "ECAPA embedding has 192 numbers", `got ${ea.length}`);
  check(ea.every(Number.isFinite), "ECAPA embedding is finite");
  check(cosineSimilarity(ea, ea2) > 0.9999, "same audio gives the same embedding");
  check(cosineSimilarity(ea, eb) < 0.9999, "different audio gives a different embedding");

  // ---- synthetic-speech model (Spectra-AASIST3)
  let spoof: SpoofModel | undefined;
  if (fast) {
    console.log("skipped Spectra-AASIST3 (--fast)");
  } else {
    t0 = Date.now();
    console.log("loading Spectra-AASIST3, this takes 1-2 minutes ...");
    spoof = await SpoofModel.load();
    console.log(`loaded Spectra-AASIST3 in ${secs(t0)}, ${rssMb()}`);
    t0 = Date.now();
    const s1 = await spoof.score(noise(SPOOF_WINDOW / SAMPLE_RATE, 3));
    console.log(`scored one ${(SPOOF_WINDOW / SAMPLE_RATE).toFixed(1)} s window in ${secs(t0)}`);
    const s2 = await spoof.score(noise(SPOOF_WINDOW / SAMPLE_RATE, 3));
    const short = await spoof.score(noise(2, 4)); // shorter than a window: must still work
    check(Number.isFinite(s1.bonafideLogit) && Number.isFinite(s1.spoofLogit), "AASIST3 logits are finite");
    check(s1.bonafideProb >= 0 && s1.bonafideProb <= 1, "AASIST3 probability is between 0 and 1");
    check(Math.abs(s1.bonafideLogit - s2.bonafideLogit) < 1e-3, "same window gives the same score");
    check(Number.isFinite(short.bonafideLogit), "a clip shorter than one window still scores");
  }

  // ---- optional: your own recordings
  if (files.length) {
    console.log("\nYour files:");
    const clips = files.map((f) => ({ f, x: loadWavFile(f) }));
    const embeds = [];
    for (const c of clips) embeds.push(await speaker.embed(c.x));
    for (let i = 1; i < clips.length; i++) {
      console.log(`  voice similarity ${files[0]} vs ${files[i]}: ${cosineSimilarity(embeds[0], embeds[i]).toFixed(3)} (1 = identical voice, near 0 = different)`);
    }
    if (spoof) {
      for (const c of clips) {
        const scores: string[] = [];
        for (let s = 0; s + SPOOF_WINDOW <= c.x.length && scores.length < 8; s += SAMPLE_RATE * 4) {
          const r = await spoof.score(c.x.subarray(s, s + SPOOF_WINDOW));
          scores.push((r.bonafideLogit - r.spoofLogit).toFixed(1));
        }
        console.log(`  ${c.f}: real-minus-synthetic margin per 4 s window: ${scores.join(" ") || "(too short)"}  (positive = sounds real)`);
      }
    }
  }

  await speaker.release();
  await spoof?.release();
  console.log(failures ? `\n${failures} check(s) FAILED` : "\nSmoke test passed");
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(`\nERROR: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
