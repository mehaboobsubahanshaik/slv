# SLV and pro by Ramana

3D e-commerce and mobile-services platform for **Sri Lakshmi Venkateshwara Mobile Services Centre**
(R.N.S. Colony, Near Bus Stop, Boduppal, Hyderabad, Telangana — 7893246940 / 7075945454).

- **`frontend/`** — Next.js (App Router) + React + TypeScript + Tailwind, Three.js / React Three Fiber / Drei,
  GSAP, Framer Motion, Zustand, Auth.js (Google sign-in).
- **`backend/`** — Python FastAPI + Pydantic + SQLAlchemy + Alembic on Neon PostgreSQL. All business rules
  (prices, stock, delivery charges, payment verification, roles) live here, never in the browser.
- **`assets/shop/`** — the original promo artwork, visiting card and shop photos supplied by the shop.

The backend has its own detailed guide: [backend/README.md](backend/README.md).

---

## What is in the box

**3D experience**
- Home: logo entrance → the brand ambassador with both hands spread presenting all 14 brand tiles, with a
  3D portal and corridor behind him. Scroll pushes the camera in; **ENTER SHOWROOM** flies through the portal.
- `/showroom`: a navigable virtual showroom with five departments — Mobile World (14 brand kiosks),
  Accessories World (11 shelf categories), Gadget World (11 kiosks), Repair & Services Centre (9 services)
  and Offers & New Arrivals. Click / tap a department or a kiosk, use the dock, section chips, arrows,
  keyboard (← → Esc 1–5 Home), mouse wheel, drag-to-look or swipe. Selecting a kiosk opens a product panel
  (side drawer on desktop, bottom sheet on phones) fed by the live catalogue, with add-to-cart, wishlist
  and compare. Every view has a shareable URL (`/showroom?dept=mobiles&section=samsung`).
- Product pages show a drag-to-rotate **illustrative** 3D model when the shop has not uploaded photos
  (clearly labelled as illustrative).
- Works on phones, tablets and desktops: the camera re-frames for the screen shape, quality adapts to
  the device (low / medium / high, automatic step-down), reduced-motion is respected, and there is a
  plain 2D version of the showroom when WebGL is unavailable or the visitor chooses "Simple view".
- Everything 3D is procedural (no model or HDRI downloads), so it loads fast.

**Shop**: browse / search / filter / sort, product detail with variants, cart (guest cart merges at sign-in),
wishlist, compare (up to 4), combo offers, coupons, checkout with store pickup or delivery, order
confirmation and tracking.

**Services**: repair booking with photos, repair tracking with status timeline and estimate approval,
recharge *enquiry* (no recharge is performed), contact / feedback forms.

**Account**: Google sign-in, mandatory mobile number before checkout, addresses, orders, repairs,
notifications.

**Admin** (`/admin`, staff/admin roles): dashboard, products / variants / stock / images, orders, repairs,
device-catalogue review (discovered → awaiting verification → approved …, never auto-published), offers
(combos, coupons, banners), reviews, enquiries, customers, roles, audit log, business settings (delivery
slabs, payment toggles, policies, FAQs).

---

## Run it locally

Requirements: Node 20+ and Python 3.11+.

