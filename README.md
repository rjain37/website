rohan jain personal website
## Private post analytics

1. Open the site's project in Vercel, select **Analytics**, and enable Web Analytics.
2. Create a [Vercel access token](https://vercel.com/account/tokens) scoped to the project's owning team. Keep it private.
3. In Vercel's project environment variables, set `VERCEL_ANALYTICS_TOKEN` (the token), `VERCEL_PROJECT_ID` (project ID), and `VERCEL_TEAM_ID` (owning team ID, if applicable). The linked project's project and team IDs are also in the local `.vercel/project.json` as `projectId` and `orgId`. Do not prefix the token with `NEXT_PUBLIC_` or commit it.
4. Redeploy. The admin dashboard's **Views** column will show cumulative recorded production page views per post from the Vercel Web Analytics count API. Missing configuration/API errors display a dash rather than a misleading zero. No analytics counts are added to public pages.

The tracking script collects only individual post page views, not admin or auth page visits. Analytics begins collecting after the enabled deployment; it does not reconstruct prior traffic. The server-side counts are available only to authenticated allowlisted admin users.
