# ZarinPal online payments for KOJACHEE

## Implementation status

The online payment path is implemented as an optional checkout route alongside cash on delivery. The database creates the order and calculates its amount; the browser never supplies the amount used for the gateway request. Payment attempts and gateway authorities are stored in a server-only table. The callback verifies the authority with ZarinPal before changing an order to paid/confirmed and writing the financial ledger.

**Live payment activation is intentionally blocked until the merchant credentials and callback URL are configured.** Without the merchant ID, the payment Edge Function returns `ZARINPAL_NOT_CONFIGURED` before creating an order; cash on delivery remains available.

## Required Supabase Edge Function secrets

- `ZARINPAL_MERCHANT_ID`: merchant identifier from the ZarinPal merchant panel.
- `ZARINPAL_SANDBOX`: set to `true` for sandbox; change to `false` only after successful sandbox verification and production merchant activation.
- `ZARINPAL_CALLBACK_URL`: optional explicit callback URL. Default is `https://<project-ref>.supabase.co/functions/v1/zarinpal-callback`. Register the exact URL with the merchant panel.
- Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions. Do not copy the service-role key into the browser or repository.

Do not paste merchant credentials into ChatGPT or commit them to GitHub. Add them through Supabase → Edge Functions → Secrets.

## Flow

1. Checkout preserves cash on delivery and lets the customer select ZarinPal.
2. The authenticated Edge Function validates the user's Supabase session and calls `create_zarinpal_order_with_coupon`.
3. The database calculates price, coupon, shipping and stock reservation; the client-supplied amount is ignored.
4. A payment attempt is created in the server-only `payment_attempts` table.
5. The official `zarinpal-node-sdk` package requests a payment and returns an authority/redirect URL.
6. ZarinPal redirects to `zarinpal-callback`. The callback looks up the stored authority and calls the SDK verification API.
7. Only a successful verification (codes 100/101) can call `record_zarinpal_payment`; this updates the order to paid/confirmed and writes one financial transaction to the `درگاه زرین‌پال` account.
8. Failed gateway results cancel eligible pending orders and return reserved stock through the inventory movement ledger.

## Currency handling

KOJACHEE stores customer-facing prices in **Toman**. The SDK request/verification amount is sent in **Rial**, so the server multiplies the database-calculated Toman amount by 10. This conversion is server-side and covered by tests. Reconcile the displayed amount and ZarinPal merchant settlement statement before production activation.

## Expiry and cancellation safety

- An attempt that never receives a gateway authority (`requested`) is expired by a two-minute Supabase Cron job and its order stock reservation is released.
- A redirected attempt is not automatically cancelled merely because its callback is delayed; releasing stock while payment may be in flight could leave a customer charged with a cancelled order. It is finalized by the callback or requires reconciliation.
- Customers cannot use the ordinary pending-order cancellation path while a ZarinPal payment is in progress.
- Duplicate callbacks are idempotent and do not create duplicate financial transactions.

## Required acceptance tests before production

- Successful sandbox request → redirect → callback → verification → order paid/confirmed.
- Declined/cancelled payment releases stock exactly once.
- Duplicate callback does not duplicate financial ledger entries.
- Wrong amount, authority, user/order mapping, callback status or verification code cannot mark an order paid.
- Gateway timeout leaves the order in a reconciliation-safe state.
- Test both sandbox and production merchant credentials, then set `ZARINPAL_SANDBOX=false` only after merchant approval.

## SDK and API references

- Official Node SDK: https://www.npmjs.com/package/zarinpal-node-sdk
- Official SDK repository: https://github.com/ZarinPal/ZarinPal-node-SDK
- Official payment API docs: https://www.zarinpal.com/docs/

The SDK is imported only by Supabase Edge Functions; it is not included in the public Vite bundle.
