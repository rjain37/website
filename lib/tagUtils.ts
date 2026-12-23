// Tags are matched case-insensitively. When the same tag appears with
// different casing, the most common casing wins (ties: first one seen).

export const tagKey = (tag: string) => tag.trim().toLowerCase();

/** Map of lowercase tag -> canonical casing, from every tag occurrence given. */
export const buildCanonicalTags = (allTags: string[]) => {
  const counts = new Map<string, Map<string, number>>();
  const firstSeen: string[] = [];
  for (const raw of allTags) {
    const tag = raw.trim();
    if (!tag) continue;
    const key = tagKey(tag);
    if (!counts.has(key)) {
      counts.set(key, new Map());
      firstSeen.push(key);
    }
    const variants = counts.get(key)!;
    variants.set(tag, (variants.get(tag) ?? 0) + 1);
  }
  const canonical = new Map<string, string>();
  for (const key of firstSeen) {
    let best = "";
    let bestCount = -1;
    counts.get(key)!.forEach((count, variant) => {
      if (count > bestCount) {
        best = variant;
        bestCount = count;
      }
    });
    canonical.set(key, best);
  }
  return canonical;
};

/** Rewrite tags to their canonical casing and drop case-insensitive duplicates. */
export const canonicalizeTags = (
  tags: string[],
  canonical: Map<string, string>
) => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim();
    if (!tag) continue;
    const key = tagKey(tag);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(canonical.get(key) ?? tag);
  }
  return result;
};
