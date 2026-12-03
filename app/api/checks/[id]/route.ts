// GET /api/checks/<id>  the check's current status and progress (the status page polls this)
import { readCheck } from "../../../../lib/check-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const record = readCheck(id);
  if (!record) return Response.json({ error: "Check not found." }, { status: 404 });
  return Response.json(record, { headers: { "Cache-Control": "no-store" } });
}
