import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { getEnv } from "../env";
import * as schema from "./schema";

export function getDb() {
  const { DATABASE_URL } = getEnv();
  return drizzle(neon(DATABASE_URL), { schema });
}
