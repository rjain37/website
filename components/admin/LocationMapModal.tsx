import RecentVisits from "./RecentVisits";
import { Dialog, Tab } from "@headlessui/react";
import { useEffect, useMemo, useState } from "react";
import { FiArrowLeft, FiGlobe, FiX } from "react-icons/fi";
import type { LocationResponse, LocationViewRow, LocationRange } from "@/lib/locationAnalytics";

interface Shape { code: string; name: string; path: string }
interface MapData { world: Shape[]; states: Shape[] }
interface Group {
  key: string;
  name: string;
  views: number;
  latitude: number | null;
  longitude: number | null;
}
interface Bounds { x: number; y: number; width: number; height: number }
const WORLD: Bounds = { x: -180, y: -85, width: 360, height: 150 };
const format = (value: number) => value.toLocaleString();
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

function countryName(code: string) {
  return code === "ZZ" ? "Unknown country" : countryNames.of(code) || code;
}
function shapeBounds(shape: Shape | undefined): Bounds | null {
  if (!shape) return null;
  const coords = Array.from(shape.path.matchAll(/(-?[\d.]+),(-?[\d.]+)/g));
  if (!coords.length) return null;
  const xs = coords.map((coord) => Number(coord[1]));
  const ys = coords.map((coord) => Number(coord[2]));
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

function fitBounds(bounds: Bounds, minWidth: number): Bounds {
  const centerX = bounds.x + bounds.width / 2;
  const centerY = bounds.y + bounds.height / 2;
  const width = Math.min(360, Math.max(minWidth, bounds.width * 1.18, bounds.height * 1.18 * 1.65));
  const height = width / 1.65;
  return { x: centerX - width / 2, y: centerY - height / 2, width, height };
}

function mapBounds(country: string | null, region: string | null, groups: Group[], maps: MapData | null): Bounds {
  if (!country) return WORLD;
  // Keep the lower 48 readable, without dropping Alaska or Hawaii if present.
  if (country === "US" && region === null && !groups.some((g) => g.key === "AK" || g.key === "HI")) {
    return { x: -130, y: -53, width: 65, height: 39.4 };
  }
  const shape = country === "US" && region !== null
    ? maps?.states.find((item) => item.code === region)
    : region === null ? maps?.world.find((item) => item.code === country) : undefined;
  const bounds = shapeBounds(shape);
  const points = groups.filter((g) => g.latitude !== null && g.longitude !== null);
  if (bounds && bounds.width < 180) return fitBounds(bounds, region === null ? 12 : 3);
  if (points.length) {
    const xs = points.map((g) => g.longitude!);
    const ys = points.map((g) => -g.latitude!);
    const minX = Math.min(...xs), minY = Math.min(...ys);
    return fitBounds({ x: minX, y: minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY },
      region === null ? 12 : 3);
  }
  return WORLD;
}

function groupRows(rows: LocationViewRow[], country: string | null, region: string | null, maps: MapData | null): Group[] {
  const groups = new Map<string, Group & { coordinateViews: number; latSum: number; lonSum: number }>();
  for (const row of rows) {
    if (country !== null && row.country !== country) continue;
    if (region !== null && row.region !== region) continue;
    const key = country === null ? row.country : region === null ? row.region : row.city;
    const name = country === null ? countryName(key)
      : region === null ? (country === "US" ? maps?.states.find((s) => s.code === key)?.name || key : key)
      : key;
    const group = groups.get(key) || {
      key, name: name || (region === null ? "Unknown region" : "Unknown city"),
      views: 0, latitude: null, longitude: null,
      coordinateViews: 0, latSum: 0, lonSum: 0,
    };
    group.views += row.views;
    if (key && row.latitude !== null && row.longitude !== null) {
      group.coordinateViews += row.views;
      group.latSum += row.latitude * row.views;
      group.lonSum += row.longitude * row.views;
      group.latitude = group.latSum / group.coordinateViews;
      group.longitude = group.lonSum / group.coordinateViews;
    }
    groups.set(key, group);
  }
  return Array.from(groups.values()).sort((a, b) => b.views - a.views || a.name.localeCompare(b.name));
}

function Heatmap({ maps, groups, country, region, onDrill }: {
  maps: MapData | null; groups: Group[]; country: string | null; region: string | null;
  onDrill: (key: string) => void;
}) {
  const bounds = mapBounds(country, region, groups, maps);
  const max = Math.max(1, ...groups.map((g) => g.views));
  const counts = new Map(groups.map((g) => [g.key, g]));
  const stateMode = country === "US" && region === null;
  const canDrill = region === null;
  const choropleth = country === null ? maps?.world : stateMode ? maps?.states : [];
  const shapeCodes = new Set(choropleth?.map((s) => s.code));
  const markers = groups.filter((g) => g.latitude !== null && g.longitude !== null && !shapeCodes.has(g.key));
  const heat = (views: number) => `rgba(124,58,237,${0.21 + Math.sqrt(views / max) * 0.75})`;
  const [hovered, setHovered] = useState<Group | null>(null);
  useEffect(() => setHovered(null), [country, region, groups]);
  const renderShape = (shape: Shape, active: boolean) => {
    const data = active ? counts.get(shape.code) : undefined;
    return (
      <path key={shape.code + shape.name} d={shape.path} fillRule="evenodd"
        className={`${data ? "cursor-pointer" : ""} fill-gray-200 stroke-gray-400 dark:fill-gray-700 dark:stroke-gray-500`}
        style={data ? { fill: heat(data.views) } : undefined}
        strokeWidth={0.55} vectorEffect="non-scaling-stroke"
        onClick={data && canDrill ? () => onDrill(data.key) : undefined}
        onMouseEnter={data ? () => setHovered(data) : undefined}
        onMouseLeave={() => setHovered(null)}>
        <title>{shape.name}{data ? `: ${format(data.views)} views` : ""}</title>
      </path>
    );
  };
  return (
    <div className="relative overflow-hidden rounded-lg border border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-dark-900">
      <svg role="img" aria-label="Geographic map of recorded blog views" viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
        className="block h-auto w-full" style={{ aspectRatio: "1.65" }}>
        {maps?.world.map((shape) => renderShape(shape, country === null))}
        {country === "US" && maps?.states.map((shape) => renderShape(shape, stateMode))}
        {markers.map((group) => {
          const radius = bounds.width * (0.007 + 0.023 * Math.sqrt(group.views / max));
          return (
            <g key={group.key} transform={`translate(${group.longitude}, ${-group.latitude!})`}
              className={canDrill ? "cursor-pointer" : ""}
              onClick={canDrill ? () => onDrill(group.key) : undefined}
              onMouseEnter={() => setHovered(group)} onMouseLeave={() => setHovered(null)}>
              <circle r={radius * 1.7} fill="#8b5cf6" opacity=".17" />
              <circle r={radius} fill="#7c3aed" opacity=".82" stroke="#a78bfa" strokeWidth="1" vectorEffect="non-scaling-stroke" />
              <title>{group.name}: {format(group.views)} views</title>
            </g>
          );
        })}
      </svg>
      {hovered && (
        <div className="pointer-events-none absolute left-3 top-3 rounded-md border border-gray-200 bg-white px-3 py-2 shadow dark:border-gray-700 dark:bg-dark-800">
          <p className="text-sm font-semibold text-gray-900 dark:text-white">{hovered.name}</p>
          <p className="text-xs text-gray-500 dark:text-gray-300">{format(hovered.views)} views</p>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 px-3 py-2 text-xs text-gray-500 dark:border-gray-700 dark:text-gray-400">
        <span className="flex items-center gap-2">
          Fewer <span className="h-2 w-20 rounded-full bg-gradient-to-r from-violet-200 to-violet-700" /> More views
        </span>
        <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer" className="hover:underline">Natural Earth</a>
      </div>
    </div>
  );
}

const selectClass = "w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 dark:border-gray-600 dark:bg-dark-900 dark:text-gray-200";

export default function LocationMapModal({ open, onClose, posts }: {
  open: boolean; onClose: () => void; posts: { slug: string; title: string }[];
}) {
  const [slug, setSlug] = useState("");
  const [range, setRange] = useState<LocationRange>("30");
  const [country, setCountry] = useState<string | null>(null);
  const [region, setRegion] = useState<string | null>(null);
  const [data, setData] = useState<LocationResponse | null>(null);
  const [maps, setMaps] = useState<MapData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mapError, setMapError] = useState("");

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true);
    setData(null);
    setError("");
    const params = new URLSearchParams({ range });
    if (slug) params.set("slug", slug);
    fetch(`/api/admin/post-locations/?${params}`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load views.");
        setData(result);
      })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [open, slug, range]);

  useEffect(() => {
    if (!open || maps) return;
    const controller = new AbortController();
    setMapError("");
    const loadMap = async (url: string) => {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error("Map unavailable");
      return response.json() as Promise<Shape[]>;
    };
    Promise.all([loadMap("/maps/world.json"), loadMap("/maps/us-states.json")])
      .then(([world, states]) => setMaps({ world, states }))
      .catch(() => { if (!controller.signal.aborted) setMapError("Map unavailable. Location counts are still shown below."); });
    return () => controller.abort();
  }, [open, maps]);

  const groups = useMemo(() => groupRows(data?.locations || [], country, region, maps), [data, country, region, maps]);
  const scopedViews = groups.reduce((total, group) => total + group.views, 0);
  const max = Math.max(1, ...groups.map((group) => group.views));
  const levelLabel = country === null ? "Countries" : region === null ? "States / regions" : "Cities";
  const selectedRegion = country === "US"
    ? maps?.states.find((shape) => shape.code === region)?.name || region : region;
  const resetScope = () => { setCountry(null); setRegion(null); };
  const drill = (key: string) => {
    if (country === null && key !== "ZZ") setCountry(key);
    else if (country !== null && region === null) setRegion(key);
  };

  return (
    <Dialog open={open} onClose={onClose} className="relative z-50">
      <div className="fixed inset-0 bg-black/60" aria-hidden="true" />
      <div className="fixed inset-0 overflow-y-auto p-3 sm:p-6">
        <div className="flex min-h-full items-center justify-center">
          <Dialog.Panel className="w-full max-w-5xl rounded-xl bg-white p-4 shadow-2xl dark:bg-dark-800 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Dialog.Title className="flex items-center gap-2 text-xl font-semibold text-gray-900 dark:text-white">
                  <FiGlobe aria-hidden="true" /> Reader locations
                </Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  Approximate locations of blog post views.
                </Dialog.Description>
              </div>
              <button type="button" onClick={onClose} aria-label="Close reader locations"
                className="rounded-md p-2 text-gray-500 hover:bg-gray-100 focus:ring-2 focus:ring-primary-500 dark:hover:bg-dark-700">
                <FiX size={22} />
              </button>
            </div>
            <Tab.Group>
              <Tab.List className="mt-4 flex gap-5 border-b border-gray-200 dark:border-gray-600">
                {["Map", "Recent visits"].map(label => (
                  <Tab key={label} className={({ selected }) =>
                    "border-b-2 py-2 text-sm font-medium " + (selected
                      ? "border-primary-500 text-primary-600 dark:text-primary-400"
                      : "border-transparent text-gray-500 dark:text-gray-300")}>
                    {label}
                  </Tab>
                ))}
              </Tab.List>
              <Tab.Panels>
                <Tab.Panel>
            <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_180px]">
              <label className="text-xs font-medium text-gray-500 dark:text-gray-300">
                Post
                <select value={slug} onChange={(event) => { setSlug(event.target.value); resetScope(); }} className={`mt-1 ${selectClass}`}>
                  <option value="">All posts</option>
                  {posts.map((post) => <option key={post.slug} value={post.slug}>{post.title}</option>)}
                </select>
              </label>
              <label className="text-xs font-medium text-gray-500 dark:text-gray-300">
                Date range (UTC)
                <select value={range} onChange={(event) => { setRange(event.target.value as LocationRange); resetScope(); }} className={`mt-1 ${selectClass}`}>
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="90">Last 90 days</option>
                  <option value="all">All time</option>
                </select>
              </label>
            </div>

            <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-gray-500 dark:text-gray-400">Recorded views{country ? " in this area" : ""}</p>
                <p className="mt-1 text-3xl font-semibold tabular-nums text-gray-900 dark:text-white">
                  {loading || data === null ? "—" : format(scopedViews)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                {country !== null && (
                  <button type="button" onClick={() => region === null ? resetScope() : setRegion(null)}
                    className="inline-flex items-center gap-1 rounded-md border border-gray-200 px-2 py-1 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-dark-700">
                    <FiArrowLeft /> Back
                  </button>
                )}
                <button type="button" onClick={resetScope} className={country ? "text-primary-600 hover:underline dark:text-primary-400" : "font-semibold"}>World</button>
                {country !== null && <><span>/</span><button type="button" onClick={() => setRegion(null)} className="font-medium hover:underline">{countryName(country)}</button></>}
                {region !== null && <><span>/</span><span className="font-medium">{selectedRegion || "Unknown region"}</span></>}
              </div>
            </div>

            {error && <p className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-300" role="alert">{error}</p>}
            {loading && <p className="mt-4 text-sm text-gray-500 dark:text-gray-400" role="status">Loading reader locations…</p>}
            {mapError && <p className="mt-4 text-sm text-gray-500 dark:text-gray-400">{mapError}</p>}
            <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_250px]">
              <Heatmap maps={maps} groups={groups} country={country} region={region} onDrill={drill} />
              <div className="min-w-0">
                <div className="flex items-center justify-between pb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
                  <span>{levelLabel}</span><span>Views</span>
                </div>
                {data && groups.length === 0 && <p className="py-4 text-sm text-gray-500 dark:text-gray-400">No views recorded for this selection yet.</p>}
                <div className="max-h-[360px] divide-y divide-gray-100 overflow-y-auto dark:divide-gray-700">
                  {groups.map((group) => {
                    const clickable = region === null && group.key !== "ZZ";
                    const content = (
                      <div className="w-full">
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="min-w-0 truncate text-gray-700 dark:text-gray-200" title={group.name}>{group.name}{clickable ? " ›" : ""}</span>
                          <span className="font-medium tabular-nums text-gray-900 dark:text-white">{format(group.views)}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 rounded bg-gray-100 dark:bg-dark-700">
                          <div className="h-full rounded bg-violet-500" style={{ width: `${group.views / max * 100}%` }} />
                        </div>
                      </div>
                    );
                    return clickable
                      ? <button type="button" key={group.key} onClick={() => drill(group.key)} className="flex w-full rounded py-2 text-left hover:bg-gray-50 focus:ring-2 focus:ring-primary-500 dark:hover:bg-dark-700">{content}</button>
                      : <div key={group.key} className="py-2">{content}</div>;
                  })}
                </div>
                {groups.length > 0 && region === null && <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">Select a location to drill down.</p>}
              </div>
            </div>
            <p className="mt-4 text-xs leading-relaxed text-gray-500 dark:text-gray-400">
              Location tracking begins with the new deployment, not retroactively. Counts may differ from Vercel Analytics.
              No IP addresses or individual visitor histories are saved. Locations are approximate.
            </p>
                </Tab.Panel>
                <Tab.Panel><RecentVisits posts={posts} countryName={countryName} selectClass={selectClass} /></Tab.Panel>
              </Tab.Panels>
            </Tab.Group>
          </Dialog.Panel>
        </div>
      </div>
    </Dialog>
  );
}
