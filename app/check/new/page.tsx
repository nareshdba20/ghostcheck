import { NewCheckForm } from "./new-check-form";

export const metadata = { title: "New check · GhostCheck" };

export default function NewCheckPage() {
  return (
    <main>
      <h1>New check</h1>
      <p className="lede">
        Upload or record two audio clips: the enrollment clip of the real applicant, and the interview recording to
        compare it with.
      </p>
      <NewCheckForm />
    </main>
  );
}
