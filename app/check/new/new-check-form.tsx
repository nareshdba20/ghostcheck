"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { LIMITS } from "../../../config/limits";
import { AudioSlot } from "./audio-slot";

const READING_PROMPT =
  "My name is on my application, and I am glad to be talking with you today. I enjoy solving practical problems, " +
  "and I like working with people who ask good questions. Yesterday I read about how bridges are inspected, and it " +
  "reminded me how much careful, patient work sits behind things we rarely notice.";

export function NewCheckForm() {
  const router = useRouter();
  const [enrollment, setEnrollment] = useState<File | null>(null);
  const [interview, setInterview] = useState<File | null>(null);
  const [label, setLabel] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = consent && enrollment !== null && interview !== null && !busy;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!enrollment || !interview) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set("consent", "yes");
    form.set("label", label);
    form.set("enrollment", enrollment, enrollment.name);
    form.set("interview", interview, interview.name);
    try {
      const res = await fetch("/api/checks", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        setError(data.error ?? "The upload did not work. Please try again.");
        setBusy(false);
        return;
      }
      router.push(`/check/${data.id}`);
    } catch {
      setError("Couldn't reach the server. Please try again.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <section className="card">
        <label className="consent">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            Everyone whose voice is in these recordings has been told they will be analysed for a voice match and for
            synthetic speech, and has agreed. GhostCheck only flags things for a person to review. It never rejects
            anyone.
          </span>
        </label>
      </section>

      <AudioSlot
        title="1. Enrollment clip"
        hint={`The real applicant, recorded at application time. About 20 seconds (${LIMITS.enrollment.minSec} to ${LIMITS.enrollment.maxSec} seconds accepted).`}
        prompt={READING_PROMPT}
        maxSec={LIMITS.enrollment.maxSec}
        canRecord={consent}
        file={enrollment}
        onChange={setEnrollment}
      />

      <AudioSlot
        title="2. Interview recording"
        hint={`The interview audio to check, ideally only the candidate's side (the interviewer's voice can look like a different person). ${LIMITS.interview.minSec} seconds to ${LIMITS.interview.maxSec / 60} minutes. For a quick demo, 30 to 60 seconds is plenty.`}
        maxSec={LIMITS.interview.maxSec}
        canRecord={consent}
        file={interview}
        onChange={setInterview}
      />

      <section className="card">
        <h2>Label (optional)</h2>
        <p className="hint">A name or note to tell this check apart later. Avoid anything sensitive.</p>
        <input
          className="field"
          value={label}
          maxLength={LIMITS.maxLabelChars}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="For example: Backend role, Tuesday"
        />
      </section>

      <button className="btn" type="submit" disabled={!ready}>
        {busy ? "Uploading…" : "Start check"}
      </button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
