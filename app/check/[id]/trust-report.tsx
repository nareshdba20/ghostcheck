"use client";
// The trust report (requirement 7): overall status, a plain summary, a timeline of every check, and each
// flag with its reason, confidence, evidence and innocent causes. Clicking a time plays the recording there.
import { useRef } from "react";
import { formatTime } from "../../../checks/format";
import type { CheckOutput, WindowScore } from "../../../checks/types";
import type { AnalysisResults } from "../../../lib/check-types";
import { CHECK_DESCRIPTIONS, CHECK_LABELS, buildReport, type ReportFlag } from "../../../report/build";
import { Ghost } from "../../ghost";

const STATE_LABELS: Record<string, string> = {
  match: "matches the enrollment",
  unclear: "unclear",
  mismatch: "doesn't match",
  real: "sounds real",
  synthetic: "sounds synthetic",
  no_speech: "no speech",
  not_scored: "not scored (long audio: every second stretch is checked)",
};

const EVIDENCE_LABELS: Record<string, string> = {
  windowsInARow: "Stretches in a row",
  meanSimilarity: "Average voice similarity",
  lowestSimilarity: "Lowest voice similarity",
  mismatchBelow: "Mismatch line",
  meanBefore: "Average similarity before",
  meanAfter: "Average similarity after",
  change: "Change",
  windowsBefore: "Stretches before",
  windowsAfter: "Stretches after",
  meanMargin: "Average model score",
  lowestMargin: "Lowest model score",
  syntheticBelow: "Synthetic line",
  syntheticWindows: "Synthetic-sounding stretches",
  scoredWindows: "Stretches scored",
  clip: "Recording",
};

function TimelineRow({ output, duration, onSeek }: { output: CheckOutput; duration: number; onSeek: (sec: number) => void }) {
  // overlapping windows (the voice match uses an 8 s window every 4 s): draw each one only up to the next
  // window's start, so the bar shows one state per moment
  const cells = output.windows.map((w, i): WindowScore & { drawEnd: number } => ({
    ...w,
    drawEnd: Math.min(w.endSec, output.windows[i + 1]?.startSec ?? w.endSec),
  }));
  return (
    <div className="tl-row">
      <div className="tl-label">{CHECK_LABELS[output.check]}</div>
      <div className="tl-col">
      <div className="tl-lane">
        {output.signals
          .filter((s) => s.evidence.clip !== "enrollment")
          .map((s, i) => (
            <button
              key={`g${i}`}
              type="button"
              className={`tl-ghost c-${s.confidence}`}
              style={{ left: `${(s.startSec / duration) * 100}%` }}
              title={`${s.reason} Click to listen.`}
              aria-label={`Listen from ${formatTime(s.startSec)}: ${s.reason}`}
              onClick={() => onSeek(s.startSec)}
            >
              <Ghost size={18} />
            </button>
          ))}
      </div>
      <div className="tl-track">
        {output.couldntCheck && <div className="tl-none">Couldn’t check</div>}
        {cells.map((w, i) => (
          <button
            key={i}
            type="button"
            className={`tl-cell s-${w.state}`}
            style={{ left: `${(w.startSec / duration) * 100}%`, width: `${((w.drawEnd - w.startSec) / duration) * 100}%` }}
            title={`${formatTime(w.startSec)}–${formatTime(w.endSec)}: ${STATE_LABELS[w.state] ?? w.state}${w.value === null ? "" : ` (${w.value})`}`}
            aria-label={`${formatTime(w.startSec)}: ${STATE_LABELS[w.state] ?? w.state}`}
            onClick={() => onSeek(w.startSec)}
          />
        ))}
        {output.signals
          .filter((s) => s.evidence.clip !== "enrollment")
          .map((s, i) => (
            <div
              key={`f${i}`}
              className={`tl-flag c-${s.confidence}`}
              style={{ left: `${(s.startSec / duration) * 100}%`, width: `${Math.max(0.8, ((s.endSec - s.startSec) / duration) * 100)}%` }}
              title={s.reason}
            />
          ))}
      </div>
      </div>
    </div>
  );
}

