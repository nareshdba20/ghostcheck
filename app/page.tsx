import Link from "next/link";

export default function Home() {
  return (
    <main>
      <h1>GhostCheck</h1>
      <p className="lede">
        Checks whether the voice in an interview matches the applicant, and whether it is a real voice. It reports what
        needs a human look. GhostCheck never rejects anyone by itself.
      </p>
      <Link className="btn" href="/check/new">New check</Link>
    </main>
  );
}
