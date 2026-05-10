import type { VercelRequest, VercelResponse } from "@vercel/node";

export function requireAuth(req: VercelRequest, res: VercelResponse): boolean {
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    res.status(401).json({ error: "Unauthorized" });
    return false;
  }
  return true;
}