function FlagCard({ flag, onSeek }: { flag: ReportFlag; onSeek: (sec: number) => void }) {
  return (
    <article className={`flag-card c-${flag.confidence}`}>
      <header>
        <span className="flag-check">{flag.checkLabel}</span>
        <span className={`badge c-${flag.confidence}`}>{flag.confidence} confidence</span>
      </header>
      <h3>{flag.title}</h3>
      {flag.inInterview ? (
        <button type="button" className="time-link" onClick={() => onSeek(flag.startSec)}>
          ▶ {flag.kind === "voice_swap" ? `around ${formatTime(flag.startSec)}` : `${formatTime(flag.startSec)} – ${formatTime(flag.endSec)}`}
        </button>
      ) : (
        <p className="hint">In the enrollment clip, not the interview.</p>
      )}
      <p>{flag.reason}</p>
      <details>
        <summary>Evidence and innocent explanations</summary>
        <dl className="evidence">
          {Object.entries(flag.evidence).map(([k, v]) => (
            <div key={k}>
              <dt>{EVIDENCE_LABELS[k] ?? k}</dt>
              <dd>{String(v)}</dd>
            </div>
          ))}
        </dl>
        <p className="hint">A real, honest candidate can also cause this. For example:</p>
        <ul className="causes">
          {flag.innocentCauses.map((c) => <li key={c}>{c}</li>)}
        </ul>
      </details>
    </article>
  );
}

export function TrustReport({ checkId, results, interviewSec }: { checkId: string; results: AnalysisResults; interviewSec: number }) {
  const audio = useRef<HTMLAudioElement>(null);
  const report = buildReport(results.outputs, interviewSec);
  const duration = Math.max(interviewSec, 1);

  function seek(sec: number) {
    const a = audio.current;
    if (!a) return;
    a.currentTime = Math.max(0, sec - 1); // start a moment early, for context
    void a.play().catch(() => {});
  }

  return (
    <>
      <section className={`card status-card st-${report.status}`} aria-live="polite">
        {report.status === "needs_review" && <Ghost size={64} className="status-ghost" />}
        <p className="status-kicker">Trust report</p>
        <h2 className="status-label">{report.statusLabel}</h2>
        <p>{report.summary}</p>
      </section>

      <section className="card">
        <h2>Interview recording</h2>
        <audio ref={audio} controls preload="metadata" src={`/api/checks/${checkId}/audio`} />
        <div className="timeline">
          {results.outputs.map((o) => <TimelineRow key={o.check} output={o} duration={duration} onSeek={seek} />)}
          <div className="tl-row tl-axis">
            <div className="tl-label" />
            <div className="tl-track tl-axis-track">
              {[0, 0.25, 0.5, 0.75, 1].map((f) => (
                <span key={f} style={{ left: `${f * 100}%` }}>{formatTime(f * interviewSec)}</span>
              ))}
            </div>
          </div>
        </div>
        <p className="hint legend">
          <span className="key s-match" /> match or real <span className="key s-unclear" /> unclear
          <span className="key s-mismatch" /> doesn’t match or synthetic <span className="key s-no_speech" /> no speech or not scored.
          Click the bar or a time to listen.
        </p>
      </section>

      {report.flags.length > 0 && (
        <section>
          <h2 className="section-title">What needs review</h2>
          {report.flags.map((f) => <FlagCard key={f.id} flag={f} onSeek={seek} />)}
        </section>
      )}

      {report.notes.length > 0 && (
        <section>
          <h2 className="section-title">Noted, but not enough on its own to need review</h2>
          {report.notes.map((f) => <FlagCard key={f.id} flag={f} onSeek={seek} />)}
        </section>
      )}

      {report.couldntCheck.length > 0 && (
        <section className="card">
          <h2>Couldn’t check</h2>
          {report.couldntCheck.map((c) => (
            <p key={c.check}><strong>{c.label}:</strong> {c.reason}</p>
          ))}
        </section>
      )}

      <section className="card">
        <h2>What was checked</h2>
        <ul className="checked">
          {results.outputs.map((o) => (
            <li key={o.check}>
              <strong>{CHECK_LABELS[o.check]}.</strong> {CHECK_DESCRIPTIONS[o.check]}{" "}
              {o.couldntCheck ? "Couldn’t check." : o.signals.length ? `${o.signals.length} flag${o.signals.length === 1 ? "" : "s"}.` : "Nothing found."}
            </li>
          ))}
        </ul>
        <p className="hint">
          GhostCheck never rejects anyone. It points to moments worth a listen; a person reviews them and decides. Checks of
          faces and of whether answers are the candidate’s own are not part of this build.
        </p>
      </section>
    </>
  );
}
