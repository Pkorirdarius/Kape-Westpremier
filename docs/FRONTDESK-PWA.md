# Front desk PWA — hotel ICT guide

This guide covers the staff front desk installable web app, the deployment
settings it needs, and how to troubleshoot the “We could not complete the
request” error. Guest pages keep their existing behaviour.

## 1. Why the deployed front desk failed

The live browser/network tab could not be inspected from the development
environment (the configured domain did not resolve here). The code-level
diagnosis is:

1. `frontend/src/lib/api/client.ts` reads `VITE_API_URL` at **build time** and
   falls back to `/api/v1`. `frontend/vercel.json` rewrites every unknown path
   to `/index.html`. If `VITE_API_URL` was not set when Vercel built the
   frontend, `GET /api/v1/staff/auth/me/` returns **HTTP 200 with HTML**, not
   the JSON user envelope. The old client cast that HTML into a user object,
   which surfaced as a generic error.
2. If `VITE_API_URL` points at the backend but the Vercel origin is missing
   from `CORS_ALLOWED_ORIGINS`, the browser blocks the response before React
   sees it (Network tab: CORS error; no usable status/body).
3. Staff auth uses Django session cookies (`credentials: 'include'`) and CSRF,
   not a bearer token. If the Vercel origin is missing from
   `CSRF_TRUSTED_ORIGINS`, `POST /api/v1/staff/auth/login/` returns **403**
   with `CSRF Failed: Origin checking failed`.
4. Vercel and Render are different sites. With `SameSite=Lax`, Chrome will not
   send the CSRF cookie back on the login POST, and Render logs show
   `Forbidden (CSRF cookie not set.)` even though `/auth/csrf/` returned 200.
   Set both `SESSION_COOKIE_SAMESITE=None` and `CSRF_COOKIE_SAMESITE=None`;
   the backend automatically forces `Secure` for those cookies.
5. A 401/403 from `/staff/auth/me/` means “not signed in” / “no staff role”.
   Production never creates demo users, so a named administrator must create
   the real staff account.

The repository fix rejects non-JSON success responses as `invalid_response`
and shows a configuration notice instead of a generic failure. Login/session
statuses now produce distinct EN/SW messages for “sign in”, “no permission”,
“server unreachable” and “server error”. The configuration notice is limited
to Vercel builds (build flag `VERCEL=1` or a `*.vercel.app` hostname): a
same-origin reverse proxy such as the staging Docker/Nginx stack legitimately
serves `/api/v1`, and local production-preview E2E builds intercept that path
with test fixtures.

## 2. Exact settings ICT must check

Set these before enabling the front desk PWA on a Vercel preview, then again
for production. Replace `<vercel-origin>` with the exact origin shown in the
browser (`https://project.vercel.app`, `https://custom.domain`, etc. — no
trailing slash or path) and `<backend-origin>` with the public HTTPS backend
origin (no `/api/v1` suffix here).

### Vercel frontend build environment

```text
VITE_API_URL=<backend-origin>/api/v1
VITE_HOTEL_NAME=<confirmed hotel name>
VITE_HOTEL_SHORT_NAME=<confirmed short name>
```

`VITE_*` values are embedded at build time. After changing any of them,
redeploy (a cached build will keep the old value). `VITE_API_URL` must be
HTTPS in production; an `http://` backend on an `https://` site is blocked as
mixed content.

`frontend/package.json` pins `engines.node` to `26.x`, and both frontend CI
jobs use Node 26. Keep those declarations: an older Node runtime emits a larger
entry chunk. The total-JavaScript budget is 850 KiB because the combined front
desk PWA and hosted-card checkout build is about 816 KiB on Node 26; older
runners exceed the previous 800 KiB limit.

### Backend environment (Docker/Postgres)

```text
ALLOWED_HOSTS=<backend host>,<custom domain if proxied>
CORS_ALLOWED_ORIGINS=<vercel-origin>
CSRF_TRUSTED_ORIGINS=<vercel-origin>
SESSION_COOKIE_SAMESITE=None
CSRF_COOKIE_SAMESITE=None
SESSION_COOKIE_SECURE=true
CSRF_COOKIE_SECURE=true
SECURE_SSL_REDIRECT=true
```

For rolling Vercel preview URLs, add `CORS_ALLOWED_ORIGIN_REGEXES` with a regex
such as `^https://kalya-hotel-mangement-.*\.vercel\.app$`, and use
`https://*.vercel.app` in `CSRF_TRUSTED_ORIGINS`. Django's CSRF wildcard matches
subdomains; do **not** enable `CORS_ALLOW_ALL_ORIGINS` together with credentials.

`CORS_ALLOW_CREDENTIALS` is already `True` in `backend/config/settings/base.py`.
Do not enable `CORS_ALLOW_ALL_ORIGINS` with credentials. If both a custom domain
and `*.vercel.app` previews need access, list the exact custom origin and add the
preview regex above.

### CSP

The deployed CSP is report-only, so it does not block the API today. It now
also declares `worker-src 'self'` and `manifest-src 'self'`, which are the
directives the installed app needs. When it is converted to enforcing mode,
add the backend origin to `connect-src` (keep `plausible.io`). Do not add
remote font origins; the app uses self-hosted fonts.

### Backend deployment order

