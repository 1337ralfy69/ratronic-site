# ratronic.com

Static site, served by GitHub Pages at https://ratronic.com (CNAME file).

- `/` (`index.html`): coming-soon page.
- `/docs/` (`docs/index.html`): public documentation page, shareable before the shop opens: the wiring PDFs and the Android app (`docs/RatronicVanDisplay.apk`). To ship a new app build, replace the `.apk` with the same name and push.
- `/dev-test/` (`dev-test/index.html`): the full product page, not indexed by search engines. Shares `assets/` and `docs/` with the root; `dev-test/docs.html` just forwards to `/docs/`.

Deploy: push to `main`. In the repo settings, Pages -> Source: Deploy from branch `main`, folder `/ (root)`, custom domain `ratronic.com`, enforce HTTPS.

Stock: `dev-test/index.html` reads how many displays are on the shelf, shows the count, and disables the buy button at 0. The sensor module and the bundle are shown as "coming soon" and cannot be ordered: the worker keeps the bundle's Payment Link off until `BUNDLE_ON_SALE = "true"` in `worker/wrangler.toml`. Display buyers are promised a discount on the sensor module when it goes on sale (their emails are in the admin order list). The source is `assets/stock.json` (edit and push by hand) until the shop worker's address is set in `assets/shop.js`, then the worker's `/stock`.

## Shop worker (`worker/`)

A Cloudflare Worker, deployed separately from the site (GitHub Pages does not run it).

- `/admin`: password-protected page with the orders from Stripe (mark shipped, tracking note) and stock editing.
- `/webhook`: Stripe calls it on every paid checkout; stock goes down by itself.
- When something sells out, its Stripe Payment Link is switched off, and back on when restocked.

Deploy (needs Node 22+), from `worker/`:

1. `npx wrangler login`
2. `npx wrangler kv namespace create KV` and `npx wrangler d1 create ratronic-stats`, paste the two printed ids into `wrangler.toml`
3. `npx wrangler secret put ADMIN_PASSWORD` (long random password; any username at the login prompt)
4. `npx wrangler secret put STRIPE_SECRET_KEY`: a restricted key from Stripe (Developers -> API keys) with Checkout Sessions = Read and Payment Links = Write
5. `npx wrangler deploy`, note the `https://ratronic-shop.<name>.workers.dev` address
6. In Stripe (Developers -> Webhooks) add endpoint `<address>/webhook` with events `checkout.session.completed` and `checkout.session.async_payment_succeeded`, then `npx wrangler secret put STRIPE_WEBHOOK_SECRET` with its `whsec_...` signing secret
7. Open `<address>/admin`, set the stock, put `<address>` into `RATRONIC_SHOP` in `assets/shop.js`, and delete `assets/stock.json`

Visitor counts: every page loads `assets/shop.js` and reports a page view; the shop page also reports presses of the two buy buttons. The admin page shows them per day. No cookies and nothing stored about a visitor. Open the site once with `?notrack=1` in each of your own browsers so your visits are not counted.

The Payment Link URLs in `wrangler.toml` must match the buy buttons. Test links need a test-mode key and webhook; switch all three together when going live.

Buy buttons: the Stripe Payment Links are in `dev-test/index.html`. If a Payment Link redirects to `https://ratronic.com/?paid=1` after checkout, point it at `https://ratronic.com/dev-test/?paid=1` while the coming-soon page is live.
