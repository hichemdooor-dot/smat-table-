# SMART TABLE

A multilingual, table-based restaurant ordering and kitchen workflow web app.

## Product design references
The workflow borrows proven patterns from Toast QR ordering, Lightspeed Kitchen Display and Square KDS:
- A unique QR code for each dining table.
- A concise, mobile-first guest menu and order basket.
- Kitchen tickets with individual item status progression.
- Clear ready / collected states and a live order queue.

SMART TABLE intentionally focuses on dine-in ordering and pickup notification. It is not a payment terminal, table reservation system or delivery marketplace.

## Current stack
- React 19.3 + Vite 8
- Supabase Auth, Postgres, RLS, Edge Functions and Realtime
- Automated GitHub Pages deployment from `main` (Cloudflare Pages remains an alternative host)
- PWA manifest + service worker shell
- QR generation with qrcode.react

## Implemented workflows

### Guest
- Scan a table QR code and open the correct table menu.
- French, English and Arabic with right-to-left layout for Arabic.
- Browse categories, search items, adjust quantities and submit an order.
- Add an optional kitchen note.
- See table orders and each dish's preparation/ready status.
- Receive in-page alerts and vibration (where supported).
- Opt in to background Web Push notifications through the service worker; the private VAPID key is generated server-side and stored in Supabase Vault.

### Waiter
- Sign in with Supabase Auth.
- Select an active table, add available menu items and quantities.
- Submit orders through a database RPC that reads prices from the database and creates the ticket + items atomically.
- See live order status and mark ready items as collected.

### Kitchen and service
- Separate kitchen role view with a live ticket queue, item-level status and elapsed order age.
- Filter kitchen work by all, new, preparing and ready.
- Move individual items from new to preparing to ready.
- Owner/admin can open a dedicated kitchen queue and a service queue containing ready items.
- Search orders by order number, table number or dish, and print an individual order ticket.

### Owner / admin
- Dark responsive dashboard with order-value summaries, a seven-day chart, active orders and popular dishes.
- Order-value metrics exclude cancelled orders and cancelled line items; they are not payment/collected-revenue reports.
- Manage staff, tables, categories, menu items, multilingual dish descriptions and menu photos.
- Edit tables, categories, dishes and staff using in-page forms rather than browser prompts.
- View order-value analytics and print table QR posters.
- Bar/drinks routing and network printer integration are shown as unavailable until the restaurant configures those workflows.

### Owner / admin
- Responsive dark dashboard with seven-day order-value chart, active orders, popular dishes and operational shortcuts.
- View order-value analytics. These figures are calculated from order records and are not confirmed collected payments.
- Manage active dining tables and capacities; generate, print and copy table-specific QR links.
- Add, edit and delete multilingual categories and menu items with DZD prices and dish descriptions.
- Upload, replace and remove dish photos; toggle item availability.
- Manage staff accounts, roles and active status through protected staff administration.
- Search active orders, open kitchen/service queues and print individual order tickets.
- Kitchen and service views are separate. Bar routing and network printer actions remain disabled until their integrations are configured.

## Supabase project
This repository is intended for the separate SMART TABLE Supabase project:
- Project ref: `shdupwsntbqgkbrwxrpu`
- Region: `eu-west-1`

Never connect this app to the forklift-management Supabase project.
Never place a Supabase service-role or secret key in Vite environment variables or client-side code.

## Local development
1. Use Node.js 22.12 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the project's publishable key).
5. Run `npm run dev`.

## Hosting and deployment
- The repository currently uses the GitHub Pages workflow at `.github/workflows/deploy-pages.yml` on pushes to `main`.
- Vite uses the `/smat-table-/` base path for the GitHub Pages project site.
- The workflow builds `dist` with the Supabase project URL and publishable browser key, uploads the Pages artifact and deploys it.
- For an alternate Cloudflare Pages deployment, configure the Vite base path for the chosen domain and set `VITE_SUPABASE_URL` plus `VITE_SUPABASE_ANON_KEY` in Cloudflare Pages environment settings.

## Database and Edge Function
- All seven applied database migrations are tracked under `supabase/migrations`, including the Phase 1 foundation and policy/FK fixes.
- The Phase 2 transactional order workflow and indexes are recorded under `supabase/migrations`.
- The guest API source is `supabase/functions/guest-api/index.ts`.
- The owner/admin staff API source is `supabase/functions/staff-admin/index.ts`.
- The background push sender is `supabase/functions/push-dispatch/index.ts`; Postgres dispatches notification inserts through pg_net.
- All three Edge Functions (`guest-api`, `staff-admin`, `push-dispatch`) are deployed and active in the SMART TABLE Supabase project.
- `supabase/config.toml` preserves per-function JWT verification: guest API and push dispatch validate their own tokens/secrets; staff administration requires Supabase Auth JWT.
- Guest sessions are random tokens; only SHA-256 hashes are stored in the database.
- Guest menu/order/state access goes through the Edge Function; guest tables are not exposed directly to anonymous clients.

The Phase 3 shared-table notification trigger and migration are in `supabase/migrations`. The live database has the corresponding migration applied.

## Production checklist
- Confirm GitHub Pages is enabled for the repository and the latest `main` deployment workflow completed successfully.
- Set Supabase Auth Site URL and allowed redirect URLs to the deployed domain.
- Configure a real SMTP provider for staff invitations and account recovery.
- Enable Supabase leaked-password protection in Auth security settings.
- Add the restaurant's real tables, categories and menu items in the owner dashboard.
- Test QR ordering and background push delivery on at least two real phones and a kitchen tablet before live service.

## Not yet production-complete
- Cloudflare Pages is not connected; the repository's current automated host is GitHub Pages.
- **Push opt-in:** customers must tap the notification control and allow notifications. Background delivery depends on browser/device support and network availability; the order page also polls for live updates while open.
- **Staff invitations:** owner/admin invitations and role/active-state management are implemented through a protected Edge Function. Configure custom SMTP and Auth redirect URLs before inviting real staff.
- **Operational controls:** ticket recall/history, kitchen-to-bar department routing, network/thermal printer integrations, menu modifiers and optional payment/POS integrations remain future enhancements. Bar and printer navigation is intentionally disabled until those integrations are implemented. Table activation/deactivation, category editing/deletion, dish descriptions/photos, staff administration and order-ticket printing are implemented.
- **Validation:** complete an end-to-end live test with real table QR codes, staff accounts, menu records, multiple customer phones, and a full new → preparing → ready → collected cycle before using it for service.

## Security notes
- Publishable key only in the browser.
- `guest_sessions` and `device_subscriptions` intentionally have no `anon`/`authenticated` RLS policies; the server-side Edge Functions access them with service credentials.
- Guest API uses server-side service credentials.
- Guest QR sessions expire after 12 hours and have a per-table start rate limit.
- RLS is enabled across the public application tables.
