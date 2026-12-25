import { useEffect, useState } from "react";
import { VISIT_RETENTION, type RecentVisit } from "@/lib/locationAnalytics";

const pageSize = 10;
function elapsed(ms: number) {
  if (ms < 60000) return "Just now";
  if (ms < 3600000) return Math.floor(ms / 60000) + " min ago";
  if (ms < 86400000) return Math.floor(ms / 3600000) + " hr ago";
  const days = Math.floor(ms / 86400000);
  return days === 1 ? "1 day ago" : days + " days ago";
}

export default function RecentVisits({ posts, countryName, selectClass }: {
  posts: { slug: string; title: string }[];
  countryName: (code: string) => string;
  selectClass: string;
}) {
  const [visits, setVisits] = useState<RecentVisit[] | null>(null);
  const [now, setNow] = useState(Date.now);
  const [failed, setFailed] = useState(false);
  const [slug, setSlug] = useState("");
  const [country, setCountry] = useState("");
  const [page, setPage] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let latest = "";
    let pending = false;
    async function refresh() {
      if (document.hidden || pending) return;
      pending = true;
      setNow(Date.now());
      try {
        const response = await fetch("/api/admin/post-locations/?view=recent&latest=" + encodeURIComponent(latest), {
          signal: controller.signal, cache: "no-store",
        });
        if (!response.ok) throw new Error();
        if (response.status !== 204) {
          const rows: RecentVisit[] = await response.json();
          latest = rows[0]?.id || "";
          setVisits(rows);
        }
        setFailed(false);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const rows = (visits || []).filter(v => now - v.at < VISIT_RETENTION);
  const countries = Array.from(new Set(rows.map(v => v.country)));
  if (country && !countries.includes(country)) countries.push(country);
  countries.sort((a, b) => countryName(a).localeCompare(countryName(b)));
  const matches = rows.filter(v => (!slug || v.slug === slug) && (!country || v.country === country));
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const current = Math.min(page, pages - 1);
  const titles = new Map(posts.map(p => [p.slug, p.title]));
  const muted = "text-xs text-gray-500 dark:text-gray-300";
  const button = "rounded border px-3 py-1 disabled:opacity-40 dark:border-gray-600";

  return (
    <div className="mt-5 text-sm text-gray-800 dark:text-gray-100">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={muted}>Post
          <select className={`mt-1 ${selectClass}`} value={slug} onChange={e => { setSlug(e.target.value); setPage(0); }}>
            <option value="">All posts</option>
            {posts.map(p => <option key={p.slug} value={p.slug}>{p.title}</option>)}
          </select>
        </label>
        <label className={muted}>Country
          <select className={`mt-1 ${selectClass}`} value={country} onChange={e => { setCountry(e.target.value); setPage(0); }}>
            <option value="">All countries</option>
            {countries.map(code => <option key={code} value={code}>{countryName(code)}</option>)}
          </select>
        </label>
      </div>
      <p className={`my-4 ${muted}`}>Filters apply to the latest 100 visits in the last 30 days. Refreshes every 15 seconds while visible.</p>
      {failed && <p role="alert">Couldn’t refresh visits. Retrying automatically.</p>}
      {!visits && !failed && <p>Loading visits…</p>}
      {visits && !matches.length && <p>{rows.length ? "No visits match these filters." : "No recent visits yet."}</p>}
      {matches.length > 0 && (
        <table className="w-full table-fixed text-left">
          <thead className={muted}><tr><th className="w-1/4 pb-2">Time</th><th className="pb-2">Article</th><th className="pb-2">Location</th></tr></thead>
          <tbody>
            {matches.slice(current * pageSize, (current + 1) * pageSize).map(v => {
              const date = new Date(v.at);
              return <tr key={v.id} className="border-t border-gray-200 align-top dark:border-gray-700">
                <td className="py-3 pr-2"><time className={muted} dateTime={date.toISOString()} title={date.toLocaleString()}>{elapsed(now - v.at)}</time></td>
                <td className="break-words py-3 pr-3"><a href={`/posts/${encodeURIComponent(v.slug)}/`} target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline dark:text-primary-400">{titles.get(v.slug) || v.slug}</a></td>
                <td className="break-words py-3">{[v.city, v.region, countryName(v.country)].filter(Boolean).join(", ")}</td>
              </tr>;
            })}
          </tbody>
        </table>
      )}
      {pages > 1 && <div className="mt-3 flex items-center justify-between">
        <button className={button} disabled={!current} onClick={() => setPage(current - 1)}>Previous</button>
        <span>{current + 1} / {pages}</span>
        <button className={button} disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>Next</button>
      </div>}
    </div>
  );
}
