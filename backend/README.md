# SLV backend (FastAPI)

REST API for **SLV and pro by Ramana** — Sri Lakshmi Venkateshwara Mobile Services Centre
(R.N.S. Colony, Near Bus Stop, Boduppal, Hyderabad). Catalogue, cart, orders, payments, road-distance
delivery quotes, repair bookings and the admin dashboard.

Stack: Python 3.11 · FastAPI · Pydantic 2 · SQLAlchemy 2 (sync) + psycopg 3 · Alembic · Neon PostgreSQL ·
PyJWT · google-auth · httpx · APScheduler · slowapi.

## Honesty rules built into the API

- No business detail, price, stock figure, rating or review is invented. Unknown store fields (hours,
  WhatsApp number, policies) are `null`/empty until an admin fills them in.
- Payments are never faked: without gateway keys the payment endpoints answer **503 "online payments
  not configured"**; an order only becomes *paid* after a verified signature / webhook, or after staff
  record cash received.
- Delivery charges are computed on the server from a **road** distance (never straight-line, never from
  the client). Without a working maps provider the quote says *unavailable* and offers store pickup.
- Devices discovered from the external catalogue are stored as `discovered` and are never public and
  never on sale until an admin approves them and enters the shop's own price and stock.
- Demo products are flagged `is_demo=true`, named "… Demo …" and can be removed in one click.

## Install

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate            # Windows   (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env            # then fill in DATABASE_URL and JWT_SECRET at minimum
```

## Database

```bash
alembic upgrade head              # create / upgrade the schema (37 tables)
python -m app.seed                # reference data: brands, categories, repair services, default settings (idempotent)
python -m app.seed_demo           # OPTIONAL clearly-labelled demo catalogue (is_demo=true)
python -m app.seed_demo --purge   # remove every demo product / combo / coupon
python -m app.seed_demo --reset   # purge + re-create the demo catalogue
```

New migration after changing a model: `alembic revision --autogenerate -m "what changed"` then
`alembic upgrade head`.

## Run

```bash
uvicorn app.main:app --reload --port 8000
```

- Swagger UI: http://localhost:8000/docs · OpenAPI JSON: http://localhost:8000/openapi.json
  (a static copy is saved as `backend/openapi.json`; regenerate it after API changes)
- Health check: `GET /api/health`
- Production: `uvicorn app.main:app --host 0.0.0.0 --port $PORT --workers 2` with `ENVIRONMENT=production`.
  With more than one worker (or on serverless), set `SCHEDULER_ENABLED=false` and let an external cron call
  `POST /api/cron/catalogue-sync` (daily) and `POST /api/cron/expire-orders` (every ~10 min) with
  `Authorization: Bearer <CRON_SECRET>`.

## Tests

```bash
pytest
```

The suite runs against the configured Postgres database but inside an isolated schema (`slv_test`) that is
created at the start of the run and dropped at the end — real tables are never touched. Maps, Razorpay
and the catalogue API are mocked. Against Neon the run takes a few minutes (network round-trips).

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `ENVIRONMENT` | yes | `development` or `production` (production disables dev login) |
| `DATABASE_URL` | yes | Neon PostgreSQL connection string (pooled endpoint is fine) |
| `JWT_SECRET` | yes | Secret used to sign session tokens |
| `JWT_EXPIRE_DAYS` | no (7) | Session lifetime |
| `CORS_ORIGINS` | yes | Comma-separated frontend origins allowed to call the API |
| `FRONTEND_URL` | no | Used in links inside notifications / emails |
| `PUBLIC_BASE_URL` | no | Public URL of this API (local upload links) |
| `GOOGLE_CLIENT_ID` | for Google sign-in | OAuth Web client ID; without it `/api/auth/verify` answers 503 |
| `ALLOW_DEV_LOGIN` | no (false) | `true` enables passwordless `/api/auth/dev-login` — **local development only**, ignored in production |
| `ADMIN_EMAILS` | recommended | Comma-separated Google accounts promoted to admin when they sign in |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | for online payments | Without them online payment is reported as not configured (COD / pay at store still work) |
| `RAZORPAY_WEBHOOK_SECRET` | for webhooks | Verifies `POST /api/payments/webhook` |
| `PENDING_PAYMENT_EXPIRY_MINUTES` | no (30) | Unpaid online orders are cancelled and their stock restored after this |
| `DELIVERY_PROVIDER` | yes | `google` (production), `osrm` (keyless public demo servers — **development only**) or `none` |
| `GOOGLE_MAPS_API_KEY` | for `google` | Server key with Routes API + Geocoding API |
| `OSRM_BASE_URL` / `NOMINATIM_BASE_URL` | no | Override the development routing / geocoding servers |
| `GSMARENA_API_BASE_URL` | no | Defaults to `https://api.api.sh` |
| `GSMARENA_API_KEY` | for device discovery | API.SH key (sent as `x-api-key`); without it the sync logs "not configured" and does nothing |
| `CATALOGUE_SYNC_ENABLED` | no (true) | Turns the daily in-process sync on/off |
| `CATALOGUE_SYNC_HOUR_UTC` | no (21) | Hour of the daily sync |
| `CATALOGUE_SYNC_MAX_DETAILS` | no (25) | Max device-detail calls (API credits) per run |
| `CRON_SECRET` | for `/api/cron/*` | Shared secret for external schedulers; endpoints answer 503 when unset |
| `CLOUDINARY_URL` | no | When set, uploads go to Cloudinary; otherwise to `backend/uploads/` served at `/uploads` |
| `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASSWORD` `SMTP_FROM` | no | Optional email copy of in-app notifications |
| `RATE_LIMIT_ENABLED` / `RATE_LIMIT_DEFAULT` | no | Per-IP rate limiting (default `240/minute`; stricter on auth and uploads) |
| `SCHEDULER_ENABLED` | no (true) | In-process APScheduler (daily sync + unpaid-order clean-up) |

