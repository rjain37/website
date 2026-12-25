// Run: node scripts/test-location-analytics.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTs(relative, mocks = {}) {
  const filename = path.resolve(__dirname, "..", relative);
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const mod = { exports: {} };
  new Function("module", "exports", "require", compiled)(mod, mod.exports,
    (name) => Object.prototype.hasOwnProperty.call(mocks, name) ? mocks[name] : require(name));
  return mod.exports;
}

const lib = loadTs("lib/locationAnalytics.ts");
const { parseLocationHeaders, aggregateLocationBuckets, locationStartDay, validLocationSlug } = lib;

function response() {
  return {
    statusCode: 200, headers: {}, body: null,
    setHeader(key, value) { this.headers[key] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; },
    end() { return this; },
  };
}

async function main() {
  const headers = {
    "x-vercel-ip-country": "US", "x-vercel-ip-country-region": "IL",
    "x-vercel-ip-city": "New%20York", "x-vercel-ip-latitude": "41.91",
    "x-vercel-ip-longitude": "-87.63", "x-forwarded-for": "192.0.2.123",
  };
  assert.deepEqual(parseLocationHeaders(headers), {
    country: "US", region: "IL", city: "New York",
    coordinates: { latitude: 42, longitude: -87.75 },
  });
  assert.deepEqual(parseLocationHeaders({ "x-vercel-ip-city": "%bad", "x-vercel-ip-latitude": "0" }), {
    country: "ZZ", region: "", city: "", coordinates: null,
  });
  assert.equal(parseLocationHeaders({ ...headers, "x-vercel-ip-latitude": "99" }).coordinates, null);
  assert.equal(parseLocationHeaders({ ...headers, "x-vercel-ip-longitude": "" }).coordinates, null);
  assert.equal(validLocationSlug("post name"), true);
  assert.equal(validLocationSlug("../secret"), false);
  assert.equal(locationStartDay("7", new Date("2026-12-25T12:00:00Z")), "2026-12-19");
  assert.equal(locationStartDay("all"), null);

  const location = { country: "US", region: "IL", city: "Chicago" };
  const buckets = [
    { ...location, views: 2, coordinateCount: 2, latitudeSum: 84, longitudeSum: -175.5 },
    { ...location, views: 3, coordinateCount: 3, latitudeSum: 126, longitudeSum: -263.25 },
    { country: "US", region: "NY", city: "New York", views: 4 },
    { country: "ZZ", region: "", city: "", views: 1 },
  ];
  const aggregate = aggregateLocationBuckets(buckets);
  assert.equal(aggregate.total, 10);
  assert.deepEqual(aggregate.locations[0], { ...location, views: 5, latitude: 42, longitude: -87.75 });
  assert.equal(aggregate.locations[1].latitude, null);

  let writes = [], published = true, postExists = true, session = null;
  let queryLimit, start;
  const events = [];
  const firestore = {
    batch: () => ({
      set(ref, data, options) {
        if (ref.event) events.unshift({ id: String(events.length), data: () => data, ref });
        else writes.push({ id: ref.id, data, options });
      },
      delete(ref) { events.splice(events.findIndex(e => e.ref === ref), 1); },
      async commit() {},
    }),
    collection(name) {
      if (name === "posts") return {
        where: () => ({ limit: () => ({ get: async () => ({
          empty: !postExists, docs: [{ data: () => ({ published }) }],
        }) }) }),
      };
      if (name === lib.VISIT_COLLECTION) return {
        doc: () => ({ event: true }),
        where(field, op, time) {
          assert.equal(field, "at");
          assert.ok(Math.abs(Date.now() - time - 30 * 86400000) < 1000);
          assert.ok([">=", "<"].includes(op));
          const selected = events.filter(e => op === "<" ? e.data().at < time : e.data().at >= time);
          return {
            orderBy(key, dir) { assert.equal(key, "at"); assert.equal(dir, "desc"); return this; },
            limit(n) { return { get: async () => ({ docs: selected.slice(0,n), size: selected.length, empty: !selected.length }) }; },
          };
        },
      };
      assert.equal(name, lib.LOCATION_COLLECTION);
      const query = {
        where(field, op, value) { assert.equal(field, "day"); assert.equal(op, ">="); start = value; return this; },
        orderBy() { return this; },
        limit(value) { queryLimit = value; return this; },
        get: async () => ({ size: buckets.length, docs: buckets.map((bucket, i) => ({
          data: () => ({ ...bucket, slug: i === 2 ? "other-post" : "my-post" }),
        })) }),
        doc(id) { return { set: async (data, options) => writes.push({ id, data, options }) }; },
      };
      return query;
    },
  };
  const mocks = {
    "@/lib/locationAnalytics": lib,
    "@/lib/firebase/firebaseAdmin": { firestore },
    "firebase-admin/firestore": { FieldValue: { increment: (value) => ({ increment: value }) } },
    "next-auth/next": { getServerSession: async () => session },
    "../auth/[...nextauth]": { authOptions: {} },
  };
  const record = loadTs("pages/api/analytics/location-view.ts", mocks).default;
  const read = loadTs("pages/api/admin/post-locations.ts", mocks).default;
  const req = {
    method: "POST", body: { slug: "my-post" },
    headers: { ...headers, host: "www.rohanja.in", origin: "https://www.rohanja.in", "content-type": "application/json" },
  };

  process.env.VERCEL_ENV = "preview";
  assert.equal((await record(req, response())).statusCode, 204);
  assert.equal(writes.length, 0);
  process.env.VERCEL_ENV = "production";
  assert.equal((await record({ ...req, headers: { ...req.headers, origin: "https://example.com" } }, response())).statusCode, 403);
  assert.equal((await record({ ...req, headers: { ...req.headers, "sec-gpc": "1" } }, response())).statusCode, 204);
  published = false;
  assert.equal((await record(req, response())).statusCode, 204);
  published = true;
  postExists = false;
  assert.equal((await record(req, response())).statusCode, 204);
  assert.equal(writes.length, 0);
  postExists = true;
  assert.equal((await record(req, response())).statusCode, 204);
  assert.equal((await record(req, response())).statusCode, 204);
  assert.equal(writes[0].id, writes[1].id);
  assert.equal(writes[0].data.views.increment, 1);
  assert.equal(writes[0].data.latitudeSum.increment, 42);
  assert.equal(writes[0].options.merge, true);
  assert.deepEqual(Object.keys(writes[0].data).sort(), ["city", "coordinateCount", "country", "day", "latitudeSum", "longitudeSum", "region", "slug", "views"].sort());

  process.env.ALLOWED_EMAIL = "admin@example.com";
  const readReq = { method: "GET", query: { range: "30", slug: "my-post" } };
  assert.equal((await read(readReq, response())).statusCode, 401);
  session = { user: { email: "not-admin@example.com" } };
  assert.equal((await read(readReq, response())).statusCode, 401);
  session = { user: { email: "ADMIN@example.com" } };
  const result = await read(readReq, response());
  assert.equal(result.statusCode, 200);
  assert.equal(result.headers["Cache-Control"], "private, no-store");
  assert.equal(result.body.total, 6);
  assert.equal(queryLimit, 5001);
  assert.match(start, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal((await read({ ...readReq, query: { range: "999" } }, response())).statusCode, 400);

  assert.equal(events.length, 2);
  assert.deepEqual(Object.keys(events[0].data()).sort(), ["at", "city", "country", "region", "slug"]);
  events.push({ id: "old", data: () => ({ at: 1 }), ref: {} });
  const recent = { method: "GET", query: { view: "recent" } };
  const log = await read(recent, response());
  assert.equal(log.body.length, 2);
  assert.equal(log.body[0].city, "New York");
  recent.query.latest = log.body[0].id;
  assert.equal((await read(recent, response())).statusCode, 204);
  session = null;
  assert.equal((await read(recent, response())).statusCode, 401);
  const expire = loadTs("pages/api/analytics/expire-visits.ts", mocks).default;
  process.env.CRON_SECRET = "test";
  const cron = { method: "GET", headers: {} };
  assert.equal((await expire(cron, response())).statusCode, 401);
  cron.headers.authorization = "Bearer test";
  assert.equal((await expire(cron, response())).statusCode, 204);
  assert.equal(events.length, 2);
  assert.ok(events.every(e => e.id !== "old"));
  assert.equal(writes.length, 2);

  for (const filename of ["world", "us-states"]) {
    const shapes = JSON.parse(fs.readFileSync(path.join(__dirname, "../public/maps", filename + ".json"), "utf8"));
    assert.ok(shapes.every((shape) => shape.path.startsWith("M") && shape.path.endsWith("Z")));
    assert.equal(shapes.length, filename === "world" ? 176 : 51);
  }
  console.log("Location analytics tests passed.");
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
