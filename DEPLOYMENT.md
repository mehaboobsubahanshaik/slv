# Deploying SLV Mobiles

The site has three parts, each on its own host:

| Part | Folder | Host | Result |
| --- | --- | --- | --- |
| Database | — | Neon (already created) | PostgreSQL |
| API | `backend/` | Render (web service) | `https://<your-api>.onrender.com` |
| Website | `frontend/` | Vercel | `https://<your-site>.vercel.app` |

Do the steps in this order. Steps 1–4 put the site online; steps 5–9 switch on sign-in, payments,
delivery pricing and photo storage. Wherever you see `<your-site>` or `<your-api>`, use your own addresses.

What has been checked on this computer: the website builds and runs as a production server, and the API
starts in production mode with developer login refused. The Render / Vercel steps themselves need your
accounts and have not been run.

---

## 0. Before you start

1. **Reset the Neon database password.** The connection string was shared in a chat, so treat it as exposed:
   Neon console → your project → Roles → reset password, then copy the new **pooled** connection string.
   Put it in `backend/.env` locally and use it in step 3.
2. Create accounts (all have free tiers to start): GitHub, Render, Vercel, Google Cloud, Cloudinary, Razorpay.

## 1. Put the code on GitHub

Render and Vercel both deploy from a Git repository. Use a **private** repository — the project contains
the shop's photos.

```powershell
git init
git add .
git status
```

Look at the `git status` list before committing: `backend/.env` and `frontend/.env.local` must **not**
appear in it (they are ignored on purpose). Then:

```powershell
git commit -m "SLV Mobiles: first version"
```

Create an empty private repository on github.com, then run the two commands GitHub shows for an existing
repository (`git remote add origin …` and `git push -u origin main`).

## 2. Database

The Neon database already has all tables and the reference data (brands, categories, repair services,
settings) from development, plus the sample catalogue marked DEMO. You can go live on it — remove the demo
catalogue from the admin dashboard once real products are in.

Tables are kept up to date automatically: the API runs `alembic upgrade head` every time it starts (step 3).

If you ever point the API at a brand-new empty database, load the reference data once from your computer
with that database's URL in `backend/.env`:

```powershell
cd backend; .venv\Scripts\python.exe -m app.seed
```

## 3. API on Render

Render dashboard → **New → Web Service** → connect the GitHub repository.

| Setting | Value |
| --- | --- |
| Region | **Singapore** (same region as the Neon database, so queries are fast) |
| Root Directory | `backend` |
| Language / Runtime | Python 3 |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"` |
| Health Check Path | `/api/health` |
| Instance type | **Starter** (always on) is recommended — see the note below |

The `--proxy-headers --forwarded-allow-ips="*"` part matters: without it every visitor looks like the same
address to the API and the rate limits (for example on order tracking and contact forms) are shared by all
customers.

**Free vs paid instance.** A free Render service goes to sleep after 15 minutes without traffic and takes
about a minute to wake. While asleep it cannot receive Razorpay payment notifications promptly or run its
scheduled jobs (cancelling unpaid orders, the daily device sync). Fine for a trial; use an always-on
instance for a shop that takes real orders.

**Environment variables** (Render → the service → Environment):

| Key | Value |
| --- | --- |
| `PYTHON_VERSION` | `3.11.9` |
| `ENVIRONMENT` | `production` |
| `DATABASE_URL` | the new pooled Neon connection string |
| `JWT_SECRET` | a long random string — generate one with the command below |
| `ALLOW_DEV_LOGIN` | `false` |
| `ADMIN_EMAILS` | the Google address(es) that should be shop admin, comma-separated |
| `PUBLIC_BASE_URL` | `https://<your-api>.onrender.com` |
| `CORS_ORIGINS` | `https://<your-site>.vercel.app` — set after step 4; no trailing slash |
| `FRONTEND_URL` | same as `CORS_ORIGINS` |
| `DELIVERY_PROVIDER` | `none` for now (store pickup only); becomes `google` in step 7 |
| `GOOGLE_CLIENT_ID` | from step 5 |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | from step 6 |
| `GOOGLE_MAPS_API_KEY` | from step 7 |
| `CLOUDINARY_URL` | from step 8 |
| `GSMARENA_API_KEY`, `CRON_SECRET` | from step 9 (optional) |

Generate a secret (run it twice — one for `JWT_SECRET`, one for `AUTH_SECRET` in step 4):

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Do not use `DELIVERY_PROVIDER=osrm` in production; it relies on free public demo servers and exists only
for development.

**Check it:** open `https://<your-api>.onrender.com/api/health` — it should answer. The API reference is
at `/docs`.

## 4. Website on Vercel

Vercel dashboard → **Add New → Project** → import the same repository.

- **Root Directory:** `frontend` (Vercel then detects Next.js by itself; leave build settings as they are).
- **Environment variables:**

| Key | Value |
| --- | --- |
| `NEXT_PUBLIC_API_URL` | `https://<your-api>.onrender.com` |
| `NEXT_PUBLIC_SITE_URL` | `https://<your-site>.vercel.app` |
| `AUTH_URL` | `https://<your-site>.vercel.app` |
| `AUTH_SECRET` | the second generated secret |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | from step 5 |

Do **not** add `NEXT_PUBLIC_ENABLE_DEV_LOGIN`.

Press **Deploy**. When it finishes you have the real site address:

1. If it differs from what you typed above, correct `NEXT_PUBLIC_SITE_URL` and `AUTH_URL` and redeploy.
   Values starting with `NEXT_PUBLIC_` are built into the site, so any change to them needs a redeploy.
2. Go back to Render and set `CORS_ORIGINS` and `FRONTEND_URL` to the site address, exactly
   (`https://…`, no trailing slash). Render restarts the API.

