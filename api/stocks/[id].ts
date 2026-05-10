import type { VercelRequest, VercelResponse } from "@vercel/node";
import { eq } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { stocks } from "../../lib/db/schema";
import { deleteStockSchema } from "../../lib/schemas";
import { requireAuth } from "../../lib/auth";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireAuth(req, res)) return;

  if (req.method !== "DELETE") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const parsed = deleteStockSchema.safeParse({ id: req.query.id });
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid stock ID" });
    }

    const db = getDb();
    await db.delete(stocks).where(eq(stocks.id, parsed.data.id));

    return res.status(200).json({ deleted: parsed.data.id });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Internal server error";
    return res.status(500).json({ error: message });
  }
}
