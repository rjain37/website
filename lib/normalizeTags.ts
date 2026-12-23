import { firestore } from "@/lib/firebase/firebaseAdmin";
import { buildCanonicalTags, canonicalizeTags } from "./tagUtils";

// Server-side: rewrite incoming tags to the casing already used by existing
// posts (e.g. typing "thoughts" saves as "Thoughts"), and drop duplicates.
export const normalizeTagsForSave = async (incoming: unknown) => {
  const tags = Array.isArray(incoming)
    ? incoming.filter((t): t is string => typeof t === "string")
    : [];
  const snapshot = await firestore.collection("posts").select("tags").get();
  const existing: string[] = [];
  snapshot.forEach((doc) => existing.push(...((doc.data().tags as string[]) || [])));
  return canonicalizeTags(tags, buildCanonicalTags([...existing, ...tags]));
};
