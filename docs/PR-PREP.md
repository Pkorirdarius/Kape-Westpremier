# Pull request preparation — `fix/prod-readiness`

**Base:** `main` (`origin/main` `e902663` merged by merge commit `f68f3ec`). **Do not merge.** This is a
release-candidate branch: no merge to `main`, no tag and no production deploy
are part of it. Hotel sign-off, UAT and the P0 checklist remain open.

## 1. What changed

| Area | Change | Commit range |
| --- | --- | --- |
| Secrets/staging hygiene | Ignore staging/production env files; staging `db` shares `.env.staging`; Dockerignore files; pinned non-root production image. | `ca82f81`, `db11706`, `422a812`, `0c9b24e` |
| Dependency/build | Patch `vite`/`cross-spawn` advisories; defer inline icon markup so prerendered HTML stays under 64 KiB; CI runs on `fix/**`; Vercel hardening headers. | `d5553fd`, `25b00c3`, `094bb84`, `fcb5d42` |
| API/frontend | API docs toggle; invalid production `VITE_API_URL` rejected at build and runtime; six Unsplash-derived photos self-hosted; `VITE_HOTEL_*_CONFIRMED` build-configurable; stable generated enum names. | `2631c13`, `d73e7be`, `d217228`, `4103fb4`, `13851a0` |
| Callback security | Remove secrets from callback URLs; mandatory production M-Pesa IP allow-list with trusted-proxy/right-side XFF; optional Pesapal IPN HMAC (off by default, IPN trigger only, server-side status re-query); legacy card webhook 410; log-redaction and callback-auth tests. | `939db91`, `8de1364`, `4801e91`, `670413b` |
| Docs/ops | Callback registration and proxy-trust launch gates; both callback designs and residual risks; guarded manual deploy/rollback workflow; production env template; staging smoke hand-off; acceptance addendum. | `6ddbfa2`, `e24ac11`, `aca7dc2`, `0aacdaf`, `4573f64`, `7a90502` |

The original numbered list is not stored in the repository; commits
`ca82f81`–`13851a0` map to items 1–14. Items 15–18 cannot be reconstructed from
the branch history and are not claimed.

## 2. PR description draft

```markdown
Release-candidate hardening for the hotel site, merged with current `main`.
No merge to `main` and no production deploy. Closes the engineering blockers
from the audit that don't depend on the hotel; hotel-supplied content,
credentials, UAT and the P0 checklist remain open.

Verification on the final pushed commit:
- `Backend (Postgres)`, `Frontend` and `Frontend E2E (Playwright)` are green,
  along with `Security checks` (Bandit, pip-audit, gitleaks).
- GitGuardian Security Checks is clean (no secrets detected).
- CodeQL default setup reports no new alerts in code changed by this PR. The
  ICS text-escaping alert was fixed properly with an RFC 5545 escaping helper
  and unit tests (no suppression), and the redundant advanced CodeQL workflow
  that conflicted with the repo's default setup was removed.

### Changes
- Production cannot start with simulation flags, placeholder contact data or
  an unconfigured M-Pesa IP allow-list.
- Daraja callbacks are authenticated by a mandatory source-IP allow-list;
  X-Forwarded-For is trusted only from configured proxies and read from the
  right side. The callback secret header is optional relay-only because
  Daraja cannot send custom headers. Callbacks are matched to the pending
  payment and idempotent; STK Query remains the reconciliation fallback.
- Pesapal IPNs are untrusted triggers only. HMAC is optional and off by
  default; settlement requires a server-side GetTransactionStatus re-query
  with amount, currency and merchant reference checks. The IPN endpoint is
  rate-limited and ignores unknown tracking IDs. The legacy card webhook
  returns 410.
- Callback secrets no longer appear in URLs or logs; provider-side URL
  re-registration tasks are in docs/LAUNCH-CHECKLIST.md section 2.1.
- Frontend production builds reject an absent/localhost/non-HTTPS
  VITE_API_URL; content confirmation flags are build-configurable. Icons are
  inline SVGs (no Material Symbols ligature leaks) and stay within the JS and
  prerendered HTML budgets.
- Guarded manual deploy/rollback workflow, production env template, staging
  smoke hand-off and both callback designs documented in docs/SECURITY.md.
- `origin/main` merged by merge commit (no rebase); all 20 conflicts and
  follow-up hardening decisions are logged in docs/MERGE-RESOLUTIONS.md.

### Accepted risk
npm audit still reports moderate advisories in glob/minimatch via
vite-plugin-pwa -> workbox-build. Accepted, with no vite-plugin-pwa downgrade:
build-time only, no user-controlled glob input, nothing shipped to the
browser or backend runtime. Revisit when the upstream chain is patched, if it
becomes a runtime dependency, or if the advisory reaches high/critical.
pip-audit ignores GHSA-rr9w-vmjp-9cg9 (Pillow ImageMath, unused by the app and
unfixed upstream).

### Still blocked
Hotel-supplied address/map, email and socials; unconfirmed prices, claims,
gym name, native Swahili review and legal page approval; real payment/SMTP/SMS
credentials and provider-side URL registrations; staff accounts; HTTPS/domain
cutover; UAT sign-off and P0 closure. See docs/LAUNCH-CHECKLIST.md and
docs/STAGING-SMOKE.md.
```

