# Implementation decisions — payments and security pipeline

This file records the smallest reasonable assumptions made where the request and the
existing code differ. Approved hotel decisions must still be recorded in
`docs/LAUNCH-CHECKLIST.md`; this is an engineering decisions log only.

| # | Area | Decision | Reason / impact |
| --- | --- | --- | --- |
| 1 | Existing code | Extend `apps.payments` and the existing booking state machine instead of building a second payments system. | The repo already has working Payment, webhook, idempotency, quote, hold and report code with 247 passing backend tests. |
| 2 | Public identifiers | Keep `Booking.reference` (`WP-XXXXXX`) and `Payment.reference` (`PAY-XXXXXXXX`) for backward compatibility; add a UUID `Payment.public_id` and accept it on new read/reconciliation endpoints. | Existing guest links and tests use the short references. A UUID gives an unguessable public reference for new integrations without invalidating live links. |
| 3 | Payment statuses | Keep `initiated/pending/succeeded/failed/cancelled/refunded`; add `expired` and `partially_refunded`. | Renaming statuses would break the frontend contract and existing tests. New refund states are additive. |
| 4 | Scheduler | Use the existing django-q2 ORM broker and `setup_schedules`; no Celery, Redis or system cron. | django-q2 is already deployed in staging and has a supervised `qcluster` worker. |
| 5 | Card provider | Keep the stub as the default for local/CI; add a Pesapal-shaped hosted-checkout adapter selected with `CARD_GATEWAY=pesapal`. DPO/Flutterwave/Paystack/Equity remain configuration swaps behind the same interface. Production refuses to start while card payments are enabled with the stub. | No live credentials exist. A wrong default must never call a production gateway or silently mark a card payment paid. |
| 6 | Card data | Hosted checkout only; no card number, CVV or expiry field exists in any API, form or translation catalogue. | Keeps PCI SAQ A scope. Pre-existing unused card-field translation keys were removed. |
| 7 | Bank transfer | Bank payments stay pending for the configured 24-hour hold. Staff confirmation requires a bank reference or amount, is audited, and can be reversed only inside the existing front-desk undo window. Proof uploads are validated and stored outside the web root. | Matches current operations and the existing undo behaviour. |
| 8 | Gym passes | Add M-Pesa/card payment to the day-pass page; keep reception payment. No memberships (Release 2). | Business rule: gym memberships are out of scope. |
| 9 | Conference and restaurant/coffee shop | No payments added. | Business rule: conference is quotation-only; restaurant has no fee; coffee shop is walk-in only. |
| 10 | HotelPlus | No API integration; continue with manual CSV/Excel exports only. | Vendor contract restricts third-party access. |
| 11 | Tax/eTIMS | Keep tax fields in the server quote and leave a TODO for KRA eTIMS pending hotel confirmation. | No KRA credentials/requirements have been supplied. |
| 12 | 2FA/login lockout | Prefer the existing strict DRF login throttle, strong password policy and audit logging; add optional `django-axes`/TOTP only if dependencies are available without breaking CI. | These packages are not installed today; a hard dependency would make the current test environment red. Gap recorded in `docs/SECURITY.md`. |
| 13 | CSP | Keep report-only CSP until violations are reviewed; do not silently enforce and break booking. | Existing launch checklist deliberately tracks this as an open operational task. |
| 14 | Migrations | Additive, reversible migrations only. The unique provider-reference migration detects duplicates first and fails with the conflicting payment IDs instead of rewriting financial identifiers; its reverse is a no-op because a successful run changed no rows. | No destructive or silent operation on existing booking/payment data. |
| 15 | Refunds | Full and partial refunds are calculated server-side from settled, non-failed refunds. Provider APIs are called only when explicitly configured; otherwise the refund is flagged for manual processing. | No live gateway credentials exist; money must not be marked returned without evidence. |
| 16 | Runtime versions | Pin Python **3.14** locally (`.python-version`), in CI and in `ops/backend.Dockerfile`; pin Postgres **16** in `docker-compose.postgres.yml` and CI. | The local virtualenv already runs the full suite on 3.14.4; drift between local, CI and production hid the SQLite-only concurrency skip before Phase 1. |
| 17 | Hotel contact and cancellation | Use `0724724298` (international `+254724724298`) as phone and WhatsApp. The supplied cancellation terms provide a free window, a 50% refund with notice inside the cutoff, and no refund for a no-show. Online self-service cancellation stays inside the free window, and post-cutoff cases are handled by the front desk through the audited refund service. | The 24-hour reference point is not confirmed; see decision 20. Keeping the staff route for partial refunds prevents an unauthenticated guest from triggering money movement and preserves the existing booking state machine. |
| 18 | Required CI check | Require the GitHub job named exactly `Backend (Postgres)` in branch protection for `main` and `feat/**`. That job runs the full backend suite on Postgres 16 and fails if any test is skipped, so the concurrency and `transition()` race tests must run. | The workflow can define the job, but branch protection is a repository-admin setting that cannot be committed. This records the exact check name and prevents a SQLite-only green build from masking row-lock regressions. |
| 19 | M-Pesa fallback and C2B | Query stale STK Push requests every 2 minutes, at most `MPESA_QUERY_MAX_ATTEMPTS` times, through the existing django-q2 worker. C2B (paybill) is opt-in; the account reference is the server's `Payment.reference` truncated to Daraja's 12-character limit. Validation rejects unknown, late, shortcode, amount or payer mismatches; confirmation only settles an exact match. Duplicate receipts, late money and partial payments are flagged for staff review and, where money actually arrived, queued for refund. Callbacks require the shared secret and/or Safaricom IP allow-list. Tests mock every Daraja call. | Safaricom callbacks are unsigned and can arrive late or repeatedly. The server remains the only source of price and payer truth, and no test or default configuration can contact the live API. |
| 20 | Cancellation notice reference point | Generate the guest notice from `HotelSetting.cancellation_cutoff_hours` through `apps.common.policies.cancellation_policy()` for quotes, bookings and the public policy page. The current implementation measures the cutoff from **check-in** (`free_cancellation_until` = check-in midnight minus the cutoff), not from the moment the booking was made. | This is an unconfirmed interpretation: the hotel must confirm whether “24 hours” means before check-in or after booking. Keep the cutoff editable and all guest-facing text generated from the same function until the hotel confirms the reference point. |
| 21 | Room icon rendering | Replace guest-facing room, facility and amenity ligature icons with inline SVG components from `lucide-react`. | The Material Symbols font is subsetted to a small ASCII/glyph range and the room icons use ligature names such as `SQUARE_FOOT`; font/network/CSP restrictions can leave raw text. Inline SVG removes font dependencies and ligature substitution. |
| 22 | Board-rate breakdown and room starting prices | Keep `calculate_quote()` as the server pricing source for quotes and booking creation; store its lines with the booking and use the stored total for payment and confirmation. Render each board rate as one accommodation-and-board line, with extra guests separate. Calculate room-list starting prices from the same server rate data using the one-guest breakfast plan. | Seed data stores a room base plus a board supplement, but their sums match the confirmed one-guest BB/HB/FB table. Treating those fields as “room total” and “meals” separately creates a misleading breakdown; the room-list `from_price` also previously omitted the breakfast supplement. No seed prices were changed. |
| 23 | Room release and online availability | Release an allocated room at 16:00 on the day after scheduled checkout by default (`ROOM_RELEASE_TIME=16:00`, `ROOM_RELEASE_DAY_OFFSET=1`, `HOTEL_TIMEZONE=Africa/Nairobi`). Keep `ROOM_HOLD_BLOCKS_ONLINE_AVAILABILITY=true` as the safe default so held rooms are not sold online. | Confirm with the hotel whether losing the checkout date plus release date from online inventory is acceptable, or whether date-based sales may continue while staff allocate a different physically free room. |
| 24 | Checkout verification and late-stay holds | Do not automatically free an occupied room without a recorded checkout by default (`AUTO_RELEASE_WITHOUT_CHECKOUT=false`). Staff must record checkout, extend a hold with a reason and expected release time, or manually mark a ready room free. A missed checkout surfaces an alert; cancelled booking allocations are released immediately. No-show refunds continue to use the existing cancellation/refund policy. | Prevents a still-occupied room from being silently assigned. Confirm with the hotel whether automatic release without checkout may ever be enabled. |

