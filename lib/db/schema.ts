import { sql } from "drizzle-orm";
import {
  check,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type { InferSelectModel } from "drizzle-orm";

export const stocks = pgTable(
  "stocks",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    symbol: text("symbol").notNull().unique(),
    name: text("name"),
    lastSmaStatus: text("last_sma_status"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    check(
      "stocks_last_sma_status_check",
      sql`${t.lastSmaStatus} in ('above', 'below')`,
    ),
  ],
);

// numeric columns are returned as strings by drizzle (Postgres numeric is
// arbitrary precision). Cast at the read site if you need a number.
export const alerts = pgTable(
  "alerts",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    stockId: uuid("stock_id")
      .notNull()
      .references(() => stocks.id, { onDelete: "cascade" }),
    symbol: text("symbol").notNull(),
    price: numeric("price").notNull(),
    sma200: numeric("sma_200").notNull(),
    triggeredAt: timestamp("triggered_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("idx_alerts_stock_id").on(t.stockId),
    index("idx_alerts_triggered_at").on(t.triggeredAt.desc()),
  ],
);

export type Stock = InferSelectModel<typeof stocks>;
export type Alert = InferSelectModel<typeof alerts>;
