import Link from "next/link";
import { Ghost } from "./ghost";

export default function Home() {
  return (
    <main>
      <section className="hero">
        <Ghost size={96} className="hero-ghost" />
        <h1>Is the voice in the interview the person who applied?</h1>
        <p className="lede">
          GhostCheck compares a remote interview with a short enrollment clip from the real applicant. It points to
          moments worth a listen: a different voice, a mid-interview swap, or a synthetic voice. A person always decides.
        </p>
        <Link className="btn" href="/check/new">Start a check</Link>
      </section>

      <section className="features">
        <div className="card">
          <h2>Same person</h2>
          <p className="hint">Voiceprints of every 8 seconds, compared with the enrollment. Flags only sustained mismatches and sharp swaps.</p>
        </div>
        <div className="card">
          <h2>Real voice</h2>
          <p className="hint">An open-source anti-spoofing model listens for synthetic or machine-generated speech.</p>
        </div>
        <div className="card">
          <h2>Fair by design</h2>
          <p className="hint">Pauses are skipped, unclear stretches never flag, and every flag lists innocent explanations.</p>
        </div>
      </section>
    </main>
  );
}
