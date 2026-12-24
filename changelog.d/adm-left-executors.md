### Security: payment, refund, price and ban helpers are no longer browser-callable

Six helpers that only server code runs (approve a payment, the large refund, a price change, a receiving-account change, the fraud ban, a supplier comp) were exported from "use server" files, which makes each one an action a browser can call. They moved, word for word, to `server-only` modules beside their action files. The checks before them, who may do what, and every amount are unchanged. Six server actions fewer. Guard: `app/admin/an-executor-is-not-a-door.test.ts`.

SPEC IMPACT: None.
