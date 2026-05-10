import { z } from "zod";

export const addStockSchema = z.object({
  symbol: z
    .string()
    .min(1)
    .max(10)
    .transform((s) => s.toUpperCase().trim()),
});

export const deleteStockSchema = z.object({
  id: z.string().uuid(),
});

export type { Stock, Alert } from "./db/schema";
