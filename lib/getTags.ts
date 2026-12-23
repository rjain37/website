import { getSortedPostsMeta } from "./getPosts";
import { buildCanonicalTags, canonicalizeTags, tagKey } from "./tagUtils";

// All tag occurrences (one per post per tag), with casing unified so that
// "Thoughts" and "thoughts" count as the same tag.
export const getAllTags = async () => {
  const meta = await getSortedPostsMeta();
  const raw: string[] = [];
  meta.forEach((m) => {
    if (m?.data?.tags) {
      raw.push(...m.data.tags);
    }
  });
  const canonical = buildCanonicalTags(raw);
  return meta.flatMap((m) =>
    m?.data?.tags ? canonicalizeTags(m.data.tags, canonical) : []
  );
};

export const getUniqueTags = async () => {
  const allTags = await getAllTags();
  return Array.from(new Set(allTags));
};

// The display casing for a tag from a URL (any casing), if the tag exists.
export const getCanonicalTag = async (tag: string) => {
  const tags = await getUniqueTags();
  return tags.find((t) => tagKey(t) === tagKey(tag)) ?? tag;
};
