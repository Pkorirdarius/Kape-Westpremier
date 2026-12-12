# Front desk PWA — discovery

Short map of the existing app before PWA work. Paths are relative to the repo root.

## Frontend entry, router and staff layout

- `frontend/src/main.tsx` creates/hydrates the React app inside `BrowserRouter`,
  `QueryProvider`, `I18nProvider` and `ToastProvider`.
- `frontend/src/lib/routes.ts` is the single route manifest. Private routes are
  `/dashboard` and `/content-review`; Kiswahili prepends `/sw`.
- `frontend/src/App.tsx` keeps private staff routes outside the public header
  and footer. `frontend/src/pages/DashboardPage.tsx` owns its own brand header,
  login gate, queue, reports, rooms and activity panels.
- `frontend/src/components/QueryProvider.tsx` and
  `frontend/src/lib/query/queryClient.ts` define React Query defaults. Front
  desk queue polling is 5 seconds in `frontend/src/lib/query/hooks.ts`.

## Auth and API base URL

- Staff auth uses Django session cookies plus CSRF, not bearer tokens:
  `frontend/src/lib/api/client.ts` sends `credentials: 'include'` and
  `X-CSRFToken`; `backend/apps/accounts/views.py` calls Django `login()` and
  `logout()`.
- `API_BASE_URL` comes from `VITE_API_URL` and defaults to `/api/v1`. On Vercel
  that relative path is rewritten to `index.html` by `frontend/vercel.json`,
  so a missing build-time variable produces an HTML 200 where JSON was expected.
- Backend CORS/CSRF come from `CORS_ALLOWED_ORIGINS` and
  `CSRF_TRUSTED_ORIGINS` in `backend/config/settings/base.py`. Both must list
  the exact Vercel origin (`https://<project>.vercel.app` or the custom domain).
- The deployed origin/domain could not be reached from this environment (DNS
  lookup for `westpremierhotel.co.ke` failed), so the live browser network tab
  could not be inspected here. The documented checks in
  `docs/FRONTDESK-PWA.md` give ICT the exact expected status codes and bodies.

## i18n and notification mechanism

- `frontend/src/i18n.ts` holds all EN/SW copy; `frontend/src/i18n-context.tsx`
  exposes `t()` and the active language. The URL prefix is authoritative.
- New-booking alerts already exist in `frontend/src/pages/DashboardPage.tsx`
  via `queue.data.new_booking_count`, a `role="alert"` banner and
  `frontend/src/components/ToastProvider.tsx` for action feedback. The banner
  is reused rather than replacing the notification path.

## Deployment/build

- `frontend/vercel.json` currently sets a report-only CSP and rewrites every
  path to `/index.html`. Static assets in `frontend/public` are served from
  the site root.
- `npm run build` runs TypeScript, Vite, `scripts/prerender.mjs` and a
  performance-budget check. Output is `frontend/dist`; Playwright previews it
  at `http://127.0.0.1:4173`.
- No Vercel preview URL is checked into the repo. ICT must supply the preview
  URL for the Lighthouse/installability smoke test.
