// POST /api/checks/<id>/review   JSON { outcome: "ok" | "concern", note?: string }
// Saves the recruiter's own decision about a finished check (requirement 7.4). It can be changed later.
// GhostCheck never sets this itself.
import { LIMITS } from "../../../../../config/limits";
import { readCheck, updateCheck } from "../../../../../lib/check-store";
import type { Review, ReviewOutcome } from "../../../../../lib/check-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OUTCOMES: ReviewOutcome[] = ["ok", "concern"];

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const record = readCheck(id);
  if (!record) return fail(404, "Check not found.");
  if (record.status !== "done" && record.status !== "error") {
    return fail(409, "This check is still being analysed. Review it once the report is ready.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "The review could not be read.");
  }
  const { outcome, note } = (body ?? {}) as { outcome?: unknown; note?: unknown };
  if (typeof outcome !== "string" || !OUTCOMES.includes(outcome as ReviewOutcome)) {
    return fail(400, "Choose \"Reviewed: OK\" or \"Reviewed: concern\".");
  }
  if (note !== undefined && typeof note !== "string") return fail(400, "The note must be text.");
  // eslint-disable-next-line no-control-regex
  const cleanNote = (note ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (cleanNote.length > LIMITS.maxReviewNoteChars) {
    return fail(400, `The note is longer than ${LIMITS.maxReviewNoteChars} characters.`);
  }

  const review: Review = {
    outcome: outcome as ReviewOutcome,
    ...(cleanNote ? { note: cleanNote } : {}),
    reviewedAt: new Date().toISOString(),
  };
  updateCheck(id, { review });
  return Response.json({ review });
}