## Phase 3 plan — hosted card checkout

Written before coding; fuller notes are in `docs/PHASE3-PLAN.md`.

- Reuse `transition()`, `complete_payment()`, `PaymentWebhookEvent` dedupe, the
  sanitized `PaymentEvent` security log, the provider registry, scoped DRF
  throttles, `request_provider_refund()` and the django-q2 scheduler.
- Add one isolated `providers/pesapal.py` adapter (token, IPN registration,
  submit order, transaction status, refund) selected by `CARD_GATEWAY=pesapal`;
  keep `stub` as the local/CI default and keep the production startup guard.
- IPN, 3DS return/cancel and the fallback job all use the **same** server-side
  verification path: re-query the gateway, then check order reference, amount and
  KES currency against the `Payment` row before `transition()` is allowed.
- IPN authentication uses a secret path segment/header plus HMAC-SHA256 with
  `hmac.compare_digest`. Rejections are generic; details go only to the audit log.
- New public endpoints use `Payment.public_id` (UUID) and existing guest contact
  verification or staff roles; no internal ids, room numbers or counts are exposed.
- Provider API refunds are opt-in with `CARD_REFUNDS_VIA_API=true`; otherwise the
  refund stays in the finance queue. Cancellation amounts are server-computed
  (free before 24 hours, 50% with communication inside 24 hours, no-show none).
- Ambiguity: the hotel has not supplied live Pesapal credentials, IPN id or a
  confirmed production domain. All configuration is env-only with placeholders;
  the IPN URL must be registered with the gateway before enabling card payments.
