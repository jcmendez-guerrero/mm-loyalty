import { timingSafeEqual } from "node:crypto";
import { syncTickets } from "@/lib/siweb";

export const dynamic = "force-dynamic";

// Called on a schedule (Azure Logic App / GitHub Action / cron): POST with "Authorization: Bearer $SYNC_SECRET".
export async function POST(req: Request) {
  const secret = process.env.SYNC_SECRET ?? "";
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (!secret || got.length !== want.length || !timingSafeEqual(got, want)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  return Response.json(await syncTickets());
}
