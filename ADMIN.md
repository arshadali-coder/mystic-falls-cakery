# Mystic Falls Cakery admin

The canonical management portal is **http://localhost:3000/admin**. The storefront and admin use the same frontend build; `/admin/products`, `/admin/orders`, and the other admin paths also support direct loading.

## Local access

Run `node scripts/setup-local-admin.js` once from the repository root. It creates a random owner password, writes only its scrypt hash to `user-backend/.env`, and saves the login details in `.local-admin-access.txt`. Both files are ignored by Git. Running the setup again preserves existing credentials.

Start the API with `npm start --prefix user-backend` and the website with `npm start --prefix user-frontend`. This workspace uses API port 5001 because macOS occupies port 5000. The setup binds the API to `127.0.0.1`.

Local login requires a real password, accepts only direct loopback connections, expires after eight hours, and is always disabled when `NODE_ENV=production`. Restarting the API invalidates local sessions. There is no default password or authentication bypass.

## Management sections

- **Overview:** current product counts, loaded orders, fulfilment pipeline, customers and paid/delivered revenue.
- **Products:** create, edit, duplicate, publish, mark unavailable, draft or archive; photos, descriptions, prices, tags, categories, nested sizes/flavours and add-on assignments.
- **Categories:** create/edit, image, display order and visibility. Reassign or archive products before archiving their category.
- **Add-ons & variants:** shared add-on groups with prices and selection limits. Nested product variants are edited inside each product.
- **Orders:** customer and delivery details, messages, item/variant/add-on breakdown, totals and valid fulfilment transitions. Payment status is not manually editable.
- **Customers:** a directory derived from the loaded order history.
- **Website & banners:** editable hero or original artwork, hero photo and copy, announcement, collection selection, featured products, section headings, section visibility and celebration callout.
- **Store details:** bakery identity, logo, address, contact/social links and opening hours.
- **Delivery & payments:** minimum order, fees/free-delivery threshold, nearby areas, pause orders and payment-method switches. Online payment requires actual Razorpay credentials.
- **Connections & access:** integration readiness and the server-configured Google allowlist. Provider secrets never enter the browser.
- **Activity & backup:** last 200 catalog/settings edits and a downloadable catalog/settings backup.

## Storage and storefront updates

Runtime edits are saved atomically to `user-backend/.data/storefront.json`. The original checked-in catalog files are **seed/fallback data**, so the existing catalog sync command does not erase admin changes. Each save checks the expected revision to reject stale updates.

Uploads are restricted to PNG, JPEG and WebP, at most 4 MB, with type/signature checks and generated filenames. They live in `.data/uploads/`. Uploaded files are public product/branding images; do not upload private documents.

With local owner mode enabled and no Supabase connection, orders persist in `.data/orders.json`. With Supabase configured, the existing Supabase order store is used instead. Local order storage is intended for local development, not a replacement for the production order database. The dashboard labels its storage mode.

The storefront refreshes its public catalog on page focus and every 30 seconds. Hidden/draft/archived products are omitted. Prices and delivery settings are validated again on the backend. A configured original banner contains printed artwork; use the editable hero layout when changing its text or photo.

Back up the **entire data directory** to preserve images and local orders. The downloadable JSON contains only catalog, website settings and edit history. File-backed CMS storage supports one backend instance; use a persistent volume and regular backups. Multi-replica deployment requires replacing the file store with shared transactional storage.

## Production

1. Configure Supabase, run the existing order migration and enable Google authentication. Add the site's `/admin` URL to permitted auth redirects.
2. Set `ADMIN_EMAILS` to verified staff email addresses, and configure the frontend Supabase public URL/key. Local owner login is disabled in production.
3. Keep the service-role key and Razorpay secrets exclusively in backend environment variables. Configure CORS for the deployed site and API origins.
4. Set `DATA_DIR` to a persistent server volume. Do not use an ephemeral deployment filesystem for CMS edits/media.
5. Build `user-frontend` and serve its SPA with an `index.html` fallback for `/admin` and `/admin/*`. Set `REACT_APP_API_URL` at build time.

Supabase order views currently load the latest 250 orders, so dashboard/customer summaries are explicitly based on that loaded set. No live Google or payment provider was connected or tested during local setup.

## Verification

- `npm test --prefix user-backend` — pricing, auth/authorization, persistence, CMS CRUD, concurrency, delivery, media validation and fulfilment tests.
- `CI=true npm test --prefix user-frontend -- --watchAll=false --runInBand` — storefront, checkout and admin login/product-form tests.
- `GENERATE_SOURCEMAP=false npm run build --prefix user-frontend` — production build.
