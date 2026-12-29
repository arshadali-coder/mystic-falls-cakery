# Mystic Falls Cakery — Storefront (`user-frontend`)

Customer-facing React ordering app for Mystic Falls Cakery (Delta 1, Greater Noida).

See the root [README.md](../README.md) for full-stack architecture, Supabase migration, Google OAuth setup, Razorpay test/live configuration, and deployment instructions.

Customer pages use `/products/:id`, `/cart`, `/login`, `/account`, and `/checkout`. Configure the frontend host to serve `index.html` for these SPA routes so direct links and refresh work. Product selection is completed on the full product page; Add to Cart opens the cart. Checkout offers Google sign-in or guest checkout. Buy Now keeps its selection separate from the saved cart.

## Local Setup

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Fill in:
   - `REACT_APP_API_URL` (e.g. `http://localhost:5000`)
   - `REACT_APP_SUPABASE_URL`
   - `REACT_APP_SUPABASE_ANON_KEY`
   > Never place `SUPABASE_SERVICE_ROLE_KEY` or `RAZORPAY_KEY_SECRET` in `user-frontend/.env`.
3. Install dependencies and start:
   ```bash
   npm install --legacy-peer-deps
   npm start
   ```

## Scripts

- `npm start` — Start development server on `http://localhost:3000`
- `npm test` — Run React Testing Library tests
- `npm run build` — Verify catalog sync and build production bundle to `build/`
- `npm run catalog:sync` — Sync `src/data/storeData.json` to `../user-backend/catalog.json`
- `npm run catalog:check` — Fail if frontend and backend catalogs have drifted