Credentials live only in the environment. Nothing secret is returned by any endpoint; the only payment
value the frontend receives is the publishable Razorpay key id.

## How the main flows work

**Sign-in.** The frontend signs in with Google and posts the Google ID token to `POST /api/auth/verify`.
The API verifies it with Google's public keys, creates the customer on first login and returns its own JWT
(`Authorization: Bearer <token>` afterwards). There is no SMS OTP. A valid Indian 10-digit mobile number
must be saved (`PUT /api/customers/profile`) before an order or repair can be placed (409 otherwise).
Roles: `customer`, `staff` (orders, repairs, stock), `admin` (everything).

**Orders.** `POST /api/orders` takes only the fulfilment type (`delivery` | `store_pickup`), the address id,
the payment method (`online` | `cod`) and an optional idempotency key. Prices, discounts, delivery charge
and totals are recomputed on the server; inventory rows are locked (`SELECT … FOR UPDATE`), checked and
decremented in the same transaction, so two customers cannot buy the last unit. Stock is restored when an
order is cancelled, refunded with restock, or when an unpaid online order expires.

**Payments (Razorpay).** `POST /api/payments/create` creates the gateway order for the server-side amount;
the browser completes checkout; `POST /api/payments/verify` checks the HMAC signature *and* re-fetches the
payment from Razorpay (amount + status) before marking the order paid. `POST /api/payments/webhook` is
signature-verified and idempotent (event ids are remembered). Card / UPI details never touch this API.

**Delivery.** `POST /api/delivery/calculate` geocodes the address, asks the provider for the driving
distance from the shop and applies the admin-defined slabs (default 0–3 km ₹30, 3–5 km ₹50, 5–10 km ₹80).
Beyond the last slab the quote is `requires_manual_approval` and the order must be arranged with the shop.
The shop's coordinates are geocoded once from its address and cached as `origin_verified=false`; an admin
should confirm or correct them in `PUT /api/admin/settings` (`origin`).

**Device catalogue.** The API.SH GSMArena API (`/gsmarena/v1/latest`, `/phone`, `/search`) is used to
discover devices. Entries are de-duplicated on brand + normalised model, saved as `discovered` and shown
only in the admin review queue. Approve → public reference entry; "create product" → a shop product, which
still needs the shop's own price and stock before it can be sold. Third-party prices, lab scores and
images are not copied into the storefront.

**Repairs.** Customers book with brand, model, problem, optional photos (`POST /api/repairs/photos`) and a
preferred date. Staff move the ticket through booking received → device received → diagnosis → estimate
shared → (customer approves or declines) → repair in progress → completed → ready for pickup → delivered.

**Recharge.** `POST /api/recharge/enquiry` only records an enquiry for the shop to handle; nothing is charged.

## Endpoints

Auth column: `—` public · `user` signed-in customer · `staff` staff or admin · `admin` admin only.

