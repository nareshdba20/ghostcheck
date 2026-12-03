"use client";
// Shows where a check has got to. Polls while it is still waiting or running.
// Task G replaces the "done" message with the trust report.
import Link from "next/link";
import { useEffect, useState } from "react";
import type { CheckRecord } from "../../../lib/check-types";

const POLL_MS = 1500;

export function StatusView({ initial }: { initial: CheckRecord }) {
  const [check, setCheck] = useState(initial);
  const active = check.status === "uploaded" || check.status === "analysing";

  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/checks/${check.id}`, { cache: "no-store" });
        if (res.ok) setCheck((await res.json()) as CheckRecord);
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

      <section className="card" aria-live="polite">
        {check.status === "uploaded" && (
          <>
            <h2>Recordings received</h2>
            <p className="hint">Waiting for the analysis to start. The voice checks are added in the next build steps.</p>
          </>
        )}
        {check.status === "analysing" && (
          <>
            <h2>{progress?.stage ?? "Analysing"}</h2>
            {progress && progress.total > 0 ? (
              <>
                <progress value={progress.done} max={progress.total} />
                <p className="hint">{progress.done} of {progress.total}</p>
              </>
            ) : (
              <progress />
            )}
          </>
        )}
        {check.status === "done" && <h2>Analysis finished</h2>}
        {check.status === "error" && (
          <>
            <h2>Couldn’t check</h2>
            <p className="hint">{check.error ?? "Something stopped the check from finishing."} A person should review this one.</p>
          </>
        )}
      </section>

      <Link className="btn secondary" href="/check/new">Start another check</Link>
    </main>
  );
}
