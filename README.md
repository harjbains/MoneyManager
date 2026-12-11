# MoneyManager

Mobile-first money app for Uber, four rental properties and a private pension: monthly cashflow, quick entry, tax set-aside and Uber weekly records. Supabase (login only), hosted on Cloudflare Pages.

## Run locally
    cp .env.example .env.local
    npm install
    npm run dev
    npm test

## Deploy (Cloudflare Pages)
Connect this repo. Build command `npm run build`, output directory `dist`. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (the publishable key; it is safe in the browser because every table requires a signed-in owner).

## Data
Tables `fin_*` in the tax-engine Supabase project. Row security: owner only. No anonymous access.

## Tax rules
`src/tax.ts`, England 2026-27: allowance 12,570; 20/40/45%; Class 4 at 6% and 2%; mileage 55p first 10,000 then 25p (35p from 6 Apr 2027, update when the year rolls); mortgage interest as a 20% credit; pension tax already deducted credited; cash basis for property. An estimate, not advice.
