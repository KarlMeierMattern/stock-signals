import type { VercelRequest, VercelResponse } from "@vercel/node";
import { desc } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { alerts } from "../../lib/db/schema";
import { requireAuth } from "../../lib/auth";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireAuth(req, res)) return;

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const db = getDb();
    const data = await db
      .select()
      .from(alerts)
      .orderBy(desc(alerts.triggeredAt))
      .limit(50);
    return res.status(200).json({ alerts: data });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Internal server error";
    return res.status(500).json({ error: message });
  }
}
