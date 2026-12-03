import { notFound } from "next/navigation";
import { readCheck } from "../../../lib/check-store";
import { StatusView } from "./status-view";

export const dynamic = "force-dynamic"; // reads files at request time

export default async function CheckPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const check = readCheck(id);
  if (!check) notFound();
  return <StatusView initial={check} />;
}
