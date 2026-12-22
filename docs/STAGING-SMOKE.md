# Staging smoke test (sandbox credentials)

This is the practical A4 hand-off for staging. It records what was actually
run in this environment, the exact values the hotel/ICT must supply, and the
checks that remain impossible without a deployed staging stack and sandbox
credentials. It is a staging-only procedure: never point these scripts or test
payments at production, and never use real guest data.

## 1. What was run locally in this audit

All commands passed from the repository root unless noted.

| Command | Result |
| --- | --- |
| `python scripts/check_staging_stack.py` | Passed: Compose manifest, `ops/backend.Dockerfile`, `ops/nginx-staging.conf`, staging settings, `.env.staging.example`, requirements and the smoke script are all present and consistent. |
| `python manage.py check --settings=config.settings.staging` (from `backend/`, `USE_SQLITE=true`, throwaway `SECRET_KEY`) | `System check identified no issues (0 silenced).` |
| `docker compose -f docker-compose.staging.yml config --quiet` with a temporary `.env.staging` copied from `.env.staging.example` | Exit 0. The temporary file was deleted immediately; no credentials were written to Git. |
| `python -m pytest -q apps/payments/tests` (from `backend/`, `USE_SQLITE=true`) | 138 passed, 2 skipped (the two Postgres-only row-lock tests). Covers the trusted-proxy XFF checks, replayed/mismatched M-Pesa callbacks, log redaction, optional card IPN HMAC and unknown tracking IDs. |
| `python -m pytest -q` (full backend suite, `USE_SQLITE=true`) | Passed in CI on Postgres; local SQLite figures are recorded in `docs/ACCEPTANCE-REPORT.md`. |

**Not run:** `python scripts/staging_smoke.py` against a live stack. No staging
host was supplied and Docker Desktop is unavailable locally, so the HTTP,
payment and email checks below are hand-off steps, not claimed results.

## 2. Values that must be supplied before the live smoke run

None of these exist in the repository and none are invented here. Provide them
through the host secret store / `.env.staging`, never in Git.

### M-Pesa Daraja sandbox

- [ ] `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`,
      `MPESA_PASSKEY` for the **sandbox** app.
- [ ] Sandbox test MSISDN(s) authorised in the Daraja portal and the maximum
      test amount permitted for that shortcode.
- [ ] A public HTTPS staging API origin and the plain callback URL
      `https://<staging-api>/api/v1/payments/webhooks/mpesa/` registered in the
      Daraja sandbox portal (no `?secret=` and no frontend/Vercel path).
- [ ] The **sandbox** callback source IPs confirmed from Safaricom's sandbox
      documentation/portal, stored in `MPESA_ALLOWED_IPS` in `.env.staging`.
      Production IPs must not be reused for staging.
- [ ] If C2B is in scope: sandbox validation and confirmation URLs registered,
      `MPESA_C2B_ENABLED=true`, and the returned registration confirmed.
- [ ] The exact proxy/load-balancer IP or CIDR seen by Django as `REMOTE_ADDR`
      (`TRUSTED_PROXY_IPS`) and the number of proxies that append XFF
      (`NUM_PROXIES=1` for the single staging nginx container).

### Cards (Pesapal sandbox)

- [ ] `CARD_BASE_URL`, `CARD_CONSUMER_KEY`, `CARD_CONSUMER_SECRET` for sandbox.
- [ ] The plain IPN URL registered in sandbox and the returned `CARD_IPN_ID`;
      `CARD_IPN_SIGNATURE_REQUIRED=false` (Pesapal does not document signed
      IPNs), `CARD_CALLBACK_SECRET` left blank.
- [ ] Sandbox card test credentials/tokenisation details supplied by Pesapal
      and a test merchant reference/amount/currency that matches a pending
      booking.

### Email (test SMTP catcher) and SMS

- [ ] `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`,
      `EMAIL_USE_TLS`, `DEFAULT_FROM_EMAIL`, `FRONT_DESK_EMAIL`, `MANAGER_EMAIL`
      for a catch-all test inbox, plus a way to read that inbox (mail catcher UI
      or shared test mailbox).
