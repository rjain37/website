import { NextApiRequest, NextApiResponse } from "next";
import { del } from "@vercel/blob";
import { getServerSession } from "next-auth/next";
import { firestore } from "@/lib/firebase/firebaseAdmin";
import { authOptions } from "../auth/[...nextauth]";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const session = await getServerSession(req, res, authOptions);
  if (!session) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const id = req.query.id as string;
  const ref = firestore.collection("photos").doc(id);
  const doc = await ref.get();
  if (!doc.exists) {
    return res.status(404).json({ error: "Photo not found" });
  }

  try {
    if (req.method === "PATCH") {
      const { takenAt, caption } = req.body ?? {};
      const update: Record<string, unknown> = {};
      if (takenAt !== undefined) {
        const date = new Date(takenAt);
        if (isNaN(date.getTime())) {
          return res.status(400).json({ error: "Invalid date" });
        }
        update.takenAt = date;
      }
      if (typeof caption === "string") update.caption = caption;
      if (Object.keys(update).length === 0) {
        return res.status(400).json({ error: "Nothing to update" });
      }
      await ref.update(update);
      return res.status(200).json({ ok: true });
    }

    if (req.method === "DELETE") {
      const url = doc.data()?.url;
      if (url) await del(url);
      await ref.delete();
      return res.status(200).json({ ok: true });
    }
  } catch (error) {
    console.error("Error updating photo:", error);
    return res.status(500).json({ error: "Request failed" });
  }

  res.setHeader("Allow", ["PATCH", "DELETE"]);
  return res.status(405).json({ error: `Method ${req.method} not allowed` });
}
