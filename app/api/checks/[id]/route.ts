// GET /api/checks/<id>  the check's status and progress, plus its results once the analysis is done.
// The status page polls this.
import { readCheck, readResults } from "../../../../lib/check-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const record = readCheck(id);
  if (!record) return Response.json({ error: "Check not found." }, { status: 404 });
  const results = record.status === "done" ? readResults(id) : null;
  return Response.json({ ...record, results }, { headers: { "Cache-Control": "no-store" } });
}
