# Mystic Falls Cakery — Full-Stack Ordering Platform

Production-ready ordering system for **Mystic Falls Cakery** (Delta 1, Greater Noida) with:

- **`user-frontend/`** — React storefront with responsive live search, categories, nested product/variant customization, add-ons, optional Google Sign-In (Supabase Auth), guest checkout, Cash on Delivery (COD), and Razorpay Standard Checkout (INR).
- **`user-backend/`** — Node.js + Express API with server-authoritative catalog pricing, Zod input validation, Supabase Postgres persistence, Razorpay order creation, HMAC signature verification, idempotent webhooks, rate limiting, CORS, and backend-enforced admin allowlist.
- **`admin-panel/`** — Separate React (Vite) staff fulfillment dashboard with Google Sign-In, backend allowlist enforcement, order details, and valid fulfillment status transitions.
- **`supabase/migrations/001_create_orders.sql`** — Postgres schema with constraints, indexes, `updated_at` trigger, and Row Level Security (RLS).
- **`scripts/sync-catalog.js`** — Validation and sync script ensuring `user-frontend/src/data/storeData.json` and `user-backend/catalog.json` never silently drift.

> **Important status note:** Placeholder values in `.env.example` allow local builds and automated tests to run cleanly, but **live Google OAuth, Supabase persistence, and Razorpay payments have not been tested against live provider accounts** until you configure real credentials and dashboard settings below.

---

## Architecture & Security Principles

- **Server-authoritative pricing:** The storefront sends only `itemId`, `qty`, `selectedVariants` (groupId → optionId), `addons` (`groupId` + `id`), and optional `note`. `user-backend/src/catalog.js` recalculates every unit price, add-on, subtotal, minimum order check (`₹50`), and delivery fee (`₹39`, free at `₹499+`) strictly from `user-backend/catalog.json`.
- **No secrets in browser code:** Only `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and the backend API URL are configured in `user-frontend` and `admin-panel`. `SUPABASE_SERVICE_ROLE_KEY`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` stay strictly on `user-backend`.
- **Row Level Security (RLS):** Client roles (`anon`, `authenticated`) cannot insert, update, or delete orders directly. Authenticated customers can only `SELECT` their own orders (`auth.uid() = user_id`). All mutations happen via the backend using the service-role key.
- **Payment verification & idempotency:** Online orders start as `payment_status = 'pending'` / `order_status = 'pending_payment'`. Orders move to `paid` / `placed` only after HMAC-SHA256 verification of the Razorpay checkout signature or a verified Razorpay webhook. Duplicate webhook events are deduplicated in `public.webhook_events`, and late `payment.failed` events never overwrite an already-paid order.
- **Cart preservation:** The storefront clears the cart **only** after COD order creation succeeds or Razorpay payment verification succeeds on the backend.
- **Admin access control:** `/api/admin/*` verifies the Supabase JWT, checks that the email is verified, and checks membership in `ADMIN_EMAILS` on the backend.

---

## Catalog Sync

The source catalog lives at `user-frontend/src/data/storeData.json`. The backend reads `user-backend/catalog.json`.

- Validate and sync after editing menu data:
  ```bash
  node scripts/sync-catalog.js
  ```
- Verify zero drift (runs automatically on backend `prestart`/`pretest` and storefront `prebuild`):
  ```bash
  node scripts/sync-catalog.js --check
  ```

---

## Backend API Endpoints

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Service health and integration readiness flags (never exposes secrets). |
| `GET` | `/api/catalog` | Public | Authoritative catalog and server delivery fee rules. |
| `POST` | `/api/orders` | Optional Bearer JWT | Create order (guest or authenticated). Supports `paymentMethod: "cod"` or `"online"`. For `"online"`, creates and returns a Razorpay order ID. |
| `POST` | `/api/payments/verify` | Optional Bearer JWT | Verify Razorpay HMAC signature (`order_id\|payment_id`) and mark order paid/placed. |
| `POST` | `/api/webhooks/razorpay` | Razorpay HMAC header | Raw-body verified, idempotent webhook handler for `payment.captured`, `order.paid`, and `payment.failed`. |
| `GET` | `/api/orders/me` | Required Bearer JWT | List orders belonging to the signed-in customer. |
| `GET` | `/api/admin/orders` | Admin Allowlist JWT | List all orders (supports `?status=` and `?search=`). |
| `PATCH` | `/api/admin/orders/:id/status` | Admin Allowlist JWT | Update order status enforcing valid transitions (`placed → confirmed → preparing → out_for_delivery → delivered`, or `cancelled`). |

---

## Environment Setup

Copy each `.env.example` to `.env` (real `.env*` files are git-ignored):