**Check it:** the home page, the 3D showroom and the shop pages should now show products. Sign-in is not
available yet — the login page says Google is not configured until step 5 is done.

## 5. Google sign-in

Google Cloud console → **APIs & Services**:

1. **OAuth consent screen:** User type External; fill in the app name and your email; publish the app
   (otherwise only test users you list can sign in).
2. **Credentials → Create credentials → OAuth client ID → Web application:**
   - Authorised JavaScript origins: `https://<your-site>.vercel.app`
   - Authorised redirect URIs: `https://<your-site>.vercel.app/api/auth/callback/google`
3. Copy the values:
   - Client ID → `AUTH_GOOGLE_ID` on **Vercel** *and* `GOOGLE_CLIENT_ID` on **Render** (the same value in both)
   - Client secret → `AUTH_GOOGLE_SECRET` on **Vercel** only
4. Redeploy the website; Render restarts by itself.

Sign in with an address listed in `ADMIN_EMAILS` and open `/admin` — you are the shop admin.

## 6. Online payments (Razorpay)

1. Razorpay dashboard → Settings → API keys. Start with **test** keys (`rzp_test_…`).
2. On Render set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
3. Razorpay → Settings → Webhooks → add:
   - URL: `https://<your-api>.onrender.com/api/payments/webhook`
   - Secret: any long random string, and put the same value in `RAZORPAY_WEBHOOK_SECRET` on Render
   - Events: `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`
4. Place a test order and pay with Razorpay's test methods. When that works, repeat with **live** keys
   and a live-mode webhook.

Until the keys are set, checkout offers only pay-at-store / pay-on-delivery (switchable in Admin → Settings).

## 7. Delivery charges by road distance (Google Maps)

1. Google Cloud console → enable **Routes API** and **Geocoding API** (billing must be enabled on the project).
2. Create an API key and restrict it to those two APIs.
3. On Render set `GOOGLE_MAPS_API_KEY` and change `DELIVERY_PROVIDER` to `google`.
4. In the site: Admin → Settings → Delivery — confirm the shop's exact map position and review the
   charge slabs. Until the position is confirmed, distances are measured from the Boduppal locality centre
   and customers are told the figure is approximate.

## 8. Photo storage (Cloudinary)

Render's disk is wiped on every redeploy, so product and repair photos must be stored elsewhere.
Cloudinary dashboard → copy the **API environment variable** (`cloudinary://KEY:SECRET@CLOUD`) into
`CLOUDINARY_URL` on Render (only the part after `CLOUDINARY_URL=`). Do this before uploading real
product photos.

## 9. Optional: device catalogue and scheduled jobs

- `GSMARENA_API_KEY` switches on device discovery (Admin → Device catalogue). Nothing is published
  automatically; every device waits for admin approval and the shop's own price and stock.
- The API runs two jobs by itself: cancelling unpaid online orders (every 10 minutes) and the daily device
  sync. They need the service to be awake, with a single instance.
- On a sleeping (free) instance, use an external scheduler instead: set `CRON_SECRET` and
  `SCHEDULER_ENABLED=false` on Render, then have the scheduler send `POST` requests with the header
  `Authorization: Bearer <CRON_SECRET>` to `/api/cron/expire-orders` (every 10 minutes) and
  `/api/cron/catalogue-sync` (once a day).

## 10. Before announcing the site

In Admin:

- Add the real products, prices, stock and photos; then **Dashboard → Remove demo data**.
- Settings: opening hours, WhatsApp number, email, policies (privacy, terms, shipping, cancellation,
  refund, warranty), FAQs, delivery slabs, payment options.
- Place one real order end to end (and cancel it), and book one repair, from a phone.

## 11. Optional: your own domain

1. Vercel → the project → Domains → add the domain and follow the DNS instructions.
2. Update every place that holds the site address:
   - Vercel: `NEXT_PUBLIC_SITE_URL`, `AUTH_URL` → redeploy
   - Render: `CORS_ORIGINS`, `FRONTEND_URL`
   - Google OAuth client: the JavaScript origin and the redirect URI
3. For a matching API address (for example `api.yourdomain.in`), add a custom domain on the Render service,
   then update `NEXT_PUBLIC_API_URL` (Vercel), `PUBLIC_BASE_URL` (Render) and the Razorpay webhook URL.

## Updating the site later

Commit and push; Render and Vercel redeploy by themselves, and database changes are applied when the API
starts.

```powershell
git add .; git commit -m "Describe the change"; git push
```

## If something does not work

| What you see | Usual cause |
| --- | --- |
| Pages load but show "could not reach the shop server", or CORS errors in the browser console | `CORS_ORIGINS` on Render does not exactly match the site address, or `NEXT_PUBLIC_API_URL` is wrong (fix, then redeploy the website) |
| Google shows `redirect_uri_mismatch` | The redirect URI in the Google OAuth client is not exactly `https://<your-site>/api/auth/callback/google` |
| Google sign-in returns to the login page with an error | `GOOGLE_CLIENT_ID` on Render is missing or differs from `AUTH_GOOGLE_ID` on Vercel, or `AUTH_SECRET` is not set |
| First page load takes about a minute | The free Render instance was asleep |
| Uploaded photos disappear after a deploy | `CLOUDINARY_URL` is not set |
| Online payment is not offered at checkout | Razorpay keys are missing on Render, or online payment is switched off in Admin → Settings |
| A paid order stays "pending payment" | The Razorpay webhook URL or secret is wrong, or the API was asleep |
| Render deploy fails during start | Read the service's Logs tab; a wrong `DATABASE_URL` is the most common cause |