### Store, catalogue and discovery

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | — | Health check |
| GET | `/api/store` | — | Shop details, delivery slabs, payment methods, policies, FAQs, feature flags |
| GET | `/api/brands`, `/api/brands/{slug}` | — | Brands with product counts |
| GET | `/api/categories?department=` | — | Categories with product counts |
| GET | `/api/service-categories` | — | Repair service types |
| GET | `/api/banners` | — | Active promotional banners |
| GET | `/api/products` | — | List / search / filter (`q`, `brand`, `category`, `department`, `min_price`, `max_price`, `in_stock`, `offers`, `featured`, `new_arrivals`, `sort`, `page`, `page_size`) |
| GET | `/api/products/compare?ids=` | — | Compare up to 4 products |
| GET | `/api/products/{slug-or-id}` | — | Product detail with variants, images, rating summary |
| GET / POST | `/api/products/{key}/reviews` | — / user | Reviews (posting needs a delivered order for that product) |
| GET | `/api/devices/latest`, `/search`, `/compare`, `/{id}` | — | Approved reference devices |
| GET | `/api/combos`, `/api/combos/{key}` | — | Combo offers |

### Account

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/verify` | — | Google ID token → session token |
| POST | `/api/auth/dev-login` | — | Development-only login (404 unless enabled) |
| GET | `/api/auth/me` | user | Current user |
| GET / PUT | `/api/customers/profile` | user | Profile (name, phone, marketing consent) |
| GET / POST | `/api/customers/addresses` | user | Address book |
| PUT / DELETE | `/api/customers/addresses/{id}` | user | Edit / remove address |
| POST | `/api/customers/addresses/{id}/default` | user | Set default address |
| GET / POST / DELETE | `/api/wishlist`, `/api/wishlist/items`, `/api/wishlist/items/{product_id}` | user | Wishlist |
| GET | `/api/notifications` | user | In-app notifications (+ `POST …/{id}/read`, `POST …/read-all`) |

### Cart, checkout, payments

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET / DELETE | `/api/cart` | user | Cart with server-side totals / empty it |
| POST | `/api/cart/items` | user | Add a variant |
| PUT / DELETE | `/api/cart/items/{item_id}` | user | Change quantity / remove |
| POST | `/api/cart/merge` | user | Merge a guest cart after sign-in |
| POST / DELETE | `/api/cart/coupon` | user | Apply / remove coupon |
| POST | `/api/coupons/validate` | user | Check a coupon against the current cart |
| POST | `/api/cart/combos/{combo_id}` | user | Add a combo to the cart |
| POST | `/api/delivery/calculate` | user | Road distance and delivery charge for an address |
| POST | `/api/orders/preview` | user | Checkout price breakdown |
| POST | `/api/orders` | user | Place the order |
| GET | `/api/orders`, `/api/orders/{id-or-number}` | user | Order history / detail |
| POST | `/api/orders/track` | — / user | Track (owner, or order number + phone). Body `{reference, phone}` so the phone number never appears in a URL |
| POST | `/api/orders/{key}/cancel` | user | Cancel before dispatch (stock restored) |
| GET | `/api/payments` | user | Payment history |
| POST | `/api/payments/create` | user | Create gateway order |
| POST | `/api/payments/verify` | user | Verify checkout signature |
| POST | `/api/payments/webhook` | Razorpay signature | Gateway webhook |

### Repairs and support

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/repairs/photos` | user | Upload problem photos |
| POST | `/api/repairs` | user | Book a repair |
| GET | `/api/repairs`, `/api/repairs/{id-or-ticket}` | user | My repairs / detail |
| POST | `/api/repairs/track` | — / user | Track a repair. Body `{reference, phone}` |
| POST | `/api/repairs/{key}/estimate-response` | user | Approve / decline the estimate |
| POST | `/api/repairs/{key}/cancel` | user | Cancel a booking |
| POST | `/api/enquiries`, `/api/feedback`, `/api/recharge/enquiry` | — / user | Contact, feedback, recharge enquiry |

