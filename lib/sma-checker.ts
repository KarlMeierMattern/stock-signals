import { eq } from "drizzle-orm";
import { getDb } from "./db";
import { stocks as stocksTable, alerts as alertsTable } from "./db/schema";
import { getStockData, delay } from "./twelve-data";
import { sendSignalEmail } from "./email";

export type CheckResult = {
  symbol: string;
  price: number;
  sma200: number;
  status: "above" | "below";
  alerted: boolean;
  error?: string;
};

export async function checkAllStocks(): Promise<CheckResult[]> {
  const db = getDb();

  const stocks = await db.select().from(stocksTable);
  if (!stocks.length) return [];

  const results: CheckResult[] = [];

  for (let i = 0; i < stocks.length; i++) {
    const stock = stocks[i];

    try {
      const data = await getStockData(stock.symbol);
      const status: "above" | "below" =
        data.price < data.sma200 ? "below" : "above";
      const isBelow = status === "below";

      if (isBelow) {
        const percentBelow = ((data.sma200 - data.price) / data.sma200) * 100;

        await sendSignalEmail({
          symbol: data.symbol,
          name: data.name || stock.symbol,
          price: data.price,
          sma200: data.sma200,
          percentBelow,
        });

        await db.insert(alertsTable).values({
          stockId: stock.id,
          symbol: stock.symbol,
          price: data.price.toString(),
          sma200: data.sma200.toString(),
        });
      }

      await db
        .update(stocksTable)
        .set({ lastSmaStatus: status, name: data.name || stock.name })
        .where(eq(stocksTable.id, stock.id));

      results.push({
        symbol: stock.symbol,
        price: data.price,
        sma200: data.sma200,
        status,
        alerted: isBelow,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      results.push({
        symbol: stock.symbol,
        price: 0,
        sma200: 0,
        status: "above",
        alerted: false,
        error: message,
      });
    }

    // Rate limit: 8 req/min on free tier. We make 2 calls per stock,
    // so wait 16s between stocks to stay safely within limits.
    if (i < stocks.length - 1) {
      await delay(16_000);
    }
  }

  return results;
}