```bash
python manage.py migrate
python manage.py seed_hotel
python manage.py setup_schedules
python manage.py createsuperuser   # or create the named front desk account in admin
```

Production refuses demo accounts. Confirm `/api/v1/staff/auth/me/` returns
JSON after signing in, and check container logs for 500s if it does not.

### Browser verification checklist

- Sign in at `/dashboard` (and `/sw/dashboard`). Network tab should show
  `POST /api/v1/staff/auth/login/` → **200** JSON, `GET /api/v1/staff/auth/me/`
  → **200** JSON, and `GET /api/v1/staff/frontdesk/queue/` → **200** JSON.
- No request to `/api/v1/...` should return `text/html`.
- No CORS or CSP errors should appear in the console. If the report-only CSP
  logs a `connect-src` violation for the backend, add the exact origin as
  above before enforcing it.
- Signing out must return **204**, clear the tab badge and clear app caches.

## 3. Install

The worker registers only on `/dashboard` and `/content-review` (including
`/sw/…`) in production HTTPS builds. Guest pages never register it, and the
install controls are not rendered until a staff page is open.

### Desktop (Chrome/Edge)

1. Open the front desk dashboard over HTTPS.
2. Sign in.
3. Choose the floating **Install app** button at the lower right of the signed-in
   staff dashboard, or use the browser menu “Install/Cast, save & share →
   Install page as app”.
4. The app opens in its own window. Pin it to the taskbar/dock if desired.

### Android tablet (Chrome)

1. Open the dashboard URL over HTTPS and sign in.
2. Use the browser menu “Install app” / “Add to Home screen”, or tap the
   floating **Install app** button on the signed-in staff dashboard.
3. Confirm the prompt. Launch “WP Desk” from the home screen.

### iPad / iPhone (Safari)

1. Open the dashboard URL in Safari and sign in.
2. Tap Share → **Add to Home Screen**. The dashboard shows an iOS hint because
   Safari does not fire `beforeinstallprompt`.
3. Launch from the home screen; the top browser bar is hidden in standalone mode.

## 4. Updates and offline behaviour

- The service worker is generated with `generateSW` and `registerType: 'prompt'`
  (no automatic reload). When a new build is detected, a visible **New version
  available — Refresh** prompt appears. Tap it after the desk is idle; the app
  reloads on the new version.
- Only the app shell (JS, CSS, fonts, icons) is precached. **All API, payment
  and callback traffic is NetworkOnly for every HTTP method** and is never
  cached. Guest routes have no navigation fallback; the worker handles only
  `/dashboard` and `/content-review` (and their `/sw/…` forms). No guest, staff,
  booking or payment data is stored by the service worker.
- If the internet is unavailable, staff see an unmissable in-app offline overlay.
  Direct offline navigation falls back to the static EN (`/offline.html`) or SW
  (`/offline-sw.html`) page. Both explain that bookings and payments need a
  connection. Stale booking data is never displayed.
- On landing, staff see large controls for new bookings awaiting confirmation,
  today's arrivals, bank transfers pending and payments needing review. Items
  inside the response target (10 minutes by default) are highlighted.
- The existing new-booking banner is reused. Staff can enable a short local
  chime once with **Enable booking sound**; the pending count also appears in
  the tab title and app badge where the browser supports badging.
- Signing out clears app-created caches and the tab badge. The installed app
  stays installed; the next sign-in fetches fresh data.

## 5. Uninstall

- Desktop: open the app, use the browser “Uninstall app” menu item, or remove
  the app from the OS application list.
- Android: long-press “WP Desk” → App info → Uninstall, or remove from the home
  screen.
- iOS: long-press the home-screen icon → Remove App → Delete App.

Uninstalling does not delete server data. Sign out before handing a device to
another staff member.

## 6. Troubleshooting

| Symptom | Check |
| --- | --- |
| “The front desk app cannot reach the hotel API” | `VITE_API_URL` missing or relative in the Vercel build; redeploy with the HTTPS backend URL. |
| “We could not reach the hotel server” | Backend container down, DNS/TLS problem, or tablet offline. Try the URL in a browser tab. |
| “This account does not have front desk access” | Account role is guest, or production demo users were disabled. Create a real front desk account. |
| `Forbidden (CSRF cookie not set.)` in Render logs | Set `SESSION_COOKIE_SAMESITE=None` and `CSRF_COOKIE_SAMESITE=None` on the backend, then redeploy. |
| `CSRF Failed` in network response | Add the exact Vercel origin to `CSRF_TRUSTED_ORIGINS` and redeploy backend. |
| CORS error in console | Add the exact Vercel origin to `CORS_ALLOWED_ORIGINS` and redeploy backend. |
| HTML shown where JSON was expected | SPA rewrite caught the API path; `VITE_API_URL` is wrong. |
| Install option missing | Use HTTPS, sign in, and check the browser supports installability. Safari uses Share → Add to Home Screen. |
| Update prompt never appears | The worker is fetched from `/sw.js` with `Cache-Control: no-cache`; hard-refresh once, then wait for a new deployment. |

## 7. Rollout

Deploy to staging first. Install the PWA on **one front desk machine for a
full day** and confirm new-booking alerts, refresh prompts, sign-out and both
languages before rolling it out to the rest of the desk. ICT must provide the
Vercel preview URL and the final backend origin for the Lighthouse install
check.