### Admin

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/admin/dashboard` | staff | Sales, orders, low stock, repairs, top products |
| GET | `/api/admin/reports/revenue` | admin | Revenue by day / month |
| GET | `/api/admin/inventory/low-stock` | staff | Low and out-of-stock variants |
| GET / POST | `/api/admin/products` | staff / admin | List / create products |
| GET / PUT / DELETE | `/api/admin/products/{id}` | staff / admin | Detail / edit / archive |
| POST | `/api/admin/products/{id}/variants` | admin | Add a variant |
| PUT / DELETE | `/api/admin/variants/{id}` | admin | Edit / deactivate variant |
| PUT | `/api/admin/variants/{id}/inventory` | staff | Set or adjust stock |
| POST | `/api/admin/uploads`, `/api/admin/products/{id}/images`, `…/images/url` | admin | Upload / attach images |
| PUT / DELETE | `/api/admin/images/{id}` | admin | Edit / remove image |
| POST / PUT / DELETE | `/api/admin/brands`, `/api/admin/categories`, `/api/admin/service-categories` | admin | Reference data |
| GET | `/api/admin/orders`, `/api/admin/orders/{key}` | staff | Orders |
| PUT | `/api/admin/orders/{key}/status` | staff | Advance / cancel an order |
| PUT | `/api/admin/orders/{key}/delivery` | staff | Assign delivery, update progress |
| POST | `/api/admin/orders/{key}/confirm-payment` | staff | Record cash received |
| POST | `/api/admin/orders/{key}/refund` | admin | Refund |
| GET / PUT | `/api/admin/repairs`, `/api/admin/repairs/{key}` | staff | Repairs: status, technician, estimate, charge |
| GET | `/api/admin/technicians` | staff | Assignable staff |
| GET | `/api/admin/catalogue/devices`, `…/{id}` | admin | Discovered-device review queue |
| POST | `/api/admin/catalogue/devices/{id}/approve` · `/reject` · `/hold` · `/create-product` | admin | Review actions |
| POST | `/api/admin/catalogue/sync` | admin | Run the sync now |
| GET | `/api/admin/catalogue/logs` | admin | Sync history |
| GET / POST | `/api/admin/catalogue/source/search`, `…/source/import` | admin | Look up and import one device |
| CRUD | `/api/admin/combos`, `/api/admin/coupons`, `/api/admin/banners` | admin | Offers |
| POST | `/api/admin/offers/broadcast` | admin | Notify opted-in customers about an offer |
| GET / PUT | `/api/admin/reviews`, `/api/admin/reviews/{id}` | admin | Review moderation |
| GET | `/api/admin/customers`, `/api/admin/users` | admin | Customers / all accounts |
| PUT | `/api/admin/users/{id}/role` | admin | Grant or revoke staff / admin |
| GET / PUT | `/api/admin/enquiries`, `/api/admin/enquiries/{id}` | staff | Enquiries and feedback |
| GET / PUT | `/api/admin/settings` | admin | Store info, delivery slabs, COD toggle, policies, FAQs, shop origin |
| POST | `/api/admin/settings/origin/geocode` | admin | Re-geocode the shop address |
| GET | `/api/admin/audit-logs` | admin | Audit trail of every admin / staff change |
| DELETE | `/api/admin/demo-data` | admin | Remove all demo products, combos and coupons |

### Scheduler hooks

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET / POST | `/api/cron/catalogue-sync` | `Bearer CRON_SECRET` | Daily device discovery |
| GET / POST | `/api/cron/expire-orders` | `Bearer CRON_SECRET` | Cancel unpaid online orders, restore stock |

Exact request / response schemas are in `/docs` and `openapi.json`.

## Project layout

```
app/main.py            FastAPI app, CORS, rate limiting, scheduler, routers
app/core/              settings, database session, JWT / Google verification, dependencies
app/models/            SQLAlchemy models (37 tables)
app/schemas/           Pydantic request / response models
app/api/routes/        public + customer endpoints;  admin/  staff + admin endpoints
app/services/          cart, orders, payments, delivery, catalogue sync, storage, notifications, audit
app/seed.py            reference data            app/seed_demo.py   demo catalogue
alembic/               migrations                tests/             pytest suite
```

## Before going live

- `ENVIRONMENT=production`, `ALLOW_DEV_LOGIN=false`, strong `JWT_SECRET`, real `CORS_ORIGINS`.
- `DELIVERY_PROVIDER=google` with a restricted server key; then confirm the shop's map position in admin settings.
- Razorpay live keys + webhook secret; point the webhook at `/api/payments/webhook`
  (events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`).
- `CLOUDINARY_URL` (or another persistent store) — local `uploads/` does not survive most hosts' redeploys.
- Fill in opening hours, WhatsApp number and policies in admin settings; remove the demo catalogue.
