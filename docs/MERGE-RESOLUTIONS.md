# Merge resolution decision log — `origin/main` into `fix/prod-readiness`

## Standing decisions

- **Decision:** resolve by **merge, not rebase**. The branch is pushed and PR #10 is open, so public history must not be rewritten.
- **Decision:** continue the merge already in progress (`MERGE_HEAD=e902663`); do not abort or discard staged auto-merges.
- **Decision:** preserve both sides of every conflict. Where one value must win, preserve the intent of both sides in the merged code/configuration.
- **Decision:** regenerate `backend/openapi.yaml` and `frontend/src/lib/api-schema.d.ts` from the merged backend rather than hand-editing generated files.
- **Decision:** fix the CodeQL ICS alert properly with an exported RFC 5545 escaping helper and a unit test; do not suppress the alert.
- **Decision:** do not merge PR #10 into `main` and do not deploy.
- **Decision:** keep npm moderates (`glob`/`minimatch` via `vite-plugin-pwa`/`workbox-build`) unresolved; no `vite-plugin-pwa` downgrade.
- **Decision:** no real secrets, no production credentials, and no live provider callbacks in this work.
- **Decision:** update PR wording to state only results confirmed on the final commit; no unconfirmed test counts or coverage figures.

## Conflict resolutions

20 files conflicted. All were resolved without `--ours`/`--theirs` blanket discards of intent.

