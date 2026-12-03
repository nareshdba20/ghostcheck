// Downloads the two ONNX models GhostCheck needs into ./models (or $MODELS_DIR).
// Models are NOT committed. Run once:  npm run models
//
// Each file is pinned to an exact Hugging Face commit and checked against a SHA-256,
// so everyone gets byte-identical models. Re-running skips files that are already there.
//   npm run models              download what is missing (size check only)
//   npm run models -- --verify  also re-hash files that already exist
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

export interface ModelFile {
  /** file name inside the models folder */
  name: string;
  url: string;
  sha256: string;
  bytes: number;
  /** what it is for, and where it comes from */
  note: string;
}

export const MODEL_FILES: ModelFile[] = [
  {
    name: "spectra-aasist3.onnx",
    url: "https://huggingface.co/lab260/Spectra-AASIST3/resolve/e72161fde31222932934743ae2e6abc111e6c648/spectra-aasist3.onnx",
    sha256: "5f05c29a01ad80c702b32654db87c2aa6e467c11c67b6d47f2fac873f846cae9",
    bytes: 1279022864,
    note: "Spectra-AASIST3 synthetic-speech detector (lab260/Spectra-AASIST3, Apache-2.0)",
  },
  {
    name: "ecapa-speaker-v1.onnx",
    url: "https://huggingface.co/vedk00/ecapa-voxceleb-speaker-embedding-onnx/resolve/a9cb9321b07b4ee5b0ea47fdd25242d9cacd824a/model/ecapa-speaker-v1.onnx",
    sha256: "f46380bbaeddb929fb3a10ab63a4b1877a50e3d1e5fdd55a1b618d5651d3f64e",
    bytes: 83476039,
    note: "ECAPA-TDNN speaker embedding, ONNX conversion of speechbrain/spkrec-ecapa-voxceleb (Apache-2.0), converted by vedk00",
  },
  {
    name: "ecapa-fbank-201x80.bin",
    url: "https://huggingface.co/vedk00/ecapa-voxceleb-speaker-embedding-onnx/resolve/a9cb9321b07b4ee5b0ea47fdd25242d9cacd824a/model/fbank-80x201-f32.bin",
    sha256: "024e5073b7cfedee84408dc68dd6bafa02808fc786e67f1314e9c918297f5a63",
    bytes: 64320,
    note: "Frozen SpeechBrain mel filterbank matrix (float32), needed to turn audio into ECAPA input features",
  },
];

export function modelsDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  return resolve(process.env.MODELS_DIR ?? here);
}

async function sha256Of(path: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(path), hash);
  return hash.digest("hex");
}

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(1)} MB`;

async function download(file: ModelFile, dest: string): Promise<void> {
  const headers: Record<string, string> = {};
  if (process.env.HF_TOKEN) headers.Authorization = `Bearer ${process.env.HF_TOKEN}`; // optional, only for rate limits
  const res = await fetch(file.url, { headers, redirect: "follow" });
  if (!res.ok || !res.body) throw new Error(`download failed: HTTP ${res.status} for ${file.url}`);

  const part = `${dest}.part`;
  const hash = createHash("sha256");
  let got = 0;
  let lastShown = 0;
  const out = createWriteStream(part);
  const body = Readable.fromWeb(res.body as import("node:stream/web").ReadableStream);
  body.on("data", (chunk: Buffer) => {
    hash.update(chunk);
    got += chunk.length;
    if (got - lastShown > 50 * 1024 * 1024) {
      lastShown = got;
      process.stdout.write(`\r  ${mb(got)} / ${mb(file.bytes)}   `);
    }
  });
  await pipeline(body, out);
  process.stdout.write("\r");

  const digest = hash.digest("hex");
  if (digest !== file.sha256) {
    rmSync(part, { force: true });
    throw new Error(`checksum mismatch for ${file.name}: expected ${file.sha256}, got ${digest}`);
  }
  renameSync(part, dest);
}

export async function downloadModels(opts: { verify?: boolean } = {}): Promise<void> {
  const dir = modelsDir();
  mkdirSync(dir, { recursive: true });
  for (const file of MODEL_FILES) {
    const dest = join(dir, file.name);
    if (existsSync(dest) && statSync(dest).size === file.bytes) {
      if (!opts.verify) {
        console.log(`ok       ${file.name} (already downloaded)`);
        continue;
      }
      if ((await sha256Of(dest)) === file.sha256) {
        console.log(`ok       ${file.name} (checksum verified)`);
        continue;
      }
      console.log(`corrupt  ${file.name}, downloading again`);
    }
    console.log(`download ${file.name} (${mb(file.bytes)})\n         ${file.note}`);
    await download(file, dest);
    console.log(`done     ${file.name}, checksum verified`);
  }
  console.log(`\nModels are in ${dir}`);
}

// run directly: npm run models
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  downloadModels({ verify: process.argv.includes("--verify") }).catch((err) => {
    console.error(`\nERROR: ${err instanceof Error ? err.message : err}`);
    process.exit(1);
  });
}