1. **`user-backend/.env`** (from `user-backend/.env.example`):
   - `PORT=5000`
   - `CORS_ORIGINS=http://localhost:3000,http://localhost:3001`
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
   - `ADMIN_EMAILS=owner@yourdomain.com,staff@yourdomain.com`
   - `DELIVERY_FEE_INR=39`, `FREE_DELIVERY_THRESHOLD_INR=499`

2. **`user-frontend/.env`** (from `user-frontend/.env.example`):
   - `REACT_APP_API_URL=http://localhost:5000`
   - `REACT_APP_SUPABASE_URL`
   - `REACT_APP_SUPABASE_ANON_KEY`

3. **`admin-panel/.env`** (from `admin-panel/.env.example`):
   - `VITE_API_URL=http://localhost:5000`
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

---

## Provider Dashboard Setup (Required Before Live Use)

### 1. Supabase Postgres Migration
1. Create a Supabase project.
2. Open **SQL Editor** and run `supabase/migrations/001_create_orders.sql`.
3. Copy Project URL, `anon` public key, and `service_role` secret key from **Project Settings → API** into the respective `.env` files.

### 2. Google OAuth (Supabase Auth)
1. In **Google Cloud Console**, create an OAuth 2.0 Web Client.
2. Add your Supabase callback URL (`https://<your-project-ref>.supabase.co/auth/v1/callback`) to **Authorized redirect URIs**.
3. In **Supabase Dashboard → Authentication → Providers → Google**, enable Google and paste the Client ID and Client Secret.
4. In **Supabase Dashboard → Authentication → URL Configuration**, add:
   - Storefront URL: `http://localhost:3000` (and your production storefront URL)
   - Customer login callback: `http://localhost:3000/login` (and your production storefront `/login` URL). The application restores the cart or checkout destination after Google sign-in.
   - Admin Panel URL: `http://localhost:3001` (and your production admin URL)
5. Add staff Google email addresses to `ADMIN_EMAILS` in `user-backend/.env`. (Emails ending in `@example.com` are ignored unless `ALLOW_EXAMPLE_ADMIN_EMAILS=true`.)

### 3. Razorpay Test & Live Setup
1. **Test mode first:** In **Razorpay Dashboard → Account & Settings → API Keys**, generate **Test Mode** keys (`rzp_test_...`) and set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `user-backend/.env`.
2. **Webhook setup:** In **Razorpay Dashboard → Webhooks**, add:
   - URL: `https://<your-backend-domain>/api/webhooks/razorpay`
   - Events: `payment.captured`, `order.paid`, `payment.failed`
   - Secret: generate a strong secret and set it as `RAZORPAY_WEBHOOK_SECRET` in `user-backend/.env`.
   - For local webhook testing, expose port `5000` via a tunnel (e.g., ngrok or Cloudflare Tunnel) and point a test webhook to it.
3. **Go live:** After verifying test transactions and webhook delivery end-to-end, generate **Live Mode** keys (`rzp_live_...`), configure a Live Mode webhook, and update the backend environment variables.

---

## Local Development

Run each service in a separate terminal:

```bash
# Terminal 1 - Backend API (http://localhost:5000)
cd user-backend
npm install
npm run dev

# Terminal 2 - Customer Storefront (http://localhost:3000)
cd user-frontend
npm install --legacy-peer-deps
npm start

# Terminal 3 - Staff Admin Panel (http://localhost:3001)
cd admin-panel
npm install
npm run dev
```

---

## Tests & Production Builds

```bash
# Sync check
node scripts/sync-catalog.js --check

# Backend tests (pricing validation, orders, signature verify, webhooks, RBAC)
cd user-backend && npm test

# Storefront tests & production build
cd user-frontend && npm test -- --watchAll=false && npm run build

# Admin panel tests & production build
cd admin-panel && npm test && npm run build
```

---

## Deployment Notes

- **Backend (`user-backend`):** Deploy to a Node.js host (Render, Railway, Fly.io, Cloud Run, etc.) with `npm start`. Set all backend env vars in the host dashboard, include both deployed frontend origins in `CORS_ORIGINS`, and ensure the webhook endpoint URL is HTTPS and accessible without redirects.
- **Storefront (`user-frontend`):** Deploy static `build/` to Vercel, Netlify, or Cloudflare Pages. Configure `REACT_APP_API_URL`, `REACT_APP_SUPABASE_URL`, and `REACT_APP_SUPABASE_ANON_KEY`.
- **Admin Panel (`admin-panel`):** Deploy static `dist/` to a separate site/subdomain (e.g., `admin.yourdomain.com`). Configure `VITE_API_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.
- Add both deployed URLs to Supabase Auth redirect URLs and backend `CORS_ORIGINS`.