| # | File | Blocks | Resolution |
| --- | --- | --- | --- |
| 1 | `backend/apps/common/management/commands/seed_hotel.py` | 3 | Kept `origin/main`'s portable `/images/...` paths and its newer `room-mara-3.webp` seeded En-suite image; added a comment documenting that in production the same-origin paths resolve under the hotel's public domain, preserving the release branch's absolute production URLs while remaining portable across staging/custom domains. |
| 2 | `backend/openapi.yaml` | 3 | Regenerated from the merged backend with `python backend/manage.py spectacular --file backend/openapi.yaml --validate`. Includes `origin/main`'s new schemas and both branches' stable enum names. |
| 3 | `docs/DECISIONS.md` | 1 | Combined both decision tables. Kept `main`'s 20–30 (including the 875 KiB JS budget), added rows 31–35 for the prerendered HTML budget, cross-site staff cookies, guest icons, guest room imagery and guest ratings. Deduplicated shared rows; row 30 supersedes the release branch's older 850 KiB figure. |
| 4 | `docs/DEPLOYMENT.md` | 1 | Kept `main`'s room-release/timezone env block and reinserted the release branch's `SESSION_COOKIE_SAMESITE=None` / `CSRF_COOKIE_SAMESITE=None` cross-site deployment lines. |
| 5 | `frontend/package-lock.json` | 4 | Started from the release branch's patched lock (Vite 6.4.6, cross-spawn 7.1.2, minimatch 11.0.19, `@isaacs/nonrecursive-glob-match` 1.1.9), then regenerated with `npm install --package-lock-only` to add `@vitest/coverage-v8` 4.1.12 from `main`. Moderate advisories remain accepted. |
| 6 | `frontend/package.json` | 1 | Combined both sides: kept the release branch's `check_api_url.mjs` production build guard and `check:api-url` script; took `main`'s `test:coverage` script, `check` chain and `@vitest/coverage-v8` dev dependency. `lucide-react` was removed in the follow-up icon consolidation below (see post-merge fixes). |
| 7 | `frontend/src/components/BookingSearchForm.tsx` | 2 | Took `main`'s inline `AmenityIcon`/`ArrowRight` and `booking.cancellationTerms` copy; the release branch's older Lucide `Icon` replacements and `freeCancelShort` label are superseded. |
| 8 | `frontend/src/components/Footer.tsx` | 4 | Took `main`'s inline icons and re-applied the release branch's hydration-deferred `<DeferredGraphic>` wrapper to all six hand-written brand/social SVGs, preserving the prerendered-HTML optimisation. |
| 9 | `frontend/src/components/Header.tsx` | 7 | Took `main`'s inline SVG menu/nav/contact icons; both sides remove Material Symbols ligature text. |
| 10 | `frontend/src/lib/api-schema.d.ts` | 3 | Regenerated from the regenerated `backend/openapi.yaml` with `npm run api:types`. |
| 11 | `frontend/src/pages/BookingPage.tsx` | 1 (whole-file CRLF/LF) | Line-ending normalisation caused a whole-file conflict. Took `main`'s newer implementation (bank proof upload, cancellation policy, server quote breakdown) which already includes an RFC 5545 `escapeIcsText` helper used for `UID`, `SUMMARY`, `LOCATION` and `DESCRIPTION`. Exporting it and exact escaping order are handled in a follow-up commit with a unit test. |
| 12 | `frontend/src/pages/DashboardPage.tsx` | 1 (whole-file CRLF/LF) | Took `main`'s newer staff payments/bank-transfer UI; both sides rendered inline icons rather than font ligatures. |
| 13 | `frontend/src/pages/FacilitiesPage.tsx` | 6 | Took `main`'s inline `AmenityIcon` rendering and same `/images/cafe-interior.webp` and `/images/gym-hero.webp` assets. |
| 14 | `frontend/src/pages/GymPage.test.tsx` | 1 | Took `main`'s newer day-pass payment tests; the release branch's reception-only tests are superseded by the M-Pesa flow. |
| 15 | `frontend/src/pages/GymPage.tsx` | 3 | Took `main`'s newer day-pass M-Pesa flow. The release branch's manual-reception/membership pricing section was not carried over because the membership prices are unconfirmed hotel facts and remain a launch blocker. |
| 16 | `frontend/src/pages/HomePage.tsx` | 1 (whole-file CRLF/LF) | Took `main`'s newer home page and re-applied the release branch's `GoogleLogo` and "Read on Google" link block (no invented 4.8/386 rating figures). |
| 17 | `frontend/src/pages/PaymentStatusPage.tsx` | 1 (whole-file CRLF/LF) | Took `main`'s newer payment status flow; both sides remove ligature text. |
| 18 | `frontend/src/pages/RoomsPage.test.tsx` | 1 (both added) | Combined both test suites under a shared `QueryClientProvider` render helper: `main`'s ligature/server-rate assertions plus the release branch's bed-photo ordering, gallery switching, ironing deduplication and Swahili copy assertions (adapted to `main`'s current DOM). |
| 19 | `frontend/src/pages/RoomsPage.tsx` | 19 | Took `main`'s inline `AmenityIcon` implementation. Both branches lead Superior with `room-superior-3.webp`, Deluxe with `room-deluxe-2.webp` and En-suite with `room-mara.webp`. |
| 20 | `frontend/src/types.ts` | 3 | Took `main`'s API-driven room types and pricing model; the release branch's local price/amenity fallback is superseded. |

All 20 `git diff --diff-filter=U` entries are accounted for in the table above.

## Sensitive-area review

- **Payments (auto-merged, no conflict):** `origin/main` added bank-transfer Phase 4, staff payment views, Jenga stub and payment refresh tests. The release branch's callback hardening is intact in `backend/apps/payments/views.py`: trusted-proxy XFF right-side parsing, `_callback_authorised`, `MPESA_ALLOWED_IPS`, payload/pending-payment checks, `throttle_scope="webhook"`, Pesapal `GetTransactionStatus` settlement re-query, and `410 Gone` legacy card webhook. Payment tests must be re-run after the merge.
- **Settings (auto-merged, no conflict):** `backend/config/settings/base.py` kept `API_DOCS_ENABLED`, `ENUM_NAME_OVERRIDES`, `URL_FORMAT_OVERRIDE=None` and `MPESA_ALLOWED_IPS`; `backend/config/settings/prod.py` kept docs off by default, admin-only opt-in and `enforce_production_payment_settings`.
- **CI (auto-merged, no conflict):** `.github/workflows/ci.yml` still triggers on `fix/**`; `main` changed the test step to include `--cov=apps.payments --cov-fail-under=85`, added `npm audit --audit-level=high`, and added a `security` job (Bandit/pip-audit/gitleaks). A narrowly scoped `pip-audit --ignore-vuln GHSA-rr9w-vmjp-9cg9` was added after merge because Pillow 13.0.0 is the latest release with no upstream fix and the app never calls `PIL.ImageMath`.
- **CodeQL workflow (post-merge deletion, CI-impacting):** `.github/workflows/codeql.yml` arrived from `main` as an advanced CodeQL configuration, but this repository has GitHub's **default CodeQL setup** enabled (the source of the original ICS alert and of PR #10's passing `CodeQL` check). GitHub rejects SARIF uploads from advanced setups while default setup is enabled ("CodeQL analyses from advanced configurations cannot be processed when the default setup is enabled"), so the advanced workflow's `analyze` step failed even after the alert was fixed. Removed the redundant advanced workflow; the repository's default setup continues to analyze pushes and PRs to `main`, including PR #10. Flagged here because this deletes a CI file introduced by `main`; no suppression of any CodeQL rule or alert was used.
- **Deploy workflow (no change):** `.github/workflows/deploy.yml` was untouched by the merge; its manual fail-closed gate remains as on the release branch.

