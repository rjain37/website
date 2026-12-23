import { NextApiRequest, NextApiResponse } from "next";
import { randomUUID } from "crypto";
import { put } from "@vercel/blob";
import { getServerSession } from "next-auth/next";
import { firestore } from "@/lib/firebase/firebaseAdmin";
import { authOptions } from "../auth/[...nextauth]";
import { processPhoto } from "@/lib/photoProcessing";

// We read the raw image bytes ourselves (no multipart parser needed).
export const config = { api: { bodyParser: false } };

// Vercel functions reject request bodies over 4.5 MB; the browser shrinks
// photos before sending, so anything bigger than this is refused.
const MAX_UPLOAD_BYTES = 4.4 * 1024 * 1024;

const readBody = async (req: NextApiRequest) => {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_UPLOAD_BYTES) throw new Error("TOO_LARGE");
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === "GET") {
    try {
      const snapshot = await firestore
        .collection("photos")
        .orderBy("takenAt", "desc")
        .get();
      const photos = snapshot.docs.map((doc) => {
        const d = doc.data();
        return {
          id: doc.id,
          url: d.url,
          width: d.width ?? null,
          height: d.height ?? null,
          caption: d.caption || "",
          takenAt: d.takenAt?.toDate?.().toISOString() ?? null,
        };
      });
      return res.status(200).json(photos);
    } catch (error) {
      console.error("Error fetching photos:", error);
      return res.status(500).json({ error: "Failed to fetch photos" });
    }
  }

  if (req.method === "POST") {
    const session = await getServerSession(req, res, authOptions);
    if (!session) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    let body: Buffer;
    try {
      body = await readBody(req);
    } catch (error: any) {
      if (error?.message === "TOO_LARGE") {
        return res.status(413).json({ error: "Photo is too large (max ~4.4 MB after resizing)" });
      }
      return res.status(400).json({ error: "Could not read upload" });
    }
    if (body.length === 0) {
      return res.status(400).json({ error: "Empty upload" });
    }

    // When the photo was taken (sent by the browser, which read the EXIF
    // before stripping it). Falls back to now.
    const takenParam = typeof req.query.takenAt === "string" ? new Date(req.query.takenAt) : null;
    const takenAt = takenParam && !isNaN(takenParam.getTime()) ? takenParam : new Date();

    try {
      // Always re-encode on the server: this strips every piece of metadata,
      // regardless of what the browser sent.
      const processed = await processPhoto(body);

      const pathname = `photos/${randomUUID()}.jpg`;
      const blob = await put(pathname, processed.data, {
        access: "public",
        contentType: "image/jpeg",
        addRandomSuffix: false,
      });

      const photo = {
        url: blob.url,
        pathname: blob.pathname,
        width: processed.width,
        height: processed.height,
        caption: "",
        takenAt,
        createdAt: new Date(),
      };
      const ref = await firestore.collection("photos").add(photo);
      return res.status(201).json({
        id: ref.id,
        ...photo,
        takenAt: takenAt.toISOString(),
        createdAt: undefined,
      });
    } catch (error: any) {
      console.error("Error uploading photo:", error);
      const unsupported = /unsupported image format|Input buffer/i.test(String(error?.message));
      return res.status(unsupported ? 415 : 500).json({
        error: unsupported ? "That file isn't a supported image (try JPEG or PNG)" : "Failed to upload photo",
      });
    }
  }

  res.setHeader("Allow", ["GET", "POST"]);
  return res.status(405).json({ error: `Method ${req.method} not allowed` });
}
