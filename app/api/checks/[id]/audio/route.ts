// GET /api/checks/<id>/audio   the interview recording (16 kHz mono WAV), so the report can play it
// and jump to flagged moments. Supports Range requests, which browsers use for seeking.
// Access is by the unguessable check id only; there are no accounts in the hackathon build.
import { createReadStream, existsSync, statSync } from "node:fs";
import { Readable } from "node:stream";
import { audioPath, readCheck } from "../../../../../lib/check-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const record = readCheck(id);
  if (!record) return new Response("Not found", { status: 404 });
  const path = audioPath(id, record.interview.file);
  if (!existsSync(path)) return new Response("Not found", { status: 404 });

  const size = statSync(path).size;
  const headers: Record<string, string> = {
    "Content-Type": "audio/wav",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
  };

  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    const body = Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream;
    return new Response(body, {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }

  const body = Readable.toWeb(createReadStream(path)) as ReadableStream;
  return new Response(body, { status: 200, headers: { ...headers, "Content-Length": String(size) } });
}
