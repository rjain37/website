rohan jain personal website
## Private post analytics

1. Open the site's project in Vercel, select **Analytics**, and enable Web Analytics.
2. Create a [Vercel access token](https://vercel.com/account/tokens) scoped to the project's owning team. Keep it private.
3. In Vercel's project environment variables, set `VERCEL_ANALYTICS_TOKEN` (the token), `VERCEL_PROJECT_ID` (project ID), and `VERCEL_TEAM_ID` (owning team ID, if applicable). The linked project's project and team IDs are also in the local `.vercel/project.json` as `projectId` and `orgId`. Do not prefix the token with `NEXT_PUBLIC_` or commit it.
4. Redeploy. The admin dashboard's **Views** column will show cumulative recorded production page views per post from the Vercel Web Analytics count API. Missing configuration/API errors display a dash rather than a misleading zero. No analytics counts are added to public pages.

The tracking script collects only individual post page views, not admin or auth page visits. Analytics begins collecting after the enabled deployment; it does not reconstruct prior traffic. The server-side counts are available only to authenticated allowlisted admin users.

### Private geographic view map

The admin dashboard's **View map** button opens a geographic view of post traffic,
filterable by post and date range. The country and US state maps can be clicked
to drill down to state/region and city counts; other regions and cities use
approximate location bubbles where coordinates are available.

The separate geographic counter starts collecting on the production deployment.
It uses Vercel's platform-provided geolocation headers and the existing Firebase
Admin connection, with no new environment variables or analytics vendor. Each
Firestore document aggregates one day (UTC), published post and location. It
stores no raw IP, visitor identifier or individual timestamp; coordinates are
rounded to a quarter degree. The counter respects GPC/DNT and skips known bots
and previews. These are approximate page views, not distinct visitors, and may
differ from Vercel's totals. Missing geolocation appears as unknown.

The private **Recent visits** tab shows the latest 100 events within 30 days.
Each accepted view adds one document in `recentPostVisits` with its timestamp,
post slug, country, region and city. No visitor identifier links events.
The tab filters these records locally and checks for changes every 15 seconds
while visible. The API excludes expired events immediately. A daily Vercel cron
during the 04:00 UTC hour removes them on its next successful run, leaving
daily aggregates intact. Set a random production `CRON_SECRET` before deploying
and monitor cron failures, which can delay physical deletion.

**Verify Firestore security rules before deploying:** both `postLocationViews`
and `recentPostVisits` must deny all reads and writes from client SDKs. The server-side
Firebase Admin SDK bypasses these rules, so it can still collect and serve
authenticated aggregate views. In a locked-down ruleset, an explicit rule is:

```
match /recentPostVisits/{document=**} {
  allow read, write: if false;
}
match /postLocationViews/{document=**} {
  allow read, write: if false;
}
```

Cloud Firestore rules are additive: ensure no broader matching rule grants
client access to this collection. The site's existing Firestore rules are not
managed from this repository.

Test the server-side logic locally with `node scripts/test-location-analytics.cjs`.
For a live test after deployment, visit a published article from a browser
without GPC/DNT, wait a few seconds, then open the admin map with that post
selected. Production-only collection does not run on localhost or Vercel previews.
