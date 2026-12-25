import type { NextApiRequest, NextApiResponse } from "next";
import { createHash } from "crypto";
import { FieldValue } from "firebase-admin/firestore";
import { firestore } from "@/lib/firebase/firebaseAdmin";
import { VISIT_COLLECTION, LOCATION_COLLECTION, parseLocationHeaders, validLocationSlug } from "@/lib/locationAnalytics";

export const config = { api: { bodyParser: { sizeLimit: "1kb" } } };

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).end();
  }
  // Do not record local development or preview deployments.
  if (process.env.VERCEL_ENV !== "production") return res.status(204).end();

  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!host || origin !== `https://${host}` ||
      (req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"] !== "same-origin") ||
      !req.headers["content-type"]?.startsWith("application/json")) {
    return res.status(403).end();
  }
  const slug = req.body?.slug;
  if (!validLocationSlug(slug)) return res.status(400).end();
  if (req.headers["sec-gpc"] === "1" || req.headers.dnt === "1" ||
      /bot|crawler|spider|slurp|preview/i.test(req.headers["user-agent"] || "")) {
    return res.status(204).end();
  }

  try {
    // Only record views for real, published posts, not user-supplied paths.
    const post = await firestore.collection("posts").where("slug", "==", slug).limit(1).get();
    if (post.empty || post.docs[0].data().published === false) return res.status(204).end();
    const { country, region, city, coordinates } = parseLocationHeaders(req.headers);
    const day = new Date().toISOString().slice(0, 10);
    const id = createHash("sha256").update(JSON.stringify([day, slug, country, region, city])).digest("hex");

    // One atomic counter per day, post and location. No visitor identifiers,
    // raw IP, or request headers are persisted.
    const batch = firestore.batch();
    batch.set(firestore.collection(VISIT_COLLECTION).doc(), {
      at: Date.now(), slug, country, region, city,
    });
    batch.set(firestore.collection(LOCATION_COLLECTION).doc(id), {
      day, slug, country, region, city,
      views: FieldValue.increment(1),
      ...(coordinates ? {
        coordinateCount: FieldValue.increment(1),
        latitudeSum: FieldValue.increment(coordinates.latitude),
        longitudeSum: FieldValue.increment(coordinates.longitude),
      } : {}),
    }, { merge: true });
    await batch.commit();
    return res.status(204).end();
  } catch {
    console.error("Could not record geographic post view");
    return res.status(503).end();
  }
}
