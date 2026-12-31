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
6. The public job-card site uses the project’s shared Worker by default, so visitors do not need to deploy one or enter a URL. This repository’s default is `https://ffxiv-job-quick-cards-lodestone.ffxiv-job-quick-cards.workers.dev`; if you deploy a replacement for the public site, update the default URL in `index.html`. All callers share this Worker’s Free daily quotas and 24-refresh-per-character-and-region rolling limit. Players can enter their own Worker URL or leave the field blank and save to disable sync.

The Worker only allows browser requests from this GitHub Pages site and the documented local development origins. It caches Lodestone responses at the edge for up to one hour. The public character ID is sent to the Worker only when the player refreshes; the saved profile link and returned level data remain in that browser’s local storage. The rate limit is per character and region, not per IP; it prevents repeated refreshes of one profile but is not a global cap across every possible character ID.

## Test

From this directory, run `node --test test.mjs`. For local development, `npx wrangler dev` serves the Worker at `http://localhost:8787`; serve the app at `http://localhost:4173` to use the local CORS allowance.

Lodestone is not an official API and its page markup can change. If parsing stops working, the app reports the error and retains the last successfully saved levels. This sync refreshes character/job levels only; the rotation guides still need separate content updates for game patches.
