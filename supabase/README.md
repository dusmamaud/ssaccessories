# Supabase — order history + retailer data

SS Accessories stores **only** order history and retailer data in Supabase.
Products and all site content live in Keystatic (see `keystatic.config.ts`).
The website, the web `/admin` page and the Android admin app all use this
one Supabase project.

## 1. Create the project

1. Go to [supabase.com](https://supabase.com) → New project.
2. Note the **Project URL** and the **anon public key** (Settings → API).

## 2. Run the migration

Supabase Dashboard → SQL Editor → paste
`supabase/migrations/0001_orders.sql` → Run. It creates:

- `retailers` (id, name, whatsapp_number, shop_name, created_at)
- `orders` (id, retailer_id, status pending/confirmed/cancelled, total_amount, created_at)
- `order_items` (id, order_id, product_name, price, qty)
- Two `SECURITY DEFINER` RPCs: `place_order` (website checkout) and
  `get_my_orders` (retailer order lookup by phone number)

Row Level Security is ON: anonymous users can only call the two RPCs — they
cannot SELECT the tables. The owner (authenticated) can SELECT everything
and UPDATE order status.

## 3. Create the owner login

Supabase Dashboard → Authentication → Users → Add user (email + password).
This is the login for **both** the web `/admin` page and the Android admin
app. Only the owner should have these credentials.

## 4. Connect the website

Set these as **Cloudflare Pages environment variables** (project
`ssaccessories` → Settings → Environment variables), then redeploy — they
are inlined at build time:

- `PUBLIC_SUPABASE_URL` — e.g. `https://xyzcompany.supabase.co`
- `PUBLIC_SUPABASE_ANON_KEY` — the anon **public** key (safe in the browser)

For local development, copy `.env.example` to `.env` and fill the values.

Without these variables the site still works: orders go through WhatsApp
only, `/admin` shows "Supabase not configured yet", and `/my-orders` shows
the same notice. Nothing crashes.

## 5. Connect the Android app

The app uses the same project URL + anon key, plus Supabase Auth
(email + password) for the owner login — same account as step 3.
