"use client";
// Shows where a check has got to, and a plain list of what each check found.
// Task G replaces the results section with the full trust report (status, timeline, summary).
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatTime } from "../../../checks/format";
import type { AnalysisResults, CheckRecord } from "../../../lib/check-types";

const POLL_MS = 1500;
type View = CheckRecord & { results: AnalysisResults | null };

const CHECK_NAMES: Record<string, string> = {
  sameperson: "Same person (voice match)",
  realperson: "Real person (synthetic voice)",
  ownanswers: "Own answers",
};

export function StatusView({ initial }: { initial: View }) {
  const [check, setCheck] = useState(initial);
  const active = check.status === "uploaded" || check.status === "analysing";

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/checks/${check.id}`, { cache: "no-store" });
        if (res.ok) setCheck((await res.json()) as View);
      } catch {
        /* the server is busy or restarting: try again on the next tick */
      }
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [active, check.id]);

  const { progress } = check;
  return (
    <main>
      <h1>{check.label ?? "Check"}</h1>
      <p className="lede">
        Enrollment {check.enrollment.durationSec.toFixed(1)} s · Interview {check.interview.durationSec.toFixed(1)} s
      </p>

      {check.status !== "done" && (
        <section className="card" aria-live="polite">
          {check.status === "uploaded" && (
            <>
              <h2>Recordings received</h2>
              <p className="hint">
                Waiting for the analysis worker. If it has just started, it needs about 2 minutes to load its models first.
              </p>
              <progress />
            </>
          )}
          {check.status === "analysing" && (
            <>
              <h2>{progress?.stage ?? "Analysing"}</h2>
              {progress && progress.total > 0 ? (
                <>
                  <progress value={progress.done} max={progress.total} />
                  <p className="hint">{progress.done} of {progress.total} stretches checked</p>
                </>
              ) : (
                <progress />
              )}
            </>
          )}
          {check.status === "error" && (
            <>
              <h2>Couldn’t check</h2>
              <p className="hint">{check.error ?? "Something stopped the check from finishing."} A person should review this one.</p>
            </>
          )}
        </section>
      )}

      {check.status === "done" && check.results?.outputs.map((o) => (
        <section className="card" key={o.check}>
          <h2>{CHECK_NAMES[o.check] ?? o.check}</h2>
          {o.couldntCheck ? (
            <p className="hint"><strong>Couldn’t check.</strong> {o.couldntCheck}</p>
          ) : o.signals.length === 0 ? (
            <p className="hint">No concerns found.</p>
          ) : (
            o.signals.map((s, i) => (
              <div key={i} className="flag">
                <p>
                  <strong>Needs review</strong> · {formatTime(s.startSec)}–{formatTime(s.endSec)} · confidence {s.confidence}
                </p>
                <p>{s.reason}</p>
                <p className="hint">Could also be caused by: {s.innocentCauses.join(" ")}</p>
              </div>
            ))
          )}
        </section>
      ))}

      <Link className="btn secondary" href="/check/new">Start another check</Link>
    </main>
  );
}
