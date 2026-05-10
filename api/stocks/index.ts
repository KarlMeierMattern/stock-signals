import type { VercelRequest, VercelResponse } from "@vercel/node";
import { desc, eq } from "drizzle-orm";
import { getDb } from "../../lib/db";
import { stocks } from "../../lib/db/schema";
import { addStockSchema } from "../../lib/schemas";
import { getQuote } from "../../lib/twelve-data";
import { requireAuth } from "../../lib/auth";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!requireAuth(req, res)) return;

  try {
    if (req.method === "GET") {
      return await listStocks(res);
    }
    if (req.method === "POST") {
      return await addStock(req, res);
    }
    return res.status(405).json({ error: "Method not allowed" });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Internal server error";
    return res.status(500).json({ error: message });
  }
}

async function listStocks(res: VercelResponse) {
  const db = getDb();
  const data = await db.select().from(stocks).orderBy(desc(stocks.createdAt));
  return res.status(200).json({ stocks: data });
}

async function addStock(req: VercelRequest, res: VercelResponse) {
  const parsed = addStockSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  const { symbol } = parsed.data;
  const db = getDb();

  const existing = await db
    .select({ id: stocks.id })
    .from(stocks)
    .where(eq(stocks.symbol, symbol))
    .limit(1);

  if (existing.length) {
    return res
      .status(409)
      .json({ error: `${symbol} is already in your portfolio` });
  }

  let name: string | null = null;
  try {
    const quote = await getQuote(symbol);
    name = quote.name;
  } catch {
    return res
      .status(400)
      .json({ error: `Invalid or unsupported symbol: ${symbol}` });
  }

  const [stock] = await db
    .insert(stocks)
    .values({ symbol, name })
    .returning();

  return res.status(201).json({ stock });
}
