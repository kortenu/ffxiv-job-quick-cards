# Lodestone sync Worker

This optional Cloudflare Worker fetches the public Lodestone class/job page and returns parsed job levels. The GitHub Pages app cannot fetch Lodestone directly because browsers block that cross-origin request. The Worker accepts a numeric character ID and a supported region code (`na`, `eu`, `fr`, `de`, or `jp`), then builds a fixed Lodestone URL; it does not accept arbitrary fetch URLs or require a Square Enix login.

The Worker enforces a strict rolling limit of 24 refresh requests per Lodestone character and region in any 24-hour period, shared across callers. The 25th request receives HTTP 429 with a `Retry-After` value. Valid refresh attempts count even if Lodestone later fails. The limit is stored in a SQLite-backed Durable Object and does not rely on browser CORS or client-side state.

## Free deployment

Cloudflare documents SQLite-backed Durable Objects as available on Workers Free. Workers Free includes 100,000 Worker requests per day; Durable Objects Free also has a 100,000-request daily allowance. Do not upgrade to Workers Paid for this setup. Exceeding a free quota can make requests fail until the quota resets, but does not automatically turn the account into a paid plan.

1. Create/sign in to Cloudflare and stay on the Free plan.
2. Install Node.js LTS if needed.
3. In PowerShell, clone the public repo and enter the Worker folder:

   ```powershell
   git clone https://github.com/kortenu/ffxiv-job-quick-cards.git
   Set-Location .\ffxiv-job-quick-cards\worker
   ```

4. Deploy it:

   ```powershell
   npx wrangler deploy
   ```

5. Follow Wrangler’s browser authorization prompts, select your Cloudflare account, and use the free `workers.dev` subdomain. The first deployment creates the SQLite Durable Object needed for the daily limit.
6. The public job-card site uses the project’s shared Worker automatically, so visitors do not need to deploy or configure one. All callers share this Worker’s Free daily quotas and 24-refresh-per-character-and-region rolling limit. If you deploy a replacement, update `defaultWorkerUrl` in `index.html`. The endpoint must be included in the public page and is discoverable from its source and browser network traffic; it is not a secret.

The Worker requires an allowed `Origin` and applies an approximate 20-requests-per-minute limit per client IP and Cloudflare location before calling the Durable Object or Lodestone. Clients behind the same IP share that short-term limit, and distributed traffic or forged `Origin` headers can bypass these checks. A request still counts toward the Workers Free request quota when it reaches the Worker, so this is abuse mitigation, not complete DDoS protection. The strict rolling cap of 24 requests per character and region remains shared across callers in the Durable Object. Lodestone responses are cached at the edge for up to one hour; profile links and returned levels remain in each browser's local storage.

## Test

From this directory, run `node --test test.mjs`. For local development, `npx wrangler dev` serves the Worker at `http://localhost:8787`; serve the app at `http://localhost:4173` to use the local CORS allowance.

Lodestone is not an official API and its page markup can change. If parsing stops working, the app reports the error and retains the last successfully saved levels. This sync refreshes character/job levels only; the rotation guides still need separate content updates for game patches.