- [ ] If SMS is exercised: sandbox `SMS_USERNAME`, `SMS_API_KEY`, `SMS_SENDER_ID`
      and test MSISDNs; otherwise keep `SMS_SEND_ENABLED=false` and note SMS as
      unverified.
- [ ] Named staff test accounts (director, front desk, optionally data manager)
      created with `create_staff_from_csv` + `changepassword`. No real guest
      records or live credentials in staging.

## 3. Live smoke run (after the values above are supplied)

```powershell
# from the repository root, with .env.staging filled from the secret store
python scripts/check_staging_stack.py
docker compose -f docker-compose.staging.yml config --quiet
docker compose -f docker-compose.staging.yml up -d

# from backend/, with the staging env active
python manage.py check --settings=config.settings.staging
python manage.py migrate --settings=config.settings.staging
python manage.py seed_hotel --settings=config.settings.staging
python manage.py setup_schedules --settings=config.settings.staging

# from the repository root, against the deployed stack only
python scripts/staging_smoke.py --api-base <staging-api> --site-base <staging-site>
```

The smoke script checks health, core public JSON routes, draft/approved policy
behaviour, prerendered EN/SW HTML and the real-client throttle identity
(same client 429, different client 401, spoofed leftmost XFF ignored). It sends
bad logins from documentation-only test IPs, so run it **only** against staging.

### Payment callback steps to perform by hand

1. Create a low-value pending booking in staging, initiate STK Push and confirm
   the callback arrives at the backend domain from a sandbox allow-listed IP.
   Check payment moves to `SUCCEEDED` and booking to `PENDING_CONFIRMATION`.
2. Replay the same callback: HTTP 200 again, one `PaymentWebhookEvent`, no
   second booking confirmation.
3. Send a callback with a mismatched amount and with a spoofed leftmost
   `X-Forwarded-For` from an untrusted source: both are rejected (403 / no
   state change).
4. Complete a sandbox card payment: the IPN must only trigger a server-side
   `GetTransactionStatus` re-query; settlement must check amount, currency and
   merchant reference. An unknown tracking ID must be ignored without an
   outbound API call; repeated IPNs must respect the `webhook` throttle scope.
5. Confirm no callback secret or HMAC value appears in application logs.

### Email/SMS steps to perform by hand

1. In EN and SW, trigger booking confirmation, cancellation and reminder
   emails; table and conference confirmation/decline and next-day reminders;
   front-desk escalation and payment-review notices. Open each in the catcher.
2. Verify the manage-booking link resolves, Swahili dates/months are not
   English, no secret or full payment payload appears in the message or log,
   and `NotificationLog` rows record the attempt.
3. If SMS is enabled, repeat the notification checks with the sandbox number;
   otherwise record SMS as not exercised.

## 4. What could not be verified here

- No live staging stack: health, HTTP routes, prerendered HTML serving,
  throttle identity and the Vercel/proxy routing checks are **unverified**
  locally (static manifest and Compose validation passed instead).
- No Daraja sandbox credentials or public callback URL: callback source IP,
  proxy XFF behaviour under the real proxy chain, STK settlement, replay and
  mismatched-amount rejection are **unverified** locally. The equivalent
  request-level behaviour is covered by automated tests.
- No Pesapal sandbox credentials: real IPN delivery and `GetTransactionStatus`
  re-query with provider data are **unverified** locally.
- No SMTP catcher credentials: real message delivery, per-language content and
  `NotificationLog` entries are **unverified** locally.
- No deployed proxy: HTTPS/HSTS, certificate renewal, shared throttle cache and
  report-only CSP violation review remain launch tasks in
  `docs/LAUNCH-CHECKLIST.md`.
- UAT sign-off and the P0 checklist are still open; see `docs/UAT-SCRIPT.md` and
  `docs/LAUNCH-CHECKLIST.md`.
