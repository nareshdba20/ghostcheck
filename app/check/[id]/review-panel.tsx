"use client";
// The recruiter's own decision, after listening (requirement 7.4). GhostCheck never fills this in.
import { useState } from "react";
import type { Review, ReviewOutcome } from "../../../lib/check-types";
import { LIMITS } from "../../../config/limits";

const LABELS: Record<ReviewOutcome, string> = { ok: "Reviewed: OK", concern: "Reviewed: concern" };

export function ReviewPanel({ checkId, initial }: { checkId: string; initial?: Review }) {
  const [review, setReview] = useState<Review | undefined>(initial);
  const [editing, setEditing] = useState(!initial);
  const [note, setNote] = useState(initial?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(outcome: ReviewOutcome) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/checks/${checkId}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome, note }),
      });
      const data = (await res.json().catch(() => ({}))) as { review?: Review; error?: string };
      if (!res.ok || !data.review) {
        setError(data.error ?? "The review couldn't be saved. Please try again.");
      } else {
        setReview(data.review);
        setEditing(false);
      }
    } catch {
      setError("Couldn't reach the server. Please try again.");
    }
    setBusy(false);
  }

  return (
    <section className="card review-panel">
      <h2>Your review</h2>
      {review && !editing ? (
        <>
          <p className={`review-outcome r-${review.outcome}`}>{LABELS[review.outcome]}</p>
          {review.note && <p className="review-note">{review.note}</p>}
          <p className="hint">Saved {new Date(review.reviewedAt).toLocaleString()}.</p>
          <button type="button" className="btn secondary" onClick={() => setEditing(true)}>Change review</button>
        </>
      ) : (
        <>
          <p className="hint">
            Your decision, after listening to the flagged moments. GhostCheck doesn’t make it for you, and this is the
            only place a decision is recorded.
          </p>
          <label className="hint" htmlFor="review-note">Note (optional)</label>
          <textarea
            id="review-note"
            className="field"
            rows={3}
            maxLength={LIMITS.maxReviewNoteChars}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="For example: voice changes at 0:24; asked for a second call."
          />
          <div className="row review-buttons">
            <button type="button" className="btn" disabled={busy} onClick={() => save("ok")}>{LABELS.ok}</button>
            <button type="button" className="btn concern" disabled={busy} onClick={() => save("concern")}>{LABELS.concern}</button>
            {review && (
              <button type="button" className="btn secondary" disabled={busy} onClick={() => { setEditing(false); setNote(review.note ?? ""); }}>
                Cancel
              </button>
            )}
          </div>
          {error && <p className="error" role="alert">{error}</p>}
        </>
      )}
    </section>
  );
}
