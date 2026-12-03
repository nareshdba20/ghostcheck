"use client";
// Shows where a check has got to while it runs, then the trust report.
import Link from "next/link";
import { useEffect, useState } from "react";
import type { AnalysisResults, CheckRecord } from "../../../lib/check-types";
import { ReviewPanel } from "./review-panel";
import { TrustReport } from "./trust-report";

const POLL_MS = 1500;
type View = CheckRecord & { results: AnalysisResults | null };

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

      {check.status === "done" && check.results && (
        <TrustReport checkId={check.id} results={check.results} interviewSec={check.interview.durationSec} />
      )}
      {check.status === "done" && !check.results && (
        <section className="card">
          <h2>Couldn’t check</h2>
          <p className="hint">The analysis finished but its results couldn’t be read. A person should review this one.</p>
        </section>
      )}
      {(check.status === "done" || check.status === "error") && <ReviewPanel checkId={check.id} initial={check.review} />}

      <Link className="btn secondary" href="/check/new">Start another check</Link>
    </main>
  );
}