### 1. Backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env        # then fill in DATABASE_URL and JWT_SECRET (see below)
alembic upgrade head          # create / update the tables
python -m app.seed            # reference data: brands, categories, service categories, settings
uvicorn app.main:app --reload --port 8000
```

API docs: http://localhost:8000/docs

Optional sample catalogue for trying the site out (every row is flagged `is_demo` and shown with a DEMO
badge; remove it any time with `python -m app.seed_demo --purge` or from Admin → Dashboard):

```powershell
python -m app.seed_demo
```

### 2. Frontend

```powershell
cd frontend
npm install
copy .env.example .env.local  # then fill in AUTH_SECRET (npx auth secret)
npm run dev
```

Site: http://localhost:3000

### Signing in while developing

Until Google OAuth is configured you can use the developer login: set `ALLOW_DEV_LOGIN=true` in
`backend/.env` and `NEXT_PUBLIC_ENABLE_DEV_LOGIN=true` in `frontend/.env.local`, then open `/login`.
It has no password and is refused when `ENVIRONMENT=production` / in production builds. An email listed in
the backend's `ADMIN_EMAILS` signs in as admin. Use an ordinary-looking address (for example
`name@example.com`); reserved test domains such as `.test` are rejected by the email validator.

---

## Configuration

Secrets live only in `backend/.env` and `frontend/.env.local`, both git-ignored. Never put the database
URL, Google client secret, payment secrets or map keys in frontend code.

### Frontend (`frontend/.env.local`)

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | Base URL of the FastAPI backend |
| `NEXT_PUBLIC_SITE_URL` | Public URL of the site |
| `AUTH_SECRET` | Auth.js session secret (`npx auth secret`) |
| `AUTH_URL` | Site URL used for auth callbacks |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Google OAuth web client. Redirect URI: `<site>/api/auth/callback/google` |
| `NEXT_PUBLIC_ENABLE_DEV_LOGIN` | `true` only for local testing |

### Backend (`backend/.env`)

See [backend/.env.example](backend/.env.example) for the full annotated list. The important ones:

| Variable | Needed for | Without it |
| --- | --- | --- |
| `DATABASE_URL`, `JWT_SECRET` | everything | the API does not start |
| `GOOGLE_CLIENT_ID` | Google sign-in (same client ID as the frontend) | `/api/auth/verify` answers 503; the login page says Google is not configured |
| `ADMIN_EMAILS` | who becomes admin on sign-in | nobody is admin |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | online payment (UPI apps, cards, net banking) | checkout offers only pay-at-store / pay-on-delivery (if enabled in Admin → Settings) |
| `DELIVERY_PROVIDER=google` + `GOOGLE_MAPS_API_KEY` | road-distance delivery charges (Routes + Geocoding APIs) | set `osrm` for keyless development only, or `none` for pickup-only |
| `GSMARENA_API_KEY` | device discovery from the API.SH GSMArena API | catalogue sync reports that it is not configured |
| `CLOUDINARY_URL` | product / repair photo hosting | files are stored in `backend/uploads/` |
| `SMTP_*` | email notifications | notifications are in-app only |
| `CRON_SECRET` | external cron calls to `/api/cron/*` | the in-process scheduler still runs |

---

## Things the shop owner must do before going live

These are deliberately **not** faked by the code:

1. **Rotate the Neon database password.** The connection string was shared in a chat message, so treat it
   as exposed: reset the password in the Neon console and update `backend/.env`.
2. **Google OAuth**: create a web client in Google Cloud and set `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`
   (frontend) and `GOOGLE_CLIENT_ID` (backend). Turn developer login off.
3. **Payments**: add Razorpay keys and the webhook (`POST <api>/api/payments/webhook`). Until then no
   online payment is offered. Payment success is only ever accepted after the server verifies the gateway
   signature or webhook.
4. **Delivery**: add a Google Maps server key and confirm the shop's exact map position in
   Admin → Settings. At the moment the origin is only the Boduppal locality centre (`origin_verified = false`),
   so distances are approximate and the site says so. Note that the Google Maps link supplied for the shop
   resolves to a listing in Mallapur, not the Boduppal address on the visiting card — please confirm which
   pin is correct. Review the delivery slabs (the seeded ₹30 / ₹50 / ₹80 slabs are examples).
5. **Real catalogue**: add real products, prices, stock and photos in Admin → Products, then remove the demo
   data. Nothing in the demo set is real stock, pricing or an actual offer.
6. **Policies and FAQs**: write the privacy, terms, shipping, cancellation, refund and warranty texts in
   Admin → Settings. The pages show a neutral "not published yet" notice until then.
7. **Business details**: opening hours, WhatsApp number and email are empty until entered in settings.
   The site's WhatsApp buttons currently use the first shop phone number — confirm it is on WhatsApp.
8. **Brand names** are shown as text tiles; no manufacturer logo files are bundled. Add licensed logos if
   you have the right to use them.

---

## Testing

```powershell
cd backend
pytest                     # API tests; run against an isolated `slv_test` schema, not your real tables
```

```powershell
cd frontend
npx tsc --noEmit -p .      # type check
npm run lint
npm run build              # production build
```

Rebuild the processed images (ambassador cut-out, badge, shop photos) from `assets/shop/`:

```powershell
cd frontend
node scripts/build-assets.mjs
```

Regenerate the typed API client definitions after changing the backend:

```powershell
cd backend
python -c "import json; from app.main import app; open('openapi.json','w').write(json.dumps(app.openapi()))"
cd ..\frontend
npx openapi-typescript ../backend/openapi.json -o src/lib/api-types.ts
```

---

## Deploying

Step-by-step instructions are in [DEPLOYMENT.md](DEPLOYMENT.md): Neon (database), Render (API, root
directory `backend`) and Vercel (website, root directory `frontend`), followed by Google sign-in, Razorpay,
Google Maps and Cloudinary.

The API's production start command, which also applies database migrations:

```
alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"
```

---

## Project layout

```
assets/shop/            original artwork and photos from the shop
backend/
  app/api/routes/       FastAPI routers (public, account, cart/orders/payments, repairs, admin, cron)
  app/models/           SQLAlchemy models        app/schemas/   Pydantic schemas
  app/services/         cart, orders, payments, delivery, catalogue sync, notifications, storage
  alembic/              migrations               tests/         pytest suite
frontend/
  scripts/build-assets.mjs    image pipeline (sharp)
  src/app/                    routes (home, showroom, shop, cart, checkout, account, repairs, admin, …)
  src/components/three/       3D: hero scene, showroom scene, product viewer, procedural models/textures
  src/components/showroom/    showroom controls and product panel
  src/components/shop|checkout|account|repairs|admin|support|ui|layout/
  src/lib/                    API client + generated types, stores (cart, lists, showroom, quality), site data
```
#   s l v 
 
 