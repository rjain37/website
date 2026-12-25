import type { NextApiRequest, NextApiResponse } from "next";
import { firestore } from "@/lib/firebase/firebaseAdmin";
import { VISIT_COLLECTION, VISIT_RETENTION } from "@/lib/locationAnalytics";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).end();
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).end();

  const expired = firestore.collection(VISIT_COLLECTION).where("at", "<", Date.now() - VISIT_RETENTION);
  for (;;) {
    const page = await expired.limit(400).get();
    if (page.empty) break;
    const batch = firestore.batch();
    page.docs.forEach(doc => batch.delete(doc.ref));
    await batch.commit();
    if (page.size < 400) break;
  }
  return res.status(204).end();
}
