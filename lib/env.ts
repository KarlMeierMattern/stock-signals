import { z } from "zod";

const envSchema = z.object({
  TWELVE_DATA_API_KEY: z.string().min(1),
  DATABASE_URL: z.string().url(),
  RESEND_API_KEY: z.string().min(1),
  CRON_SECRET: z.string().min(1),
  ALERT_EMAIL: z.string().email(),
});

export type Env = z.infer<typeof envSchema>;

export function getEnv(): Env {
  return envSchema.parse(process.env);
}
