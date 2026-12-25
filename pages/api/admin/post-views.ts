import type { NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "../auth/[...nextauth]";
import { getPostViewCounts } from "@/lib/vercelAnalytics";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const session = await getServerSession(req, res, authOptions);
  const allowedEmails = (process.env.ALLOWED_EMAIL || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (!session?.user?.email || !allowedEmails.includes(session.user.email.toLowerCase())) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const slugs = req.body?.slugs;
  if (!Array.isArray(slugs) || slugs.length > 100 || slugs.some((slug) =>
    typeof slug !== "string" || slug.length === 0 || slug.length > 200 || /[\\/\x00-\x1f\x7f]/.test(slug) || slug === "." || slug === ".."
  )) {
    return res.status(400).json({ error: "Invalid post slugs" });
  }

  const counts = await getPostViewCounts(slugs);
  if (counts === null) {
    return res.status(503).json({ error: "Vercel Analytics is not configured yet." });
  }
  if (Object.values(counts).some((count) => count === null)) {
    return res.status(200).json({ counts, warning: "Some view counts are unavailable. Check Vercel Analytics and your access token." });
  }
  return res.status(200).json({ counts });
}
