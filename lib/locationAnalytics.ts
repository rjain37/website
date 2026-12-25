// Shared data shapes and aggregation for the private geographic dashboard.
export const LOCATION_COLLECTION = "postLocationViews";
export const LOCATION_RANGES = ["7", "30", "90", "all"] as const;
export type LocationRange = typeof LOCATION_RANGES[number];

export interface LocationCoordinates {
  latitude: number;
  longitude: number;
}

export interface LocationViewRow {
  country: string;
  region: string;
  city: string;
  views: number;
  latitude: number | null;
  longitude: number | null;
}

export interface LocationResponse {
  locations: LocationViewRow[];
  total: number;
}

export function validLocationSlug(slug: unknown): slug is string {
  return typeof slug === "string" && slug.length > 0 && slug.length <= 200 &&
    !/[\\/\x00-\x1f\x7f]/.test(slug) && slug !== "." && slug !== "..";
}

export function locationStartDay(range: LocationRange, now = new Date()): string | null {
  if (range === "all") return null;
  const date = new Date(now);
  date.setUTCDate(date.getUTCDate() - (Number(range) - 1));
  return date.toISOString().slice(0, 10);
}

type Headers = Record<string, string | string[] | undefined>;
function readHeader(headers: Headers, name: string): string {
  const value = headers[name];
  return typeof value === "string" ? value.trim() : "";
}

export function parseLocationHeaders(headers: Headers) {
  const rawCountry = readHeader(headers, "x-vercel-ip-country").toUpperCase();
  const country = /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : "ZZ";
  const rawRegion = readHeader(headers, "x-vercel-ip-country-region").toUpperCase();
  const region = country !== "ZZ" && /^[A-Z0-9]{1,3}$/.test(rawRegion) ? rawRegion : "";
  let city = "";
  if (country !== "ZZ") {
    try {
      city = decodeURIComponent(readHeader(headers, "x-vercel-ip-city"))
        .normalize("NFC").trim().replace(/\s+/g, " ");
    } catch {
      // Invalid encoding is not a usable location.
    }
    if (city.length > 120 || /[\x00-\x1f\x7f]/.test(city)) city = "";
  }

  const rawLat = readHeader(headers, "x-vercel-ip-latitude");
  const rawLon = readHeader(headers, "x-vercel-ip-longitude");
  const lat = rawLat ? Number(rawLat) : NaN;
  const lon = rawLon ? Number(rawLon) : NaN;
  // Store coarse coordinates, never precise client coordinates or an IP.
  const coordinates = country !== "ZZ" && (region || city) &&
    Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
    ? { latitude: Math.round(lat * 4) / 4, longitude: Math.round(lon * 4) / 4 }
    : null;
  return { country, region, city, coordinates };
}

export interface LocationBucket {
  country: string;
  region: string;
  city: string;
  views: number;
  coordinateCount?: number;
  latitudeSum?: number;
  longitudeSum?: number;
}

export function aggregateLocationBuckets(buckets: LocationBucket[]): LocationResponse {
  const groups = new Map<string, Required<LocationBucket>>();
  let total = 0;
  for (const bucket of buckets) {
    if (!Number.isFinite(bucket.views) || bucket.views <= 0) continue;
    const key = JSON.stringify([bucket.country, bucket.region, bucket.city]);
    const group = groups.get(key) || {
      country: bucket.country, region: bucket.region, city: bucket.city,
      views: 0, coordinateCount: 0, latitudeSum: 0, longitudeSum: 0,
    };
    group.views += bucket.views;
    total += bucket.views;
    if (bucket.coordinateCount && Number.isFinite(bucket.latitudeSum) && Number.isFinite(bucket.longitudeSum)) {
      group.coordinateCount += bucket.coordinateCount;
      group.latitudeSum += bucket.latitudeSum!;
      group.longitudeSum += bucket.longitudeSum!;
    }
    groups.set(key, group);
  }
  return {
    total,
    locations: Array.from(groups.values()).map((group) => ({
      country: group.country,
      region: group.region,
      city: group.city,
      views: group.views,
      latitude: group.coordinateCount ? Math.round(group.latitudeSum / group.coordinateCount * 4) / 4 : null,
      longitude: group.coordinateCount ? Math.round(group.longitudeSum / group.coordinateCount * 4) / 4 : null,
    })).sort((a, b) => b.views - a.views),
  };
}

export const VISIT_COLLECTION = "recentPostVisits";
export const VISIT_RETENTION = 30 * 86400000;
export interface RecentVisit {
  id: string;
  at: number;
  slug: string;
  country: string;
  region: string;
  city: string;
}
