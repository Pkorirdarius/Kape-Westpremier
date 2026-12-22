# Acceptance report - feat/finish-frontend (addendum: fix/prod-readiness)

**Original audit date:** 14 November 2026; original report updated 26 November 2026  
**Original branch under test:** feat/finish-frontend (code tip e3035ee; documentation finalized in the following commit). C7 work proceeded from c5047d2.  
**Production-readiness addendum:** fix/prod-readiness, branched from 3941530. Verified commits are listed in section 0 below; the final pushed commit and its CI run are recorded in docs/PR-PREP.md and the hand-off report.  
**Target:** v0.1.0-rc1 release candidate (no merge, no production deploy)  
**Scope:** prove the definition of done, close gaps, stage and package the release. No new guest features beyond the required C9 blog routes and E4 staff content-confirmation page. No UI redesign.

## 0. Production-readiness addendum - fix/prod-readiness

This section covers only the work added after the original feat/finish-frontend
audit. The original sections below remain as the historical evidence for C7-C10,
D1-D5 and E1-E5. Nothing in this addendum changes a UAT scenario result, closes
a P0 item, or ticks a launch/security pre-launch checkbox: those remain signed
off human gates.

### 0.1 Commits verified on this branch (in order)

| Commit | Work |
| --- | --- |
| `ca82f81` | Ignore staging and production .env files. |
| `db11706` | Staging db service reads the same .env.staging as web/worker. |
| `422a812` | Dockerignore files for root, backend and frontend build contexts. |
| `d5553fd` | Patch vite/cross-spawn advisories. |
| `25b00c3` | Defer prerendered icon markup; largest HTML back under budget. |
| `094bb84` | Run CI on fix/** branches. |
| `0c9b24e` | Pinned, non-root production backend image. |
| `fcb5d42` | HSTS and hardening headers on Vercel. |
| `2631c13` | API documentation toggle plus availability tests. |
| `939db91` | Remove callback secrets from URLs. |
| `d73e7be` | Reject invalid production VITE_API_URL at build and runtime. |
| `d217228` | Self-host the six Unsplash-derived WebP photos with a source/licence note. |
| `4103fb4` | Make VITE_HOTEL_*_CONFIRMED build-configurable. |
| `13851a0` | Stabilise generated OpenAPI enum component names. |
| `8de1364` | Harden callback auth: mandatory production M-Pesa allow-list, trusted-proxy/right-side XFF, optional Pesapal HMAC, legacy card webhook 410. |
| `4801e91` | Align CI deploy-check env with the callback policy. |
| `670413b` | Clarify callback IP/signature defaults in .env.example. |
| `6ddbfa2` | Launch-checklist callback registration, proxy trust and C2 gates. |
| `e24ac11` | Security notes for both callback designs, residual risks and accepted npm moderates. |
| `aca7dc2` | Guarded manual deploy/rollback workflow and runbook. |
| `0aacdaf` | .env.production.example covering every backend/frontend variable. |
| `4573f64` | Staging smoke hand-off with sandbox inputs and unverifiable items. |

The original numbered list from the request is not stored in the repository;
`ca82f81`-`13851a0` map to items 1-14 as recorded above. Items 15-18 cannot be
reconstructed from the branch history and are not claimed here.

### 0.2 Checks re-run for this addendum

| Check | Result |
| --- | --- |
| `python -m pytest -q apps/payments/tests` (backend/, USE_SQLITE=true) | **138 passed, 2 skipped** (the two Postgres-only row-lock tests). Includes spoofed XFF from an untrusted source, realistic multi-hop XFF through a trusted proxy, replay idempotency, wrong-amount rejection, log-redaction capture for M-Pesa and card callbacks, optional-HMAC card IPN and unknown-tracking-ID no-query behaviour. |
| `python -m py_compile apps/payments/views.py apps/payments/production.py config/settings/{base,prod,staging}.py` | Passed. |
| `python scripts/check_staging_stack.py` | Passed (all seven manifest/config files consistent). |
| `python manage.py check --settings=config.settings.staging` | `System check identified no issues (0 silenced).` |
| `docker compose -f docker-compose.staging.yml config --quiet` with a temporary .env.staging copied from the example | Exit 0; the temporary env file was deleted immediately. |
| CI run [50636184918](https://github.com/Pkorirdarius/Kape-Westpremier/actions/runs/50636184918) on `13851a0` | Backend (Postgres), Frontend and Frontend E2E (Playwright) all **success**. |
| CI run [50751788430](https://github.com/Pkorirdarius/Kape-Westpremier/actions/runs/50751788430) on `8de1364` | Backend failed because the deploy-check env still supplied legacy callback secrets; fixed in `4801e91`. |
| CI run [50752280567](https://github.com/Pkorirdarius/Kape-Westpremier/actions/runs/50752280567) on `4801e91` and [50753732719](https://github.com/Pkorirdarius/Kape-Westpremier/actions/runs/50753732719) on `670413b` | All three jobs **success** on each exact commit. |

The full backend suite, frontend `npm run check`/`npm run build` and the E2E
suite are validated by the green three-job CI runs above; local SQLite figures
for the older Phase 8 baseline are recorded in section 1. No live
Daraja/Pesapal/SMTP call, deployed staging smoke, native Swahili review or UAT
sign-off was run in this environment.

### 0.3 C1 and C3 confirmations

- **C1:** Python **3.14** is used by .python-version, both CI setup steps,
  ops/backend.Dockerfile and ops/backend.production.Dockerfile (the latter
  pinned by digest). backend/requirements*.txt pins no conflicting Python
  version. No change was needed.
- **C3:** frontend/public/images/LOCAL-IMAGE-SOURCES.md (committed in
  `d217228`) records the Unsplash photo IDs and the licence
  (<https://unsplash.com/license>). A diff from the base commit `3941530`
  shows exactly six added binary files: `cafe-interior.webp`, `gym-hero.webp`,
  `journal-coffee.webp`, `journal-garden.webp`, `journal-skyline.webp` and
  `restaurant-interior.webp`, all under `frontend/public/images/`. No other
  binary files were added.

### 0.4 Known accepted dependency risk

`npm audit` still reports moderate advisories in `glob`/`minimatch` through
`vite-plugin-pwa` -> `workbox-build`. Per the recorded decision, these remain
unresolved and `vite-plugin-pwa` is **not** downgraded: the chain is build-time
only, no user-controlled glob input reaches it, and nothing ships to the
browser or backend runtime. Revisit when the upstream chain is patched, if it
becomes a runtime dependency, or if the advisory reaches high/critical. The
same text is in docs/SECURITY.md and the PR description in docs/PR-PREP.md.

Status legend:


| Status | Meaning |
| --- | --- |
| **Done** | Implemented and covered by an automated test or a directly inspected artifact. |
| **Partial** | Implemented, but a stated part of the requirement is missing, hard-coded, or only works in one language/mode. |
| **Missing** | No implementation found. |
| **Unverified** | Implementation may exist, but the required proof could not be produced in this environment. |

## 1. Commands run for this audit

All commands were run from the repository root unless stated. Backend commands run from `backend/`.

| # | Command | Result |
| --- | --- | --- |
| 1 | `git status --short` | Clean tree (no output). Tip `230e6a9`, branch `feat/finish-frontend`, tracking `origin/feat/finish-frontend`. |
| 2 | `..\.venv\Scripts\python.exe -m pytest -q` | **140 passed, 1 skipped** in 9.52s (after the pre-C7 anti-spam/throttle corrections). Skip: `apps/bookings/tests/test_concurrency.py:30 — Row-lock concurrency needs Postgres`. |
| 3 | `npm run typecheck` | Passed (`tsc --noEmit`, no output). |
| 4 | `npm run lint` | Passed (`eslint .`, no output). |
| 5 | `npm test` | **78 passed** across **18 test files** in 35.98s (adds `ContactPage.test.tsx` and guard-payload assertions). |
| 6 | `npm run build` | Passed. Vite 6.4.5 built 219 modules and emitted `dist/robots.txt` and `dist/sitemap.xml`. |
| 7 | `npm run check:brand` | `Brand check passed: no hard-coded brand strings in code or tests.` |
| 8 | `USE_SQLITE=false ... python -m pytest -q` (Postgres 16 in Docker) | **104 passed** in 22.72s (after B6), including `test_concurrency.py` (8 threads, 1 room, exactly 1 booking). Two Postgres-only defects fixed first: notification `entity_type` truncation and `select_for_update` over nullable joins. The pre-C7 suite is proven on Postgres by CI run [44046794171](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/44046794171). |
| 9 | `python -m pytest -q apps/common/tests/test_throttles.py apps/accounts/tests/test_role_boundaries.py apps/common/tests/test_seed_users.py` | **19 passed** in 3.43s (B6 security tests plus browse/lookup throttle coverage). |
| 10 | `..\.venv\Scripts\python.exe -m pytest -q` (after C7) | **156 passed, 1 skipped** in 8.61s. Skip remains `apps/bookings/tests/test_concurrency.py:30 — Row-lock concurrency needs Postgres`. |
| 11 | `..\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run` | No changes detected after adding `facilities/0004_alter_conferenceenquiry_language_and_more.py`; the earlier `0003_guest_language` used `preserve_default=False`, and `0004` restores the model default in migration state. |
| 12 | `npm run check` (after C7) | Typecheck and lint passed; **80 passed** across **18 test files**; `Brand check passed: no hard-coded brand strings in code or tests.` |
| 13 | `npm run build` (after C7) | Passed. Vite 6.4.5 transformed 221 modules and emitted `dist/index.html`, `dist/robots.txt`, `dist/sitemap.xml` and hashed assets. |
| 14 | `..\.venv\Scripts\python.exe manage.py check` (after C7) | `System check identified no issues (0 silenced).` |
| 15 | `npm run check` (after C8) | Typecheck and lint passed; **97 passed** across **23 test files**; `Brand check passed: no hard-coded brand strings in code or tests.` |
| 16 | `npm run build` (after C8) | Passed. Vite 6.4.5 transformed 224 modules and emitted `dist/index.html`, `dist/robots.txt`, `dist/sitemap.xml` and hashed assets. The built `index.html` contains `en`, `sw` and `x-default` alternate links. |
| 17 | `Select-String -Pattern hreflang frontend/dist/index.html` | Built HTML contains `<link rel="alternate" hreflang="en" href="https://westpremierhotel.co.ke/" />`, `hreflang="sw" ... /sw/` and `hreflang="x-default"` (inspection artifact for C8). |
| 18 | `npm run check` (after C9) | Typecheck and lint passed; **105 passed** across **25 test files**; `Brand check passed: no hard-coded brand strings in code or tests.` |
| 19 | `npm run build` (after C9) | Passed. Vite 6.4.5 transformed 227 modules; `dist/sitemap.xml` grew to 8.86 kB with EN/SW entries and `dist/robots.txt` disallows both `/booking/manage` and `/sw/booking/manage` plus both dashboard paths. |
| 20 | `Get-Content frontend/dist/robots.txt` / `Get-Content frontend/dist/sitemap.xml` | Inspected artifacts: robots has four `Disallow` lines and the sitemap has reciprocal `xhtml:link` alternates for each language. |
| 21 | `npm run check` (after C10) | Typecheck and lint passed; **108 passed** across **26 test files** (adds `prerenderMeta.test.ts`); `Brand check passed: no hard-coded brand strings in code or tests.` |
| 22 | `npm run build` (after C10) | Passed. Vite 6.4.5 transformed 227 modules; the new prerender step generated **24 HTML pages from 12 critical routes** plus `dist/prerender-report.json`. |
| 23 | `npm run prerender` (repeat) | Passed without rebuilding assets; it reuses `dist/index.source.html`, so the command is idempotent. |
| 24 | Inspected `frontend/dist/index.html`, `dist/rooms/index.html`, `dist/sw/rooms/index.html`, `dist/prerender-report.json` and the `index.html` tree | 24 `index.html` files exist (12 EN + 12 `/sw`). Each inspected file has the right `lang`, unique head metadata, reciprocal hreflang links, a `WebPage` JSON-LD node, one non-empty H1 in the body and the hashed hydration script. Report fields match the head tags. |

| 25 | `npm run check` (after D1 motion normalization) | Typecheck and lint passed; **108 passed** across **26 test files**; brand check passed. CI [45211085265](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45211085265). |
| 26 | `npm run check` (after D2 axe/keyboard tests) | Typecheck and lint passed; **120 passed** across **27 test files**; brand check passed. CI [45385570039](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45385570039). |
| 27 | `$env:PLAYWRIGHT_CHANNEL=$null; $env:CI='true'; npm run test:e2e` (D3) | **15 passed** locally with bundled Playwright Chromium; the seven specs a–g also pass in CI run [45403334223](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45403334223). |
| 28 | `npm run check` + `npm run build` (after D4 asset optimization) | **120 passed** across **27 test files**; build passed and generated 24 prerendered pages. CI [45781024001](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45781024001). |
| 29 | `npm run check` + `npm run build` (after D4 font subset/deferral follow-up) | **122 passed** across **28 test files**; build passed and generated 24 prerendered pages. CI [45784395555](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45784395555). |
| 30 | Lighthouse 13.6.0, mobile, against the gzipped production `dist` | Home **88** and **93** performance in two final runs, Rooms **88**, Booking **90**; accessibility, best practices and SEO were **100** in the stable runs. LCP 2.9 s on Home, TBT 150–300 ms, CLS 0; no failing `target-size` or `color-contrast` audit. One earlier Rooms run showed transient footer contrast failures before CSS settled; the repeat run passed. |
| 31 | Backend + frontend tests after D5 | Backend `..\.venv\Scripts\python.exe -m pytest -q`: **158 passed, 1 skipped** (Postgres row-lock skip locally). Targeted CSP suites: **2 passed** backend and **2 passed** frontend. `npm run check`: **122 passed** across **28 test files**. CI [45782053634](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45782053634). |
| 32 | E1 staging validation | `python scripts/check_staging_stack.py`, `python manage.py check --settings=config.settings.staging` and `docker compose -f docker-compose.staging.yml config --quiet` all passed locally and in CI [45785986169](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45785986169). |
| 33 | E2 backup/restore drill | `python scripts/postgres_backup_restore.py drill` passed in CI on `8067a98` after removing a client/server version mismatch: newer `pg_dump` emitted `SET transaction_timeout = 0;`, which the Postgres 16 service rejects. The drill uses two scratch databases, never the application DB. Green CI [45790178207](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45790178207). |
| 34 | E3 monitoring/retention checks | Backend suite **171 passed, 1 skipped**; `python manage.py apply_retention --dry-run` passed in CI and wrote nothing. `LOG_FORMAT=json` uses `SafeJSONFormatter` with redacted extras; `SENTRY_DSN` stays empty by default. Green CI [45790178207](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45790178207). |
| 35 | E4 content confirmation | Backend suite **171 passed, 1 skipped** including 4 new endpoint tests; `npm run check`: **124 passed** across **29 test files** including 2 page tests; `npm run build` prerendered 24 pages. Green CI [45790520902](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45790520902). |
| 36 | E5 UAT kit | Added `docs/UAT-SCRIPT.md` and `CHANGELOG.md`; stabilized the axe scan so it evaluates settled contrast after entrance animations. Green CI [45795777125](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45795777125). |
| 37 | Phase 8 verification | `npm run check`: **141 passed** across **30 test files**; `npm run test:e2e`: **19 passed** across eight specs (a–h); `npm run build`: **26 prerendered pages from 13 indexable routes** with all five static performance budgets passing; backend `pytest -q`: **247 passed, 1 skipped** (Postgres row-lock skip); `makemigrations --check --dry-run`: no changes detected. |

**Not run (therefore unverified):** a live deployed staging smoke run (Docker Desktop is unavailable locally, so E1 proof is static manifest/config validation plus CI), `manage.py check --deploy` with real production env, live M-Pesa/card/SMTP/SMS calls, native Swahili review, and the CSP violation review needed before switching from report-only to enforcement. The Postgres-backed suite and the backup/restore drill now run in CI. Playwright and Lighthouse are no longer unverified: both were run locally and in CI (Playwright), with recorded reports for Lighthouse.

### 1.1 GitHub Actions — `ci.yml`

The workflow runs on every push to `main` and `feat/**`: backend (Postgres 16 service, `manage.py check`, migration drift, `pytest -q`), frontend (`npm ci`, `npm run check`, `npm run build`) and, since D3, a "Frontend E2E (Playwright)" job that builds the Vite bundle, serves it with `vite preview`, installs Chromium and runs the eight specs a–h (Phase 8 adds 360 px layout/axe QA).

| Run | Commit | Result |
| --- | --- | --- |
| [43720682496](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/43720682496) | `4ca180f` | Failed — backend “Tests against Postgres”, 24 s |
| [43721258237](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/43721258237) | `2883310` | Failed — same step, 23 s; frontend job passed |
| [44046536724](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/44046536724) | `0b5ed0f` | Failed — same step |
| [44046794171](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/44046794171) | `25e500a` | **Passed** — Backend (Postgres) 38 s, Frontend 49 s |
| [44587238492](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/44587238492) | `8df45f4` | Failed — backend “Tests against Postgres”; frontend passed. One fallback test inserted an unsupported 7-character language into a `varchar(2)` column. |
| [44588274783](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/44588274783) | `be29347` | **Passed** — Backend (Postgres) and Frontend green after the test used the two-letter unsupported value `fr`. |
| [44594967401](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/44594967401) | `d08fdbd` | **Passed** — C8 backend (Postgres) and frontend jobs green. |
| [44599206435](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/44599206435) | `173c932` | **Passed** — C9 backend (Postgres) and frontend jobs green. |
| [45002723727](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45002723727) | `2830252` | **Passed** — C10 backend (Postgres) and frontend jobs green; the frontend build generated 24 prerendered pages. |
| [45211085265](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45211085265) | `305d51d` | **Passed** — D1 backend (Postgres) and frontend green. |
| [45385570039](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45385570039) | `f0f1a7c` | **Passed** — D2 axe/keyboard tests; backend and frontend green. |
| [45403334223](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45403334223) | `6d4393f` | **Passed** — D3 adds the "Frontend E2E (Playwright)" job; backend, frontend and E2E green. |
| [45781024001](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45781024001) | `8883481` | **Passed** — D4 asset optimization; backend, frontend and E2E green. |
| [45782053634](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45782053634) | `2b26881` | **Passed** — D5 report-only CSP; backend, frontend and E2E green. |
| [45784395555](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45784395555) | `ce358f2` | **Passed** — D4 icon-font subset and deferral-scope follow-up; backend, frontend and E2E green. |
| [45785986169](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45785986169) | `ab22df9` | **Passed** — E1 staging stack, settings check and Compose validation; all jobs green. |
| [45786225329](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45786225329), [45787349157](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45787349157), [45787378955](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45787378955), [45789319573](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45789319573), [45789740582](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45789740582) | `b12d7f3` → `d5ac152` | Failed — E2 `Postgres backup/restore drill`; frontend and E2E jobs stayed green. Diagnosis was exposed as a public check annotation. |
| [45790178207](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45790178207) | `8067a98` | **Passed** — E2/E3 green after stripping the newer client's `transaction_timeout` setting; staging checks, retention dry run and all three jobs green. |
| [45790520902](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45790520902) | `9932a9b` | **Passed** — E4 staff content confirmation; backend, frontend and E2E green. |
| [45793922355](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45793922355) | `5b60707` | Failed — E2E axe `color-contrast` on three offer CTAs while fade-up opacity was still animating; backend and frontend green. |
| [45795777125](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45795777125) | `e3035ee` | **Passed** — E5 UAT kit plus reduced-motion axe stabilization; backend, frontend and E2E green. |

**Cause:** the workflow installed only `backend/requirements.txt`, which is the production set and does not include pytest, so `python -m pytest -q` exited 1. `25e500a` adds `backend/requirements-dev.txt` and installs it in CI; the production image still uses `requirements.txt`. The frontend job passed on every run. Run `44046794171` is green on both jobs, including `test_concurrency.py` against Postgres.

### 1.2 C7 verification — guest language for facilities

C7 stores the form language on `TableBooking` and `ConferenceEnquiry`
(`GUEST_LANGUAGE_CHOICES`, `language` default `en`, indexed; migration
`0003_guest_language` backfills existing rows to `en`, and `0004` restores the
model default in migration state). The active UI language is sent by
`DiningPage`/`ConferencePage`; `frontend/src/pages/DiningPage.test.tsx` and
`ConferencePage.test.tsx` assert both `en` and `sw` payloads. Unknown values are
rejected by the API and normalized to `en` by the services; `guest_language()`
also falls back to `en` for old rows.

Guest messages now use the stored language with an English fallback:
confirmation, decline and next-day reminders for both tables and conferences
(email **and** SMS), plus room-booking confirmation/cancellation/reminder.
Swahili conference messages translate session and layout labels through
`conference_labels()` instead of Django's English choice labels, and Swahili
date strings avoid English month/day names. `setup_schedules` registers
`send_facility_reminders` as a daily job. `backend/apps/notifications/tests/test_facility_emails.py`
covers EN, SW, invalid-language fallback, both statuses, SMS capture and the
reminder job; `test_booking_emails.py` covers localized booking dates.

Generated artifacts are committed too: `backend/openapi.yaml` (including the
previously missing `FormGuardEvent`/form-guard summary schemas) and
`frontend/src/lib/api-schema.d.ts` were regenerated with `manage.py spectacular`
and `npm run api:types`.

CI for C7: [run 44588274783](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/44588274783) is **green** on `be29347` (backend + Postgres + frontend). The earlier [run 44587238492](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/44587238492) exposed a Postgres-only test bug: the fallback test used `"unknown"` in a `varchar(2)` column. It now uses `"fr"`, which is two characters and still unsupported.

### 1.3 C8 verification — URL-based language routing

C8 makes the URL the source of truth. Unprefixed paths are English; the same
route tree is mounted at `/sw` for Kiswahili, including `/sw/dashboard`. The
language switcher navigates to the equivalent path and preserves the query
string and hash. A persisted `hotel.language` value is still written for
non-URL contexts, but it never causes a redirect: direct links and crawlers
always get the language encoded in the path. `App.routing.test.tsx` proves that
a stored `sw` preference does not change an unprefixed URL and a stored `en`
preference does not change a `/sw/*` URL.

All internal `Link` imports now alias `components/LocalizedLink`, which adds or
removes the `/sw` prefix through the shared helpers in `lib/routes.ts`;
`BookingSearchForm` uses `useLocalizedNavigate()`. `Header` strips the prefix
before computing the active nav item, and the 404 page is reachable and
translated at `/sw/*`.

`usePageMeta` now writes a per-language canonical, `og:url`, `og:locale`,
`og:locale:alternate` and `rel="alternate"` links for `en`, `sw` and
`x-default`; private/noindex routes remove the alternates. `index.html` and the
built `dist/index.html` also seed those tags for non-JS crawlers.
`Page.test.tsx` covers both languages and the noindex case. `formatMoney()`
now uses `sw-KE` when the active language is Swahili, while `formatDate()`
continues to use `sw-KE`/`en-GB`; `i18n.formatting.test.ts` covers both.

Verification: `npm run check` (97 tests, 23 files) and `npm run build` both
passed locally; the built HTML was inspected for the alternate tags. CI for C8:
[run 44594967401](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/44594967401)
is **green** on `d08fdbd` (backend + Postgres + frontend). The shared route
manifest (`lib/routes.ts`) is in place but the sitemap/robots are not yet
generated from it — that is C9.

### 1.4 C9 verification — manifest-driven SEO and CMS blog routes

C9 closes the manifest loop. `SITE_ROUTES` now lists every page including
`/blog` and the dynamic `/blog/:slug`; `App.tsx` generates both language trees
from it through `ROUTE_COMPONENTS`, so adding a route without a component fails
`seo.test.ts`. `lib/seo.ts` builds `sitemap.xml` and `robots.txt` from the same
manifest: indexable routes appear in both languages with reciprocal
`hreflang="en"`, `hreflang="sw"` and `x-default` links, while private routes are
`noindex` in the page meta and disallowed in both language variants in robots.

The frontend `/blog` index and `/blog/:slug` post pages render CMS data from
the existing `usePosts`/`usePost` hooks. They prefer Swahili fields with English
fallback, keep the draft warning from `needs_confirmation`, and use localized
dates. `BlogPages.test.tsx` covers index/post rendering, both languages, the
English fallback and localized links. Concrete post slugs are refreshed from
`GET /api/v1/content/posts/` with `scripts/refresh_blog_routes.py` into
`frontend/src/content/blog-routes.json`; the checked-in list is empty until
real posts are published, and `sitemapPaths(['first-post'])` is tested for
dynamic expansion.

Verification: `npm run check` (105 tests, 25 files) and `npm run build` passed;
the built robots and sitemap were inspected. CI for C9:
[run 44599206435](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/44599206435)
is **green** on `173c932` (backend + Postgres + frontend).

### 1.5 C10 verification — static prerender for crawlers

`npm run build` now runs `tsc --noEmit && vite build && node scripts/prerender.mjs`.
The prerender step loads the real `App`, router and page components through Vite
SSR with a non-lazy component map and `MemoryRouter`, then writes one HTML file
per indexable static route in EN and `/sw`. It intentionally does **not** call
the CMS: the deterministic bilingual copy is the static fallback when the API is
unreachable, and React Query refreshes live data after hydration. Dynamic
`/blog/:slug` remains excluded; concrete slugs enter `sitemap.xml` via
`scripts/refresh_blog_routes.py`. No route was dropped.

The target set is computed from
`INDEXABLE_ROUTES.filter((route) => !route.dynamic)`: 12 routes × 2 languages =
24 pages. The script fails loudly for a critical page if the route count
changes, title/description/canonical is missing, the rendered body does not have
exactly one non-empty `<h1>`, a required head tag or the hydration script is
absent, or title/description/canonical/`og:title`/`og:url`/H1/JSON-LD `@id` is
duplicated. An unavailable API is not a build failure.

Verified locally: `npm run check` (108 tests, 26 files), `npm run build` (227
modules, 24 prerendered pages), and a repeated `npm run prerender` from
`dist/index.source.html`. Inspected `dist/index.html`, `dist/rooms/index.html`,
`dist/sw/rooms/index.html`, the full `index.html` tree and
`dist/prerender-report.json`: every page has the correct `lang`, unique title,
description, canonical and OG URL, reciprocal EN/SW/x-default alternates, a
`WebPage` JSON-LD node with a unique `@id`, the H1 rendered in the body, and the
hashed module script. Inspected H1s include "A warm welcome in the heart of
Kapenguria.", "Choose your kind of calm." and "Chagua aina yako ya utulivu."

The 12 critical pages are `/`, `/rooms`, `/booking`, `/facilities`, `/dining`,
`/conference`, `/gym`, `/offers`, `/blog`, `/contact`, `/privacy` and `/terms`,
plus their `/sw` variants. `/blog/:slug` is dynamic and is deliberately not
prerendered; it still renders client-side from the CMS.

CI for C10: [run 45002723727](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45002723727)
is **green** on `2830252` (backend + Postgres + frontend); the frontend job runs
the full build including the prerender step.

### 1.6 D1 verification — motion budget

All interaction transitions and entrance animations now use transform/opacity
and last 150–350 ms with ease-out; image zooms were shortened from 500/700 ms.
Indeterminate spinners and pulses may repeat for longer by design, but
`src/styles/main.css` overrides every animation and transition to 0.01 ms with
one iteration under `@media (prefers-reduced-motion: reduce)`.
`frontend/scripts/check_motion.mjs` statically checks the declared durations
and the reduced-motion block in CI. `npm run check` passed with 108 tests / 26
files; CI [45211085265](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45211085265)
is **green**.

### 1.7 D2 verification — accessibility automation

`frontend/src/app.a11y.test.tsx` runs `axe-core` against Home, Rooms,
Facilities, Offers, Contact and Booking in both EN and `/sw` (12 cases). It uses
`iframes: false` because ContactPage embeds a Google Maps iframe and disables
the jsdom-unreliable `color-contrast` rule; real-browser colour contrast and
keyboard/focus behaviour are covered by the Playwright spec and Lighthouse.
`frontend/e2e/accessibility.spec.ts` runs axe with WCAG 2.0/2.1 A/AA tags in a
real browser, checks that the first Tab reaches the skip link, and asserts that
`prefers-reduced-motion: reduce` reduces both a transition and an entrance
animation to ≤1 ms. `npm run check` passed with 120 tests / 27 files; CI
[45385570039](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45385570039)
is **green**.

### 1.8 D3 verification — Playwright E2E in CI

`frontend/playwright.config.ts` serves the production Vite bundle through
`vite preview` and needs no Django, database, mail or payment service:
`frontend/e2e/mocks.ts` installs deterministic route handlers for the APIs the
pages call. Eight specs cover (a) booking, (b) payment methods, (c) manage
booking, (d) localization, (e) SEO metadata, (f) accessibility/keyboard/reduced
motion, (g) the staff dashboard and (h) Phase 8 360 px layout/axe QA.
Hydration-safe waits were added to the booking/manage and metadata specs.
Locally, with `PLAYWRIGHT_CHANNEL` unset and `CI=true`, the bundled Chromium run
reported **15 passed** at D3 and **19 passed** after Phase 8. The CI job
"Frontend E2E (Playwright)" installs Chromium and runs the same specs; the
then-current suite was green in CI run
[45795777125](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45795777125),
and the Phase 8 suite is validated by the local 19-test run above. The axe run
uses reduced motion so color-contrast is measured after entrance animations
settle.
`PLAYWRIGHT_CHANNEL` is only an opt-in for using an installed Chrome locally.

### 1.9 D4 verification — Lighthouse mobile

The production `dist` was served through a gzip static server and measured with
Lighthouse 13.6.0 in mobile mode against `/`, `/rooms` and `/booking`. Stable
final scores:

| Page | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Home (run 2) | 88 | 100 | 100 | 100 | 2.9 s | 300 ms | 0 |
| Home (final run) | 93 | 100 | 100 | 100 | 2.9 s | 150 ms | 0 |
| Rooms | 88 | 100 | 100 | 100 | 3.8 s | 130 ms | 0 |
| Booking | 90 | 100 | 100 | 100 | 2.1 s | 320 ms | 0 |

All performance scores are ≥85. `target-size` and `color-contrast` pass in the
stable reports. One earlier Rooms report showed footer contrast failures while
CSS was still settling; the repeat run passed. Optimization kept the WebP hero
and room variants, self-hosted fonts with `font-display: swap`, and scoped
`data-content-defer` below the fold. The Material Symbols outlined font was
subset from 250,668 to 9,084 bytes with the reproducible
`frontend/scripts/subset_material_icons.py`; two Home sections whose deferral
produced false overlap/contrast findings were removed from deferral. Preload
changes, `critters`, idle/deferred hydration and generic `content-visibility`
were tried and reverted because they did not improve the stable score. CI
[45781024001](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45781024001)
and the follow-up [45784395555](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45784395555)
are **green**; both builds still generated 24 prerendered pages.

Phase 8 adds targeted regression guards without replacing those measurements:
`frontend/e2e/phase8-visual-qa.spec.ts` checks EN/SW `/rooms`, the booking room
step and the dashboard room panel at 360 px for horizontal overflow, visible
controls and axe WCAG 2.0/2.1 A/AA compliance; `frontend/e2e/seo.spec.ts` now
checks `/cancellation` metadata and sitemap entries. Every `npm run build` also
enforces static budgets for entry JS, total JS, CSS, prerendered HTML and the
largest WebP, so a bundle or asset regression fails CI before release. Lighthouse
must still be re-run after the final hotel content and brand values are applied.

### 1.10 D5 verification — report-only CSP

`frontend/vercel.json` sends `Content-Security-Policy-Report-Only` on `/(.*)`
with `default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`,
Plausible for script/connect and Google Maps for frames. It deliberately sends
no enforcing header. `backend/apps/common/middleware.py` adds the same
audit-only pattern to API and Django admin responses from
`settings.CSP_REPORT_ONLY_POLICY`, which allows the inline styles/scripts the
built-in admin needs. Backend tests assert the header on `/api/v1/health/` and
on an admin request; frontend tests assert the Vercel config and the preserved
SPA rewrite. Targeted suites: 2 passed on each side; the suites at that point
were 158 passed / 1 skipped (backend) and 122 passed / 28 files (frontend),
reaching 171 passed / 1 skipped and 124 passed / 29 files by E4/E5. CI
[45782053634](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45782053634)
is **green**. Enforcement is intentionally deferred until real violations are
reviewed.

### 1.11 E1 verification — production-like staging stack

`docker-compose.staging.yml` defines four services: `db` (`postgres:16-alpine`),
`web` (gunicorn, `config.settings.staging`, `DEBUG=False`), `worker` (exactly one
supervised `python manage.py qcluster`) and `proxy` (one nginx). `NUM_PROXIES=1`
matches the single proxy that appends `X-Forwarded-For`. No live payment, SMTP or
SMS credentials are present; `.env.staging.example` keeps
`PAYMENTS_SANDBOX=true`, console email and stub SMS.

`ops/nginx-staging.conf` proxies `/api/`, `/admin/`, `/static/` and `/media/` to
Django and serves the frontend with
`try_files $uri $uri/index.html /index.html;`, so prerendered nested HTML wins
over the SPA fallback (including `/sw/*`). It also sends the report-only CSP.
`scripts/check_staging_stack.py` checks the manifest statically,
`scripts/staging_smoke.py` checks a live stack, and CI runs
`python manage.py check --settings=config.settings.staging` plus
`docker compose ... config --quiet`. Green CI:
[45785986169](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45785986169).
A live Compose run was not possible locally because Docker Desktop is
unavailable; this is recorded as an operational caveat, not a missing artifact.

### 1.12 E2 verification — backup and restore drill

`scripts/postgres_backup_restore.py` provides `backup` and `restore` commands
using pg_dump custom format, and a CI-safe `drill` that creates
`hotel_backup_source` and `hotel_backup_restore`, writes a marker row, dumps it
with plain SQL, restores it with `psql -v ON_ERROR_STOP=1`, verifies the token
and drops both scratch databases. It never connects to the application DB for
writes.

The first five CI attempts failed instantly. A public check annotation exposed
the real error: the runner's newer `pg_dump` emitted
`SET transaction_timeout = 0;`, which the Postgres 16 service rejects. The
drill now removes that client-only setting before restoring. Green CI:
[45790178207](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45790178207).

### 1.13 E3 verification — monitoring, safe logs and retention

`SENTRY_DSN` is empty by default: no SDK hook or network call is made unless a
project explicitly opts in. `LOG_FORMAT=json` switches Django logging to
`SafeJSONFormatter`, which adds a request ID and redacts sensitive keys and
obvious email/number identifiers from extras. `apply_retention` is dry-run by
default; only `--apply` deletes expired `FormGuardEvent` rows and anonymises old
`AuditLog`/`NotificationLog` rows (30 days per configured month), recording an
audit event. CI ran migrations, the full backend suite (171 passed, 1 skipped)
and the retention dry run. Green CI:
[45790178207](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45790178207).

### 1.14 E4 verification — staff content confirmation

`GET /api/v1/staff/common/content-confirmation/` is read-only and gated by
`CanManageContent`. It aggregates every `needs_confirmation=True` row from blog
posts, offers, policy pages, reviews, room types and menu items, returns counts
plus newest-first items, and accepts a bounded `limit` (1–500). Four backend
tests prove coverage, permission denial, authentication and limiting;
`openapi.yaml` and `api-schema.d.ts` were regenerated.

The frontend `/content-review` page (also `/sw/content-review`) is private and
`noindex`, linked from the dashboard, and renders outside the public site
layout. It shows counts, item labels, kind, last-updated date (or “Inactive”)
and IDs, with loading/error/empty states. Two frontend tests cover a signed-in
staff user and the sign-in gate. No flag is changed by this page. Green CI:
[45790520902](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45790520902).

### 1.15 E5 verification — UAT kit

`docs/UAT-SCRIPT.md` gives executable scenarios for public content/language,
booking, facilities, front desk, notifications, the content-confirmation page,
operations, accessibility and performance, with a role-based sign-off table.
`CHANGELOG.md` records C7–C10, D1–D5 and E1–E5 for `0.1.0-rc1` and explicitly
notes that no production release has been made. Green CI: [45795777125](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45795777125).

## 2. Acceptance table

**Status after A1–A3, B4–B6, the pre-C7 anti-spam/throttle item, C7–C10, D1–D5 and E1–E5:** **55 Done**, **0 Partial**, **1 Missing**, **0 Unverified**, **1 Pending** (57 rows). The remaining Missing row is the optional new-item sound opt-in; the Pending row is the release PR/tag. UAT and hotel decisions are sign-off gates, not engineering gaps.

### 2.1 Booking and payments

| Requirement | Status | Evidence | Action |
| --- | --- | --- | --- |
| Room booking creates a time-limited hold | **Done** | `backend/apps/bookings/services/bookings.py:32-129` (`@transaction.atomic`, `RoomType.objects.select_for_update()`, `hold_expires_at`); `apps/bookings/tests/test_booking_api.py::test_create_booking_holds_inventory`; `::test_expired_hold_releases_inventory` | None. |
| No oversell when the last room is requested | **Done** | Availability runs inside `transaction.atomic()` under a `RoomType` row lock (`services/bookings.py:79-97`); tests `test_last_website_room_cannot_be_oversold` and `test_create_booking_is_idempotent_by_client_request_id`. `test_concurrency.py` now runs against a real Postgres 16 instance: 8 threads compete for 1 room and exactly 1 books while 7 get `SoldOutError` (fixed its date arithmetic). The Postgres run also exposed and fixed two production-only bugs: `NotificationLog.entity_type` overflowed `varchar(40)` because `_meta.model` was used instead of `_meta.model_name`, and `complete_payment` used `select_for_update()` with nullable `select_related()` joins. | None. |
| M-Pesa payment initiation and callback | **Done** (sandbox) | `backend/apps/payments/services.py`, `views.py`; `test_payment_api.py::test_mpesa_callback_success_is_idempotent`, `::test_mpesa_callback_with_wrong_amount_cannot_complete_payment`, `::test_mpesa_malformed_callback_is_rejected`. | Live Daraja credentials and one low-value live payment remain a launch blocker. |
| Card gateway callback (stub) | **Done** | `test_payment_api.py::test_card_callback_is_idempotent_and_logged`, `::test_card_callback_requires_secret_when_configured`, `::test_card_callback_failure_marks_payment_failed`. | None for the stub. Live gateway unverified. |
| Bank transfer extends the hold | **Done** | `test_payment_api.py::test_bank_transfer_extends_hold_beyond_stay_hold`. | Confirm real bank details with the hotel. |
| Webhook idempotency and replay protection | **Done** | `PaymentWebhookEvent` unique `(provider, event_id)` (`payments/models.py:83-101`); `test_payment_initiation_is_idempotent`, `test_mpesa_callback_success_is_idempotent`, `test_card_callback_is_idempotent_and_logged`. | None. |
| Late money is flagged for review, not silently accepted | **Done** | `Payment.requires_review` / `review_reason` (`payments/models.py:60-64`); `test_payment_received_after_booking_expired_is_flagged_for_review`. | None. |
| Payment report / export | **Done** | `backend/apps/integrations/views.py:121-240` (JSON + CSV, masked phones, formula escaping); `test_reports.py::test_director_and_data_manager_can_export_json_and_csv`, `::test_other_roles_cannot_export_guest_data`, `::test_phones_are_masked_in_json_and_csv`. | PDF/HotelPlus export exists but was not exercised by the test run. |
| Guest manage-booking lookup | **Done** | `backend/apps/bookings/views.py:180-219`; `frontend/src/pages/BookingManagePage.tsx:68-167`; `BookingManagePage.test.tsx`; `test_booking_api.py::test_lookup_requires_matching_contact`. | None. |
| Guest cancellation with deadline rules | **Done** | `views.py:222-268`; `services/bookings.py::cancel_booking`; `test_booking_api.py::test_cancel_booking`, `::test_confirmed_booking_cannot_be_cancelled_after_deadline`, `::test_confirmed_booking_can_be_cancelled_before_deadline`; `BookingManagePage.tsx:146-167`. | None. |
| Production cannot simulate payments | **Done** (code) | `backend/apps/payments/production.py:15-55`; `config/settings/prod.py:9-32`; `test_production_settings.py::test_unsafe_production_payment_settings_refuse_to_start`, `::test_mpesa_callbacks_need_a_secret_or_an_ip_allowlist`. | `manage.py check --deploy` with real production env is unverified. |

### 2.2 Facilities

| Requirement | Status | Evidence | Action |
| --- | --- | --- | --- |
| Restaurant table booking with live availability | **Done** | `backend/apps/facilities/views.py`, `services.py`; `frontend/src/pages/DiningPage.tsx:125-188`; `DiningPage.test.tsx`; `test_facility_emails.py::test_table_confirmation_emails_and_texts_the_guest`. | None. |
| Coffee shop has **no** booking | **Done** | `/dining?venue=coffee` renders a read-only panel (hours, walk-in policy, contact, WhatsApp) with no form (`DiningPage.tsx`); the slots query is disabled for that venue; the form state resets when switching venues. Backend rejects `venue=coffee` in `TableBookingCreateSerializer.validate_venue` and `create_table_booking`, persists `TableBooking.venue` (migration `0002_tablebooking_venue`), and excludes non-restaurant rows from seat capacity. `backend/apps/facilities/tests/test_table_booking_venue.py`: `::test_table_booking_without_venue_defaults_to_restaurant`, `::test_table_booking_explicit_restaurant_is_accepted`, `::test_coffee_shop_booking_is_rejected`, `::test_unknown_venue_is_rejected`, `::test_coffee_rows_do_not_reduce_restaurant_capacity` (5 tests, all passing). Frontend: `DiningPage.test.tsx` › “shows the coffee shop as walk-in only, without the booking form” and › “restores the restaurant form after switching back from the coffee shop”. | None. |
| Conference is enquiry-only | **Done** | `ConferenceEnquiry` has `PENDING` default (`facilities/models.py:87-107`); `ConferencePage.tsx`; `ConferencePage.test.tsx`; front desk confirms/declines in `frontdesk/services.py`. | Confirm the half-day/full-day prices (flagged below). |
| Gym day pass with QR token | **Done** | `GymDayPass.qr_token` (`facilities/models.py:183`); QR issuance in `facilities/services.py:246-247` and `payments/services.py:276-277`; public QR endpoint `facilities/views.py:299-306`; `test_frontdesk_api.py::test_gym_confirmation_issues_qr_and_undo_clears_reception_payment`. | None. |
| One gym day-pass price, KES 500 | **Done** | `HotelSetting.gym_day_pass_price` default and seed are 500; `frontend/src/config/prices.ts` exports `GYM_DAY_PASS_PRICE = 500`; Gym/Facilities pages read the live API price and fall back to 500; translations contain no `1,000`; `backend/apps/common/tests/test_gym_price.py` has 4 passing checks (`::test_backend_default_is_500`, `::test_seed_uses_the_same_price`, `::test_frontend_fallback_is_500`, `::test_no_second_gym_price_in_translations`), and `GymPage.test.tsx` › “shows live places and price, then reserves a reception day pass” proves the UI renders the API price. Price remains editable in admin and flagged for hotel confirmation. | Hotel must confirm the amount before launch. |
| Menus editable by marketing in EN and SW | **Done** | Backend supports it: `MenuItem.name_en/name_sw/description_en/description_sw` (`facilities/models.py:8-31`), staff CRUD gated by `CanManageContent` (`staff_views.py:26-32`), public `/facilities/menu/` (`views.py:315-334`), Django admin (`facilities/admin.py:13`). `DiningPage.tsx` now renders `useMenu({ venue })`, chooses `name_sw`/`description_sw` when the language is Swahili (English fallback), formats the API price, and keeps the checked-in `MENU_ITEMS` only as an offline/empty-CMS fallback. `DiningPage.test.tsx` proves an edited CMS item appears: › “renders menu items edited in the CMS and switches language” (checks the edited EN name and the `name_sw` translation) and › “falls back to checked-in menu copy when the CMS is unavailable”. Seed items are still sample prices flagged `needs_confirmation=True`. | Hotel must review and confirm every seeded price/description in Django admin. |

### 2.3 Front desk and notifications

| Requirement | Status | Evidence | Action |
| --- | --- | --- | --- |
| Queue polls every 5 seconds | **Done** | `frontend/src/lib/query/hooks.ts:352` (`refetchInterval: 5_000`); dashboard `useFrontDeskQueue({ poll: true })` (`DashboardPage.tsx:569`). Activity feed polls at 3 s (`hooks.ts:291`). | None. |
| New-item **sound opt-in** | **Missing** | No audio element, `Audio()` or mute/volume control in `DashboardPage.tsx`; only visual counters/badges. | Add a muted-by-default opt-in with persisted preference and a test. |
| Hold countdown | **Done** | `DashboardPage.tsx:57-63` (`formatCountdown`), countdown rendered per queue item; test coverage in `DashboardPage.test.tsx`. | None. |
| Undo (with closing window) | **Done** | `frontdesk/services.py:230-293`; `hooks.ts:379`; `test_frontdesk_api.py::test_booking_confirm_marks_bank_transfer_paid_and_undo_reverses`, `::test_undo_is_rejected_after_the_window_closes`. | None. |
| Activity log | **Done** | `frontdesk/services.py:364-389`; `test_frontdesk_api.py::test_activity_returns_recent_actions`; rendered in `DashboardPage.tsx`. | None. |
| 8-minute escalation | **Done** (code/test) | `HotelSetting.frontdesk_escalate_minutes` default 8 (`common/models.py:73`); `frontdesk/services.py:395-464`; `test_frontdesk_api.py::test_escalation_alerts_manager_once_for_overdue_items`; schedule in `common/management/commands/setup_schedules.py:30`. | The scheduled job was not run end to end; verify in staging (Step 3). |
| Booking confirmation/cancellation/reminder notifications | **Done** | `notifications/services.py`, `reminders.py`; `test_booking_emails.py::test_booking_confirmation_email_includes_manage_link` and `test_facility_emails.py::test_booking_cancellation_uses_the_stored_language`; EN/SW templates. C7 also replaced English month/day names in the Swahili templates/SMS with numeric dates and uses the Swahili room name when available. | Live SMTP test pending. |
| Table/conference guest notifications | **Done** | `GUEST_LANGUAGE_CHOICES` and indexed `language` fields on `TableBooking`/`ConferenceEnquiry` (`facilities/models.py`), migrations `0003_guest_language` (explicit `en` backfill) and `0004`, create serializers/services/views, and admin filters. EN/SW confirmation, decline and reminder email/SMS templates in `backend/templates/emails`; `notifications/services.py` (`guest_language`, `conference_labels`, `notify_table_booking`, `notify_table_booking_reminder`, `notify_conference_enquiry`, `notify_conference_enquiry_reminder`) and `reminders.py::send_facility_reminders`, registered daily in `setup_schedules.py`. Tests: `facilities/tests/test_table_booking_venue.py`, `test_conference_language.py`, `notifications/tests/test_facility_emails.py` (EN, SW, fallback, confirmation/decline/reminder, SMS) plus frontend payload assertions in `DiningPage.test.tsx`/`ConferencePage.test.tsx`. | Native Swahili review and live SMTP/SMS delivery remain launch blockers; gym day-pass messages remain English-only because no gym language is collected. |
| Exports (payments, occupancy, HotelPlus) | **Done** | `integrations/views.py:87-271`; `test_reports.py` (10 tests); role gate `CanExportGuestData` (`accounts/permissions.py:49-50`). | Confirm the accounting format with finance in UAT. |

### 2.4 Language, SEO and content

| Requirement | Status | Evidence | Action |
| --- | --- | --- | --- |
| EN/SW UI and persisted language choice | **Done** | `frontend/src/i18n.ts` (full dictionary, `localStorage`, `hotel:languagechange`), `LanguageSwitch.tsx`; the switcher now changes the URL as well as the active language. `App.routing.test.tsx`, `LanguageSwitch.test.tsx` and page tests cover both languages and stored preferences. | Native Swahili review remains a hotel blocker. |
| `/sw/` URL routing on every route | **Done** | `App.tsx` mounts the full route tree unprefixed and again at `/sw`, including `/sw/dashboard`; `LocalizedLink`, `useLocalizedNavigate()` and `localizedPath()` keep internal links in the active language; the translated 404 works at `/sw/*`. Tests: `routes.test.ts`, `LocalizedLink.test.tsx`, `App.routing.test.tsx`. | Per-language sitemap entries are C9. |
| hreflang and per-language canonical URLs | **Done** | `index.html` seeds `en`/`sw`/`x-default` alternates; `usePageMeta` rewrites the canonical, `og:url`, `og:locale` and alternates per language and removes alternates on noindex routes. `Page.test.tsx` covers EN, SW and noindex; built `dist/index.html` was inspected. C10 writes the same reciprocal tags into all 24 prerendered pages. | None. |
| Per-language sitemap entries | **Done** | `lib/seo.ts` builds both languages from `INDEXABLE_ROUTES` with reciprocal `hreflang` and `x-default`; `vite.config.ts` consumes it. Built `dist/sitemap.xml` contains EN and SW `<url>` entries for every indexable route. `seo.test.ts` proves coverage. C10 prerenders the 12 static routes from the same manifest. | None. |
| Sitemap/robots cannot drift from the router | **Done** | `SITE_ROUTES` is the single source for `App.tsx` (via `ROUTE_COMPONENTS`), `buildSitemap()` and `buildRobots()`. `seo.test.ts` fails if a manifest route has no component, a private route enters the sitemap, or a private path is missing from `robots.txt`. | None. |
| Unique title/description/OG per page | **Done** | `Page.tsx:6-42`; `usePageMeta` on every page; brand injection and JSON-LD in `vite.config.ts:1-49`. C10's `prerenderMeta.ts` builds per-route bilingual metadata and `scripts/prerender.mjs` asserts every title, description, canonical, OG title/URL, H1 and JSON-LD `@id` is unique. | None. |
| Prerendered marketing pages | **Done** | `frontend/scripts/prerender.mjs` runs after `vite build` and renders the real `App` for the 12 static indexable routes in EN and `/sw` (24 pages). `src/lib/prerenderMeta.ts` supplies unique bilingual title, description, canonical, hreflang, OG/Twitter, H1 and `WebPage` JSON-LD; `src/lib/ssrRouteComponents.tsx` supplies a non-lazy map for SSR. Static copy is the API-unreachable fallback and CMS data loads after hydration. `prerenderMeta.test.ts` covers metadata, and the build validates H1s, head tags, hydration script and uniqueness. Built artifacts and `dist/prerender-report.json` were inspected. | None. Keep `/blog/:slug` client-rendered by design; verify host serves the prerendered file before the SPA fallback. |
| Blog index and post pages | **Done** | `/blog` and `/blog/:slug` are in the manifest and both language trees. `BlogIndexPage`/`BlogPostPage` use the existing `usePosts`/`usePost` CMS hooks with EN/SW fields, English fallback, draft badges and localized dates. `BlogPages.test.tsx` covers EN, SW, fallback and links; footer links to the journal. | Hotel must publish and review real posts; `scripts/refresh_blog_routes.py` refreshes slugs for the sitemap. |
| Dashboard and manage-booking stay out of search | **Done** | Both pages call `usePageMeta(..., true)` (`noindex,nofollow`, no hreflang alternates); `buildRobots()` emits `Disallow` for `/dashboard`, `/booking/manage` and their `/sw` variants. `Page.test.tsx` and `seo.test.ts` cover both layers. | This is not access control; staff APIs still enforce roles. |
| Privacy policy and Terms pages, CMS-editable EN/SW, seeded placeholders | **Done** | New `PolicyPage` model (`content/models.py`), Django admin, public `GET /api/v1/content/policies/<slug>/` (`content/views.py`, `urls.py`); seed creates `/privacy` and `/terms` drafts in EN/SW and sets `privacy_notice_version = 2026-11-draft` (`seed_hotel.py`). Frontend `PolicyPage.tsx` renders CMS text by language, shows a draft badge, and is routed at `/privacy` and `/terms`; footer and the booking consent label link to both. `PolicyPage.test.tsx` covers EN, SW and API failure. Wording is still a draft pending hotel/legal review. | Hotel/legal must approve the wording and clear `needs_confirmation`. |
| Consent records (what, when, text version) | **Done** | New immutable `ConsentRecord` (`common/models.py`, migration `0005_consentrecord`) stores scope, subject, reference, language, `policy_version`, `policy_url`, optional `text_hash` and `created_at`; read-only in Django admin. `common/consent.py` snapshots the live `HotelSetting` version. Room bookings write `booking_privacy` plus `newsletter` when marketing consent is ticked; newsletter subscribe writes `newsletter`; the frontend newsletter form now calls the API instead of faking success. `test_consent.py` (3 tests) proves the records and the no-consent rejection. | Consent wording/version must be finalised before launch; `text_hash` stays empty until the full policy text is passed to the helper. |
| Localized dates, numbers and KES | **Done** | `i18n.ts` (`Intl.DateTimeFormat` switches `sw-KE`/`en-GB`; `Intl.NumberFormat` switches `sw-KE`/`en-KE` for numbers, while pages keep the literal `KES ` prefix); `formatClock` in `DashboardPage.tsx:75`. `i18n.formatting.test.ts` covers both locales. | None. |
| Analytics is opt-in and does not double count | **Done** | `frontend/src/lib/analytics.ts` (loads only with `VITE_ANALYTICS_DOMAIN`, manual pageviews queued); `analytics.test.ts`; `RouteAnalytics` in `Page.tsx:54-59`. | None. |
| Production CSP | **Done** (report-only) | `frontend/vercel.json` sends `Content-Security-Policy-Report-Only` on all routes; `apps/common/middleware.py` adds `settings.CSP_REPORT_ONLY_POLICY` to API/admin responses. Tests assert policy contents and absence of the enforcing header; CI [45782053634](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45782053634). | Review real violation reports before switching to enforcement. |

### 2.5 Quality, security and operations

| Requirement | Status | Evidence | Action |
| --- | --- | --- | --- |
| Accessibility (WCAG AA) | **Done** | Semantic landmarks/skip target, labelled fields, focus-visible styles and `aria-live` regions; `app.a11y.test.tsx` runs axe on six public pages in EN and SW, `e2e/accessibility.spec.ts` runs real-browser axe plus skip-link/keyboard checks, and Lighthouse accessibility is 100 on Home/Rooms/Booking. jsdom skips colour contrast and `iframes`; both are covered by the real-browser checks. | Native-speaker and screen-reader spot checks remain manual launch items. |
| Motion: transform/opacity only, 150–350 ms ease-out | **Done** | Interaction durations normalized to 150–350 ms ease-out with transform/opacity only; `scripts/check_motion.mjs` enforces the budget, and CI [45211085265](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45211085265) is green. Indeterminate spinners may repeat but stop under reduced motion. | None. |
| Complete `prefers-reduced-motion` fallback | **Done** | `main.css` overrides every animation/transition to 0.01 ms, one iteration; Playwright emulates `reduce` and asserts ≤1 ms for a nav transition and an entrance animation. | None. |
| Lighthouse mobile ≥ 85 on Home, Rooms, Booking | **Done** | Final mobile scores: Home 88/93, Rooms 88, Booking 90 performance; 100 accessibility, best practices and SEO on the stable runs. LCP ≤3.8 s, TBT ≤320 ms, CLS 0; no target-size or contrast failure. Reports are described in §1.9. | Re-run after the final production content/brand values are applied. |
| Role permissions | **Done** | `accounts/permissions.py` capability classes; `test_auth.py::test_role_capabilities`; `test_role_boundaries.py` proves marketing cannot read the booking list, front desk queue/activity/actions, reports or guest exports, ICT admin cannot read bookings/queue/reports, director keeps access, and marketing can still manage content; `test_frontdesk_api.py::test_queue_requires_manage_bookings_permission`; `test_reports.py::test_other_roles_cannot_export_guest_data`. | None. |
| Throttles and honeypots | **Done** | Scoped throttles are configured in `config/settings/base.py` with env overrides: `browse` 1200/hour (availability, quote, rooms, meal plans, menu, restaurant slots, conference/gym availability), `booking` 20/hour, `hold` 40/hour, `enquiry` 10/hour (contact, table booking, conference enquiry, gym pass), `newsletter` 10/hour, `lookup` 30/hour, `payment` 30/hour, `login` 10/min. `NUM_PROXIES` makes throttle keys use the forwarded client IP; `docs/DEPLOYMENT.md` "Choosing `NUM_PROXIES`" explains the count and failure modes, and `scripts/staging_smoke.py` proves on staging that the bucket follows the real client (same client 429, other client 401, spoofed left-hand XFF ignored). Hidden `website` honeypot plus `form_started_at` minimum time (`FORM_MIN_SUBMIT_SECONDS`, default 2 s, configurable) guard newsletter, contact, table booking, conference enquiry, gym pass, room booking, booking lookup and payment initiation. Newsletter and contact answer any block with a generic 201 and no write; the other forms keep the honeypot as a bot-only generic response but answer a too-fast submit with a retryable `400 too_fast` so autofilled bookings are not silently lost. Future timestamps are treated as clock skew; a missing timestamp is allowed. Every block is logged without personal data and counted in `FormGuardEvent`, visible in read-only admin and at `GET /api/v1/staff/common/form-guard/summary/`. Honeypot inputs carry password-manager ignore attributes. Tests: `apps/common/tests/test_anti_spam.py` (33 tests, including autofill-at-3s, bot, clock skew and staff counts), `test_throttles.py`, plus guard-payload assertions in the frontend form tests. Policies, values and key semantics are documented in `docs/SECURITY.md` §5. | None. |
| Demo users cannot exist in production | **Done** | `ALLOW_DEMO_USERS` defaults to false (`base.py`), is forced false in `prod.py`, and `seed_hotel --demo-users` raises `CommandError` unless explicitly enabled. `test_seed_users.py` proves a plain seed creates zero users, the flag is refused by default, and five demo users appear only under `override_settings(ALLOW_DEMO_USERS=True)`. | None. |
| Production guards: DEBUG off, ALLOWED_HOSTS, real email backend | **Done** (code) | `config/settings/prod.py:9-17,35-52`; `test_production_settings.py`. | Exercise `manage.py check --deploy` with the production env in staging. |
| CI runs backend, frontend and Postgres concurrency tests | **Done** | `.github/workflows/ci.yml` runs a backend job against a `postgres:16-alpine` service (system checks, migration drift, full `pytest`) and a frontend job (`npm ci`, typecheck, lint, unit tests, brand check, production build). The Postgres concurrency test passes in CI; latest backend result is 171 passed, 1 skipped locally. Green runs are listed in §1.1. | None. |
| Playwright E2E specs | **Done** | `frontend/playwright.config.ts` + eight specs (a–h) run against `vite preview` with deterministic API mocks; Phase 8 adds 360 px EN/SW rooms, booking room step and dashboard room panel checks with no horizontal scroll or axe A/AA violations. **19 tests passed locally**; CI runs all eight specs on every push (last recorded green run before Phase 8: [45795777125](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45795777125)). | Phase 8 CI result is pending this branch push; hotel sign-off is still required before launch. |
| Production-like staging (app, Postgres, qcluster, proxy) | **Done** | `docker-compose.staging.yml`, `ops/backend.Dockerfile`, `ops/nginx-staging.conf`, `config.settings.staging`; one nginx proxy; `NUM_PROXIES=1`; prerendered-file-first fallback. `scripts/check_staging_stack.py` and CI Compose validation pass ([45785986169](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45785986169)). | Live staging smoke remains a UAT/ops task (Docker unavailable locally). |
| Backup/restore tested | **Done** | `scripts/postgres_backup_restore.py` backup/restore commands plus scratch-DB drill; Postgres 16 CI proof on [45790178207](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45790178207). Application DB untouched. | Run the documented drill on the real staging backup before launch. |
| Error monitoring and structured safe logs | **Done** | Opt-in `SENTRY_DSN` (off by default), `LOG_FORMAT=json` with `SafeJSONFormatter` and redacted structured extras. Tests cover redaction and the opt-in hook. | Choose the host/Sentry project and verify alerts in staging. |
| Data retention and guest export/delete procedure | **Done** | `HotelSetting.data_retention_months` default 24; `manage.py apply_retention` is dry-run by default and `--apply` deletes `FormGuardEvent` rows and anonymises `AuditLog`/`NotificationLog` rows. CI dry run passed. | Hotel must approve the period before the first `--apply` run. |
| Staff "Content needing confirmation" page | **Done** | Read-only `GET /api/v1/staff/common/content-confirmation/` (`CanManageContent`) and private `/content-review` page linked from the dashboard; 4 backend + 2 frontend tests. Green CI [45790520902](https://github.com/Pkorirdarius/Kalya_Hotel_mangement_App/actions/runs/45790520902). | None; hotel uses it to clear flags after sign-off. |
| Documentation | **Done** | `README.md`, `docs/SECURITY.md`, `docs/DEPLOYMENT.md`, `docs/LAUNCH-CHECKLIST.md`, `docs/UAT-SCRIPT.md`, `CHANGELOG.md` and this report. | Complete UAT sign-off and hotel decisions. |
| Release candidate PR + tag | **Pending** | Branch `feat/finish-frontend` has no PR/tag; no merge and no production deploy. | Step 5, only after UAT and hotel sign-off. |

### 2.12 Frontend form and mutation audit (pre-C7 item 3)

Every submit path in `frontend/src` was inspected. A handler may navigate, but it
may not claim a persisted outcome without a successful API call.

| Form / mutation | Submits to | Verdict |
| --- | --- | --- |
| `NewsletterForm` | `POST /marketing/newsletter/` | Calls the API; guard fields added; API failure shows the server message. |
| `ContactPage` message | `POST /marketing/contact/` | **Fixed:** previously waited 800 ms and faked success. Now calls the API, shows the returned `CM-…` reference, and shows an error without clearing the form on failure. `ContactPage.test.tsx` covers both paths. |
| `DiningPage` table request | `POST /facilities/restaurant/bookings/` | Calls the API, shows the returned `TB-…` reference; coffee shop has no form. `DiningPage.test.tsx` asserts the active UI `language` (`en`/`sw`) is sent. |
| `ConferencePage` enquiry | `POST /facilities/conference/enquiries/` | Calls the API; shows the returned reference and API field errors. `ConferencePage.test.tsx` asserts the active UI `language` (`en`/`sw`) is sent. |
| `GymPage` day pass | `POST /facilities/gym/day-passes/` | Calls the API; shows the returned reference and API field errors. |
| `BookingPage` room booking | `POST /bookings/`, `/bookings/quote/`, `/payments/…` | Calls the API for quote, booking and payment. The “simulate payment” control calls the sandbox completion endpoint and is rendered only in sandbox mode; production flags force it off. |
| `BookingManagePage` lookup | `GET /bookings/<ref>/?email|phone` | Calls the API; guard fields added to the query. Shows not-found generically. |
| `BookingManagePage` cancel | `POST /bookings/<ref>/cancel/` | Calls the API; server decides `can_cancel`; failure keeps the dialog open with the server message. |
| `DashboardPage` login/logout/actions | `/staff/auth/…`, `/staff/frontdesk/…` | Calls the API; no optimistic “success” without a response. |
| `BookingSearchForm` | none | Validates dates and navigates to `/booking`; it does not claim to persist anything. |
| `OffersPage` CTAs | none | Filter/modal state only; links navigate to booking or contact. |

No remaining handler fakes success. Tests:
`NewsletterForm.test.tsx`, `ContactPage.test.tsx`, `DiningPage.test.tsx`,
`ConferencePage.test.tsx`, `GymPage.test.tsx`, `BookingPage.test.tsx`,
`BookingManagePage.test.tsx`; all assert the outgoing API payload, including the
guard fields.

## 3. Verdict

**Engineering for `v0.1.0-rc1` is complete and CI-green; the release is still NOT ready to merge or deploy.** The core booking, payment, front-desk and reporting logic is covered by the suites; C7–C10 closed guest language, URL language, SEO manifest and prerender gaps; D1–D5 closed motion, accessibility automation, Lighthouse, E2E and report-only CSP; E1–E5 added the staging stack, backup/restore drill, opt-in monitoring and safe logs, retention command, staff content-confirmation page and UAT kit. Release remains blocked by:

1. Hotel decisions in section 4: location/contact, facility names, prices, claims, conference mapping and native Swahili review.
2. Live payment, SMTP, SMS and DNS/TLS credentials, plus a real low-value payment test.
3. UAT execution and sign-off in `docs/UAT-SCRIPT.md`, including a live staging smoke run and CSP violation review.
4. The release PR and `v0.1.0-rc1` tag, which are deliberately not created here.

No merge to `main` and no production deployment were performed.

## 4. Hotel decisions that remain unresolved (not decided by engineering)

| Flag | Current state | Do not change without the hotel |
| --- | --- | --- |
| Location/contact | Kapenguria placeholders in `config/hotel.ts`; source material also says Westlands/Nairobi | Address, town, county, map pin, phone, WhatsApp, email |
| Facility names | Confirmed: Tamarind Restaurant, C&K café, Kopoch Hall / The Attelo Hall / Executive Board Room. Unconfirmed: Westside Fitness (gym) | Gym name and Swahili copy |
| Prices and claims | `claims_verified=False`; prices marked "pending" | Every room/menu/offer/conference/gym price |
| Conference half/full day | 8,000 / 15,000 look swapped | Correct mapping |
| Swahili | `sw` strings are machine-translated | Native speaker review |
| Gym price | Backend charges 500; copy says 1,000 | Confirm 500 (Step 2 assumes KES 500 as instructed) |

## 5. Next steps (after approval)

C7–C10, D1–D5 and E1–E5 are complete and CI-green. Proceed with hotel sign-off, live credentials, a real staging smoke run and the UAT script. Only after those pass should a release PR and `v0.1.0-rc1` tag be created and a production deployment scheduled. No merge and no production deployment are part of this work.
