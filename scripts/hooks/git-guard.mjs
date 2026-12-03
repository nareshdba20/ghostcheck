// Kiro hook (PreToolUse on shell commands): enforces this repo's git rules before a command runs.
// Kiro passes the pending tool call as JSON on stdin. Exit 2 blocks the command and shows stderr to the agent.
//   - commits and pushes only as nareshdba20, only to git@github-personal:nareshdba20/ghostcheck.git
//   - files are staged by name: no `git add -A`, `git add --all` or `git add .`
//   - the hackathon rules PDF is never staged; no force-push
// Run it by hand to test:  echo {"command":"git push"} | node scripts/hooks/git-guard.mjs
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const USER = "nareshdba20";
const REMOTE = "git@github-personal:nareshdba20/ghostcheck.git";

function readStdin() {
  try {
    return execFileSync(process.execPath, ["-e", "process.stdin.pipe(process.stdout)"], { stdio: ["inherit", "pipe", "ignore"] }).toString();
  } catch {
    return "";
  }
}

function git(...args) {
  try {
    return execFileSync("git", args, { cwd: REPO, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
}

function block(reason) {
  process.stderr.write(`Blocked by the git-guard hook: ${reason}\nSee .kiro/steering/git.md.\n`);
  process.exit(2);
}

// The tool call arrives as JSON; JSON escapes are undone so the command text can be matched as typed.
const raw = readStdin();
let text = raw;
try {
  text = JSON.stringify(JSON.parse(raw)).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
} catch {
  /* not JSON: match the raw text */
}

const has = (re) => re.test(text);

if (!has(/\bgit\b/)) process.exit(0); // not a git command: nothing to check

if (has(/\bgit\s+add\s+(-A\b|--all\b|\.(\s|$|["';&|]))/)) {
  block("stage files by name (git add -- <file>), not with `git add -A`, `--all` or `.`.");
}
if (has(/\bgit\s+add\b[^\n;&|]*\.pdf/i)) {
  block("the hackathon rules PDF must never be committed.");
}
if (has(/\bgit\s+push\b[^\n;&|]*(\s--force\b|\s-f\b|\s--force-with-lease\b)/)) {
  block("no force-push on this repo.");
}
if (has(/\bgit\s+(commit|push)\b/)) {
  const name = git("config", "user.name");
  if (name !== USER) block(`git user.name is "${name || "(not set)"}", but this repo commits only as ${USER}.`);
  const remote = git("remote", "get-url", "origin");
  if (remote !== REMOTE) block(`origin is "${remote || "(not set)"}", but this repo pushes only to ${REMOTE}.`);
}
process.exit(0);