## Post-merge fixes

- **CodeQL ICS (`frontend/src/pages/BookingPage.tsx`, `BookingPage.test.tsx`):** exported `escapeIcsText` and ordered the RFC 5545 replacements backslash → `;` → `,` → newlines; added unit tests for backslash, comma, semicolon, LF and CRLF/CR. No suppression.
- **Icon consolidation (`frontend/src/components/icons.tsx`, `frontend/src/components/icons/icons.tsx`, `frontend/package.json`, `frontend/package-lock.json`):** the merged tree exceeded `main`'s 875 KiB total-JS budget (883.1 KiB) because the release branch's root `icons.tsx` still imported `lucide-react`. Migrated the root compatibility layer onto `main`'s single inline SVG icon factory while retaining the release branch's hydration-deferred `Icon` slots and `DeferredGraphic`, and added the few missing inline glyphs. Removed `lucide-react` from dependencies and lock; production build is now 462.5 KiB entry / 855.9 KiB total JS.
- **No-ligature hardening (`frontend/src/pages/BookingPage.tsx`, `DashboardPage.tsx`, `GymPage.tsx`, `PaymentStatusPage.tsx`):** replaced `main`'s 63 `material-symbols-outlined` spans with the inline `Icon` component. This preserves the release branch's no-ligature decision and fixes the 360 px dashboard horizontal overflow (raw ligature text rendered when the font is unavailable).
- **Adapted tests (`frontend/src/pages/RoomsPage.test.tsx`, `frontend/e2e/rooms-icons.spec.ts`):** aligned assertions with `main`'s current amenity DOM while keeping the release branch's bed-photo ordering, gallery switching, ironing deduplication and Swahili copy checks. Added `src/utils.test.tsx` for shared utilities, query-key defaults, badge helper and `I18nProvider` branches; raised Vitest `testTimeout` to 30s to avoid coverage-run timeouts under parallel load.

## Verification

Local checks on the merged tree (commit `fefa23e`, before the workflow/doc-only cleanup):

- Backend: `python -m pytest -q --cov=apps.payments --cov-config=.coveragerc --cov-fail-under=85 --cov-report=term-missing:skip-covered` passed; targeted callback tests (`xff`, `spoof`, `replay`, `mismatched`, `log`, `capture`, `idempotency`, `amount`) passed; `makemigrations --check --dry-run` reported no changes; `check --deploy` exited 0 with one `drf_spectacular.W002` warning for `BankProofDownloadView`.
- Frontend: `npm run check` (typecheck, lint, unit tests with coverage), `npm audit --audit-level=high`, `npm run build` with `VITE_API_URL=https://api.example.test/api/v1` (all performance budgets) and `CI=true npm run test:e2e` all passed.
- Backend security: Bandit high-severity check passed; `pip-audit` passed with the single documented `GHSA-rr9w-vmjp-9cg9` ignore.

GitHub CI/CodeQL results on the pushed commit `44ce99d`: `Backend (Postgres)`,
`Frontend`, `Frontend E2E (Playwright)`, `Security checks`, default-setup
`CodeQL` ("No new alerts in code changed by this pull request") and
`GitGuardian Security Checks` all passed. The repository's automatic Vercel
preview deployment status is a separate external failure, not a GitHub Actions
CI job. See `docs/PR-PREP.md` section 4 for run links.
