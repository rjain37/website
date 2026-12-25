import type { NextApiRequest, NextApiResponse } from "next";
import { getServerSession } from "next-auth/next";
import { authOptions } from "../auth/[...nextauth]";
import { firestore } from "@/lib/firebase/firebaseAdmin";
import {
  aggregateLocationBuckets, LOCATION_COLLECTION, LOCATION_RANGES,
  locationStartDay, validLocationSlug,
} from "@/lib/locationAnalytics";
import type { LocationBucket, LocationRange } from "@/lib/locationAnalytics";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const session = await getServerSession(req, res, authOptions);
  const allowedEmails = (process.env.ALLOWED_EMAIL || "").split(",")
    .map((email) => email.trim().toLowerCase()).filter(Boolean);
  if (!session?.user?.email || !allowedEmails.includes(session.user.email.toLowerCase())) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const range = req.query.range || "30";
  const slug = req.query.slug;
  if (!LOCATION_RANGES.includes(range as LocationRange) || (slug !== undefined && !validLocationSlug(slug))) {
    return res.status(400).json({ error: "Invalid location filters" });
  }

  try {
    let query: FirebaseFirestore.Query = firestore.collection(LOCATION_COLLECTION);
    const start = locationStartDay(range as LocationRange);
    if (start) query = query.where("day", ">=", start);
    // Bound read cost. Do not silently display a misleading partial total.
    const snapshot = await query.orderBy("day", "desc").limit(5001).get();
    if (snapshot.size > 5000) {
      return res.status(422).json({ error: "Too many location records for this range. Choose a shorter date range." });
    }
    const buckets = snapshot.docs.map((doc) => doc.data())
      .filter((data) => !slug || data.slug === slug) as LocationBucket[];
    return res.status(200).json(aggregateLocationBuckets(buckets));
  } catch {
    console.error("Could not load geographic post views");
    return res.status(503).json({ error: "Unable to load location data. Please try again." });
  }
}
