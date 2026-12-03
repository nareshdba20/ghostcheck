// Combines every check's Signals into one trust report (requirement 7).
// The report never says "pass" or "fail" and never decides: it says what needs a person's review, and why.
import { formatTime } from "../checks/format";
import type { CheckName, CheckOutput, Confidence, Signal } from "../checks/types";

export type ReportStatus = "no_concerns" | "needs_review" | "couldnt_check";

export const STATUS_LABELS: Record<ReportStatus, string> = {
  no_concerns: "No concerns",
  needs_review: "Needs review",
  couldnt_check: "Couldn't check",
};

/** Concern level, for comparing statuses. Adding a signal can only keep or raise it. */
export const STATUS_RANK: Record<ReportStatus, number> = { no_concerns: 0, couldnt_check: 1, needs_review: 2 };

export const CHECK_LABELS: Record<CheckName, string> = {
  sameperson: "Same person",
  realperson: "Real voice",
  ownanswers: "Own answers",
};

export const CHECK_DESCRIPTIONS: Record<CheckName, string> = {
  sameperson: "Is the voice in the interview the same as in the enrollment, all the way through?",
  realperson: "Does the voice sound like a real person rather than a synthetic or machine-generated one?",
  ownanswers: "Are the answers the candidate's own?",
};

const KIND_TITLES: Record<string, string> = {
  voice_mismatch: "Voice doesn't match the enrollment",
  voice_swap: "Possible mid-interview swap",
  synthetic_voice: "Voice sounds synthetic",
  synthetic_enrollment: "Enrollment clip sounds synthetic",
};

export interface ReportFlag extends Signal {
  id: string;
  title: string;
  checkLabel: string;
  /** False for flags about the enrollment clip, which have no position in the interview recording. */
  inInterview: boolean;
}

export interface Report {
  status: ReportStatus;
  statusLabel: string;
  /** A few plain sentences for the recruiter. */
  summary: string;
  /** Counted towards "Needs review". Empty unless the status is needs_review. */
  flags: ReportFlag[];
  /** Flags that, on their own, are not enough to need review. Still shown, with their evidence. */
  notes: ReportFlag[];
  couldntCheck: Array<{ check: CheckName; label: string; reason: string }>;
  checksRun: CheckName[];
}

/**
 * The combining rule from the design: a single weak signal never makes the status "Needs review".
 * It takes a strong (high-confidence) signal, or medium signals from two independent checks.
 * Two signals from the same check (for example a voice swap and a voice mismatch over the same
 * stretch) describe one observation, so they don't count as independent.
 * Otherwise, if any check couldn't run, the status is "Couldn't check", never "No concerns".
 */
export function decideStatus(signals: Array<Pick<Signal, "check" | "confidence">>, anyCouldntCheck: boolean): ReportStatus {
  if (signals.some((s) => s.confidence === "high")) return "needs_review";
  const mediumChecks = new Set(signals.filter((s) => s.confidence === "medium").map((s) => s.check));
  if (mediumChecks.size >= 2) return "needs_review";
  return anyCouldntCheck ? "couldnt_check" : "no_concerns";
}

const CONFIDENCE_ORDER: Record<Confidence, number> = { high: 0, medium: 1, low: 2 };

function toFlag(s: Signal, i: number): ReportFlag {
  return {
    ...s,
    id: `${s.check}-${s.kind}-${i}`,
    title: KIND_TITLES[s.kind] ?? s.kind,
    checkLabel: CHECK_LABELS[s.check],
    inInterview: s.evidence.clip !== "enrollment",
  };
}

function describe(f: ReportFlag): string {
  const title = f.title.charAt(0).toLowerCase() + f.title.slice(1);
  if (!f.inInterview) return title;
  if (f.kind === "voice_swap") return `${title} around ${formatTime(f.startSec)}`;
  return `${title} from ${formatTime(f.startSec)} to ${formatTime(f.endSec)}`;
}

function list(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** The plain-language summary. A template, so it works without any AI service. */
export function writeSummary(r: Omit<Report, "summary">, interviewSec: number): string {
  const length = `${formatTime(interviewSec)} of interview audio`;
  const parts: string[] = [];
  if (r.status === "needs_review") {
    const n = r.flags.length;
    parts.push(`${n === 1 ? "One thing needs" : `${n} things need`} a person's review: ${list(r.flags.map(describe))}.`);
    parts.push("Listen to those moments before deciding. Each flag also lists innocent reasons a real candidate could cause it.");
  } else if (r.status === "couldnt_check") {
    parts.push(`Part of this interview couldn't be checked: ${list(r.couldntCheck.map((c) => c.label.toLowerCase()))}. The reasons are below.`);
    parts.push("That's not a concern about the candidate. It means the result is incomplete, so a person should look at it.");
  } else {
    const done: string[] = [];
    if (r.checksRun.includes("sameperson")) done.push("the voice matched the enrollment");
    if (r.checksRun.includes("realperson")) done.push("no synthetic voice was found");
    parts.push(`In ${length}, ${list(done)}.`);
  }
  if (r.notes.length) {
    parts.push(`${r.notes.length === 1 ? "One smaller observation is" : `${r.notes.length} smaller observations are`} listed too; on ${r.notes.length === 1 ? "its" : "their"} own ${r.notes.length === 1 ? "it isn't" : "they aren't"} enough to need review.`);
  }
  parts.push("GhostCheck only flags things for review. A person makes every decision.");
  return parts.join(" ");
}

export function buildReport(outputs: CheckOutput[], interviewSec: number): Report {
  const signals = outputs.flatMap((o) => o.signals);
  const couldntCheck = outputs
    .filter((o) => o.couldntCheck)
    .map((o) => ({ check: o.check, label: CHECK_LABELS[o.check], reason: o.couldntCheck as string }));
  // an output with nothing measured (for example no outputs at all) also can't support "No concerns"
  const status = outputs.length === 0 ? "couldnt_check" : decideStatus(signals, couldntCheck.length > 0);

  const all = signals
    .map(toFlag)
    .sort((a, b) => Number(b.inInterview === false) - Number(a.inInterview === false) || a.startSec - b.startSec || CONFIDENCE_ORDER[a.confidence] - CONFIDENCE_ORDER[b.confidence]);
  const base = {
    status,
    statusLabel: STATUS_LABELS[status],
    flags: status === "needs_review" ? all : [],
    notes: status === "needs_review" ? [] : all,
    couldntCheck,
    checksRun: outputs.filter((o) => !o.couldntCheck).map((o) => o.check),
  };
  return { ...base, summary: writeSummary(base, interviewSec) };
}
