# TPB-Recipes
Recipe Web App for the TPB boiz

## TPB Recipes v1.0
A responsive, no-account collaborative cookbook for a trusted group. Anyone with the private invitation link can read, add, edit, comment, archive and restore recipes. The deployed database is shared by every device.

## Deploy to Cloudflare (one-time owner setup)
The existing D1 database `tpbrecipes` is already configured in `wrangler.jsonc` with binding `DB`. Do not create another database.

Connect this repository to Cloudflare Workers Builds. Select the main branch, use the repository root, and set the deploy command to `npx wrangler d1 migrations apply DB --remote && npx wrangler deploy` (the build token must have D1 edit permissions). If deploying from a terminal instead, use Node.js 22 or newer:

```sh
npm install
npx wrangler login
npm run db:remote
npm run deploy
```
Set the Worker runtime secret `COOKBOOK_KEY` in Cloudflare's dashboard or with `npx wrangler secret put COOKBOOK_KEY`. Generate a random 64-character key privately using a password manager or:
```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```
Never commit the production key. Open the deployed URL, enter the key once, and press **Share link**. Alternatively append `#key=YOUR_GENERATED_KEY` to the actual deployed URL. Send it only to trusted friends. The fragment is removed from the address bar after the browser stores it; the API checks the key on every request. Rotating the secret invalidates old invitations and saved keys.

Cloudflare docs: https://developers.cloudflare.com/workers/static-assets/ and https://developers.cloudflare.com/d1/get-started/ . The free plan is expected to be sufficient for a small text-only group; verify current quotas in the Cloudflare dashboard.

## Try it locally
Use Node 22+ and run `npm run preview` (no dependencies needed). Open the localhost URL and preview key printed by the terminal. This uses the real Worker logic with an in-memory Node SQLite adapter; data resets when stopped.

For actual Cloudflare local runtime:
```sh
npm install
npm run db:local
```
Create `.dev.vars` in this folder, with a local-only key such as `COOKBOOK_KEY=local-development-key-at-least-24-characters`. Run `npm run dev`, open the printed localhost URL and enter your local key. Never commit `.dev.vars` or a production key.

## What's included
- Browse/search/category filters, device-local favorites, shareable deep links.
- Create/edit structured ingredients and steps, quantities, servings, timings and attribution. Ingredient checkboxes, scaling (numbers and common fractions; ranges stay unchanged), larger cooking mode and optional screen wake lock.
- Three comment types: something to try, tested variation, general comment.
- Atomic version snapshots via SQLite triggers, optimistic concurrency checks, soft archive and restore. Restoring a snapshot creates a new version; comments stay attached.
- Prepared SQL, bounded request bodies, validation, HTML escaping, restrictive CSP, no indexing, same-origin checks and shared-key authorization.

## First-version limits
Plain HTML/CSS/ES modules. Ingredients and steps are ordered JSON arrays stored in D1; recipes, versions, and comments are separate tables. No uploaded photos, URL imports, grocery lists, threaded replies, verified identity or PWA installation yet. Names are self-reported, everyone with the shared key has the same permissions, and anyone who gets the key can forward it. No per-user moderation or API rate limiter is implemented. The most recent 100 revisions and 200 comments are displayed per recipe; older records are retained. No live Cloudflare deployment or browser end-to-end test has been performed here. Automated tests use real SQLite with a D1-compatible adapter. Run a smoke test after deploying.

## Tests and source layout
`npm test` runs authorization, validation, cross-origin checks, recipe lifecycle, comments, stale version rejection, archive/restore and security-header tests. Requires Node 22+.
- `public/`: frontend
- `src/worker.js`: Worker API and static hosting
- `migrations/`: SQL schema and revision triggers
- `tests/`: local adapter, tests and local preview server
- `wrangler.jsonc`: Cloudflare deployment settings
