# Queue and ledger load checks

`load/k6/queue-ledger.js` measures authenticated read paths using a synthetic patient session. It does not create payments, hold funds, or join a live consultation.

```sh
BASE_URL=https://staging.example.invalid \
SESSION_COOKIE='oda_access=<synthetic-staging-session>' \
k6 run load/k6/queue-ledger.js
```

Pass criteria are encoded in the script: request failure rate below 1%, p95 under 500 ms for both `/ledger/wallet` and `/queue/mine`, with two virtual users for 30 seconds by default. Override `VUS`/`DURATION` only in an approved staging window. Staging must set shared Redis rate limits high enough for the declared run while retaining a finite limit. Record environment size, test date, k6 output, and operator in the go-live evidence. No k6 binary or staging credentials are available in this checkout, so no load result is claimed.
