# Hotel staff UAT

Run this checklist on **staging only**, with sandbox payments and named staff
accounts. Never enter live payment credentials or use a real guest's data.
Record the commit SHA, CI run, date, and tester before starting. Mark each step
pass or fail; attach evidence without guest contact details or payment secrets.

## Before testing

- [ ] Staging site, API, database, and qcluster worker are healthy.
- [ ] `/api/v1/health/` reports both `database: true` and `queue_worker: true`.
- [ ] Sandbox M-Pesa/card are enabled; bank transfer uses test account details.
- [ ] A front-desk account and a finance-authorized account are available.
- [ ] Email/SMS use a test sink; no real messages or money can be sent.
- [ ] English and Kiswahili pages load on desktop and a mobile viewport.

## Booking and payment scenarios

For each payment method, create a new test booking using a tester-owned email
and phone. Do not reuse a reference between scenarios.

| Pass / fail | Scenario | Expected result / evidence |
|---|---|---|
| [ ] Pass [ ] Fail | Search availability, choose dates and guests, and review the quote. | Availability and the itemized quote load; the total matches the server quote. |
| [ ] Pass [ ] Fail | Complete a booking with sandbox M-Pesa. | Guest sees pending status while awaiting the mocked provider; a successful callback advances it once, and the payment amount equals the booking total. |
| [ ] Pass [ ] Fail | Cancel the M-Pesa prompt or simulate a provider timeout. | Guest gets a clear retry/wait message; booking remains safely pending until its hold expires; staff can find it in the queue. |
| [ ] Pass [ ] Fail | Complete a sandbox card checkout and return; repeat with a cancelled card checkout. | Return status comes from the API; cancellation does not falsely confirm the booking or claim payment succeeded. |
| [ ] Pass [ ] Fail | Select bank transfer, then upload a test receipt. | Instructions and receipt are visible to the guest/staff; uploading proof does not itself mark money received. |
| [ ] Pass [ ] Fail | Finance verifies a test bank transfer against the booking reference and exact amount. | Correct evidence allows one confirmation; a wrong amount/reference is held for review and cannot confirm the booking. |
| [ ] Pass [ ] Fail | Reserve a gym day pass and complete its sandbox payment. | The pass status and QR appear only after server confirmation; the stored phone matches the payment phone. |

## Front-desk and finance scenarios

- [ ] Pass [ ] Fail — Create a booking and watch the staff queue. It appears with
  a timer based on its deadline.
- [ ] Pass [ ] Fail — Acknowledge a new-booking alert within 10 minutes. The
  queue records which staff member acknowledged it and when.
- [ ] Pass [ ] Fail — Preview a cancellation refund. The proposed amount follows
  the configured cancellation policy; do not send a real refund.
- [ ] Pass [ ] Fail — Submit a sandbox/manual refund with a reason. The reason
  is required, the audit event is present, and an unconfirmed provider result
  stays pending for finance review.
- [ ] Pass [ ] Fail — Open the end-of-shift report and compare totals against
  the test bookings/payments; export CSV and verify it contains no formula
  execution or unmasked guest phone numbers.
- [ ] Pass [ ] Fail — Open the monthly report and compare totals and provider
  grouping with the same test data.
- [ ] Pass [ ] Fail — Try finance actions using a front-desk-only account and
  try guest-data export without its role. Both requests are denied.

## Language and mobile checks

- [ ] Pass [ ] Fail — Repeat the guest booking and payment status checks in
  English and Kiswahili; no user-facing string is missing in either language.
- [ ] Pass [ ] Fail — Repeat availability, checkout, payment return, staff alert,
  and report screens at the supported mobile viewport; no horizontal overflow
  or blocked primary action.
- [ ] Pass [ ] Fail — Keyboard through checkout and the staff dialogs; focus
  remains visible and dialogs can be dismissed accessibly.

## Sign-off

| Role | Name | Decision | Date | Notes / evidence reference |
|---|---|---|---|---|
| Hotel owner / director | | [ ] Pass [ ] Fail | | |
| Front-desk lead | | [ ] Pass [ ] Fail | | |
| Finance lead | | [ ] Pass [ ] Fail | | |
| ICT / deployment owner | | [ ] Pass [ ] Fail | | |

Release decision: [ ] Go [ ] No-go  
Commit SHA: ____________________  CI run: ____________________
