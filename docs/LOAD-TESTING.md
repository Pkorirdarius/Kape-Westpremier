# Staging load and resilience smoke test

The Locust scenario in `scripts/load/locustfile.py` exercises availability,
quotes, a small number of booking creations, and deliberately invalid
M-Pesa callbacks. It never submits a valid provider callback or moves real
money. Run it only against local development or an explicitly approved
staging environment.

Install Locust in an isolated environment, then run a small baseline:

```powershell
python -m pip install locust
$env:LOAD_TEST_ENV = "staging"
locust -f scripts/load/locustfile.py --host https://staging.example.test `
  --headless -u 3 -r 1 --run-time 2m --csv results/phase7-smoke
```

For local development, set `LOAD_TEST_ENV=local` and use `--host
http://127.0.0.1:8000`. The test refuses remote hosts unless the staging
environment flag is explicitly set, and refuses hostnames containing
`production`. Do not increase users or duration until the hotel approves an
inventory-safe staging dataset. Created bookings are sandbox holds and should
be expired/removed using the normal staging retention procedure.

## Provider timeout check

In staging, configure the sandbox adapter to time out (never the live provider)
and complete one booking attempt. Verify:

1. the server returns a pending/retryable payment outcome, not a success;
2. the booking remains held until its configured expiry;
3. the guest sees a clear waiting/retry message;
4. staff can see the pending payment and any review flag;
5. a late callback cannot confirm a mismatched or expired booking.

## Results record

Do not record estimates as results. Fill this table after running the test and
attach the Locust CSV/HTML report to the staging release evidence.

| Date / commit | Target / dataset | Users / duration | Availability p95 / failures | Quote p95 / failures | Booking p95 / failures | Invalid callback p95 / failures | Bottlenecks / action |
|---|---|---:|---|---|---|---|---|
| Not run in local CI; staging evidence required | | | | | | | |
