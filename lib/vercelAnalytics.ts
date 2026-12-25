// Server-side only: Vercel's count endpoint returns production totals, not
// the time-limited aggregate report used by the Analytics dashboard.
export async function getPostViewCounts(slugs: string[]) {
  const token = process.env.VERCEL_ANALYTICS_TOKEN;
  const projectId = process.env.VERCEL_PROJECT_ID;
  const teamId = process.env.VERCEL_TEAM_ID;

  if (!token || !projectId) return null;

  const counts: Record<string, number | null> = Object.create(null);
  const distinctSlugs = Array.from(new Set(slugs));
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);

  try {
    // Limit the number of simultaneous requests on the admin dashboard.
    for (let start = 0; start < distinctSlugs.length; start += 8) {
      const batch = distinctSlugs.slice(start, start + 8);
      await Promise.all(batch.map(async (slug) => {
        counts[slug] = null;
        if (controller.signal.aborted) return;

        // The site uses trailingSlash; include both forms for older visits.
        const path = `/posts/${encodeURIComponent(slug)}`.replace(/'/g, "''");
        const query = new URLSearchParams({
          projectId,
          filter: `requestPath eq '${path}/' or requestPath eq '${path}'`,
        });
        if (teamId) query.set("teamId", teamId);

        try {
          const response = await fetch(
            `https://api.vercel.com/v1/query/web-analytics/visits/count?${query}`,
            { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal }
          );
          if (!response.ok) return;

          const result = await response.json();
          const count = result.data?.pageviews;
          if (Number.isSafeInteger(count) && count >= 0) counts[slug] = count;
        } catch {
          // A failed or timed-out query is unknown, never zero.
        }
      }));
    }
  } finally {
    clearTimeout(timeout);
  }

  return counts;
}
