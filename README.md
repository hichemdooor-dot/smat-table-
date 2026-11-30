# SMART TABLE

Restaurant table ordering and kitchen-ready notification web app.

## Stack
- React + Vite
- Supabase Auth, Postgres and Realtime
- Cloudflare Pages deployment target

## Current foundation
- Staff sign-in through Supabase Auth
- Staff profile and role loading (owner/admin/waiter/kitchen)
- Restaurant-scoped order list
- Realtime refresh for orders and order items
- French, English and Arabic interface shell (Arabic RTL)
- Responsive layout for tablet and mobile

## Local setup
1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local`.
4. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` using the SMART TABLE Supabase project's URL and publishable key.
5. Run `npm run dev`.

## Cloudflare Pages
- Build command: `npm run build`
- Build output directory: `dist`
- Add the two Vite environment variables in the Pages project settings.

Never put a Supabase service-role key in frontend environment variables.

## Supabase
This app is designed for the separate `smart-table` project. Do not connect it to the forklift-management database.

## Not yet implemented
Customer QR session issuance, customer order placement, secure guest-facing Edge Functions, Web Push subscription delivery, menu/table management screens and complete kitchen item-status actions are subsequent phases. The current dashboard is the staff-authenticated foundation, not a finished production release.
