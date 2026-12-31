# Lodestone sync Worker

This optional Cloudflare Worker fetches the public Lodestone class/job page and returns parsed job levels. The GitHub Pages app cannot fetch Lodestone directly because browsers block that cross-origin request. The Worker accepts a numeric character ID and a supported region code (`na`, `eu`, `fr`, `de`, or `jp`), then builds a fixed Lodestone URL; it does not accept arbitrary fetch URLs or require a Square Enix login.

## Deploy

1. Create/sign in to a Cloudflare account on the free Workers plan.
2. Install Node.js if needed, then open a terminal in this `worker` directory.
3. Run `npx wrangler deploy` and follow Wrangler’s Cloudflare authorization prompts.
4. Copy the deployed `https://<worker-name>.<account-subdomain>.workers.dev` URL.
5. In the job-card app, enter that URL under **Sync service URL**, keep or replace the Lodestone character link, then choose **Save on this browser** and **Refresh job levels**.

The Worker only allows browser requests from this GitHub Pages site and the documented local development origins. It caches Lodestone responses at the edge for up to one hour. The public character ID is sent to the Worker only when the player refreshes; the saved profile link and returned level data remain in that browser’s local storage.

## Test

From this directory, run `node --test test.mjs`. For local development, `npx wrangler dev` serves the Worker at `http://localhost:8787`; serve the app at `http://localhost:4173` to use the local CORS allowance.

Lodestone is not an official API and its page markup can change. If parsing stops working, the app reports the error and retains the last successfully saved levels. This sync refreshes character/job levels only; the rotation guides still need separate content updates for game patches.