## 3. Hotel/ops decisions still needed

1. Confirm the address/map pin, email, social links, gym name, all prices,
   claims and the native Swahili review; approve privacy/terms/cancellation.
2. Supply real Daraja (sandbox and production) and card gateway credentials,
   SMTP catcher/production credentials, SMS credentials and bank details.
3. Confirm the **current** Safaricom Daraja callback IPs against the official
   portal and provide the sandbox callback IPs for staging.
4. Provide the real proxy/load-balancer IP or CIDR (`TRUSTED_PROXY_IPS`) and
   the exact number of proxies appending XFF (`NUM_PROXIES`).
5. Decide whether any relay signs Pesapal IPNs; if none does, keep
   `CARD_IPN_SIGNATURE_REQUIRED=false`. Confirm no service uses the retired
   legacy card webhook (now 410).
6. Configure the GitHub deploy environment/secrets/variables described in
   `docs/DEPLOY.md` and review report-only CSP violations before enforcement.
7. Complete UAT, close every P0 item and sign the go/no-go line. Only then may
   a release be cut by a separate, approved process.

## 4. Merge/deploy status

No merge, tag or production deploy has been made. The release gate in
`.github/workflows/deploy.yml` refuses to run while P0 items are open or UAT is
unsigned unless an operator supplies the exact override string, which is
recorded in the run summary.

### Verified CI / code-scanning results

On commit `44ce99d` (CI run
https://github.com/Pkorirdarius/Kape-Westpremier/actions/runs/51132616255,
plus push run https://github.com/Pkorirdarius/Kape-Westpremier/actions/runs/51132598055
and dynamic PR #10 run https://github.com/Pkorirdarius/Kape-Westpremier/actions/runs/51132599176):

- `Backend (Postgres)`: success
- `Frontend`: success
- `Frontend E2E (Playwright)`: success
- `Security checks` (Bandit, pip-audit with the documented Pillow ignore, gitleaks): success
- `CodeQL` (repository default setup): success — "No new alerts in code changed by this pull request"; dynamic `Analyze (python)`, `Analyze (javascript-typescript)` and `Analyze (actions)` also success
- `GitGuardian Security Checks`: success — "No secrets detected ✅" (30 commits scanned)

Unrelated external integration status: the repository's automatic Vercel
preview deployment reports a failure on this commit (no Vercel CLI/project
configuration changes were made here; it is not part of GitHub Actions CI).
PR #10 remains open and unmerged; `mergeable: true`.
