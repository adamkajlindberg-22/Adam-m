import "server-only";
import { fingerprintsOf } from "@ljuset/server";

/** What the app may open of the site's own links. Everything else stays in the browser, the Studio above all. */
const PATHS = ["/bostader/*", "/nyckel/*", "/mitt-rum", "/presentation", "/forsaljning", "/vardeboken", "/fraga", "/konto"];
const said = (body: unknown) => (body ? Response.json(body, { headers: { "Cache-Control": "public, max-age=3600" } }) : new Response(null, { status: 404 }));

/** Tells iPhones that the app belongs to the site. Without a team at Apple there is nothing to tell. */
export function appleLinks() {
  const { APPLE_TEAM_ID, APP_ID } = process.env;
  const app = `${APPLE_TEAM_ID}.${APP_ID}`;
  return said(APPLE_TEAM_ID && APP_ID ? { applinks: { details: [{ appIDs: [app], components: PATHS.flatMap((p) => [{ "/": p }, { "/": `/en${p}` }]) }] }, webcredentials: { apps: [app] } } : undefined);
}
/** And the same for Android, from the fingerprint of the key the app is signed with. */
export function androidLinks() {
  const { APP_ID, ANDROID_FINGERPRINTS } = process.env;
  const sha256_cert_fingerprints = fingerprintsOf(ANDROID_FINGERPRINTS);
  return said(
    APP_ID && sha256_cert_fingerprints.length
      ? [{ relation: ["delegate_permission/common.handle_all_urls", "delegate_permission/common.get_login_creds"], target: { namespace: "android_app", package_name: APP_ID, sha256_cert_fingerprints } }]
      : undefined,
  );
}
