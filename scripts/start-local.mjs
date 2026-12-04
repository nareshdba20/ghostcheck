// `npm start`: runs GhostCheck locally. It starts the web app and the analysis worker together, gives
// both the same settings from .env (if there is one), and stops both on Ctrl+C or if either one stops.
//   npm run build   (once, and again after pulling changes)
//   npm start       then open http://localhost:3000   (PORT=3001 npm start to use another port)
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = process.env.PORT || "3000";

if (existsSync(join(ROOT, ".env")) && typeof process.loadEnvFile === "function") process.loadEnvFile(join(ROOT, ".env"));

const modelsDir = resolve(ROOT, process.env.MODELS_DIR || "models");
const missing = ["spectra-aasist3.onnx", "ecapa-speaker-v1.onnx", "ecapa-fbank-201x80.bin"].filter((f) => !existsSync(join(modelsDir, f)));
if (missing.length) {
  console.error(`The models are missing (${missing.join(", ")}). Run "npm run models" first (about 1.3 GB, once).`);
  process.exit(1);
}
if (!existsSync(join(ROOT, ".next", "BUILD_ID"))) {
  console.error('The web app is not built yet. Run "npm run build" first.');
  process.exit(1);
}

const children = [];
let stopping = false;

function run(name, args) {
  const child = spawn(process.execPath, args, { cwd: ROOT, env: process.env, stdio: ["ignore", "pipe", "pipe"] });
  const prefix = (stream, out) => {
    let rest = "";
    stream.on("data", (chunk) => {
      const lines = (rest + chunk).split(/\r?\n/);
      rest = lines.pop();
      // the worker already tags its own lines ("[worker] ..."), so don't tag them twice
      for (const line of lines) out.write(line.startsWith(`[${name}]`) ? `${line}\n` : `[${name}] ${line}\n`);
    });
  };
  prefix(child.stdout, process.stdout);
  prefix(child.stderr, process.stderr);
  child.on("exit", (code) => {
    if (!stopping) {
      console.error(`[${name}] stopped (exit code ${code}). Stopping GhostCheck.`);
      stop(code || 1);
    }
  });
  children.push(child);
}

function stop(code = 0) {
  stopping = true;
  for (const c of children) if (c.exitCode === null) c.kill();
  setTimeout(() => process.exit(code), 500);
}

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

run("web", [join(ROOT, "node_modules", "next", "dist", "bin", "next"), "start", "-p", PORT]);
run("worker", [join(ROOT, "node_modules", "tsx", "dist", "cli.mjs"), join(ROOT, "worker", "run.ts")]);

console.log(`\nGhostCheck is starting. Open http://localhost:${PORT}`);
console.log("The worker loads its models first (about 1-2 minutes). Checks uploaded meanwhile wait in the queue.");
console.log("Press Ctrl+C to stop.\n");
