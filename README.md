# SS Accessories

Wholesale catalogue website for **SS Accessories** — a wholesale shop for
mobile accessories and electrical accessories. First Kumbuild client order.

Retailers browse the catalogue, add products to a cart, and place an order
with their name + WhatsApp number. The order is saved (Supabase) and sent to
the shop owner on WhatsApp. The owner verifies by phone and confirms the
order manually. **No online payment, no shipping — everything is manual.**

Live: https://ssaccessories.pages.dev

## Stack

- **Astro 5 + TypeScript + Tailwind v4** (static pages + Cloudflare adapter for the Keystatic admin UI)
- **Keystatic Cloud** — products, categories and site settings (the owner adds products himself in `/keystatic`). Project: `kumbuildcms/ssaccessories` (repo: `dusmamaud/ssaccessories`)
- **Supabase** — only order history + retailer data (`supabase/migrations/0001_orders.sql`)
- **Cloudflare Pages** — deploy via GitHub Actions (`.github/workflows/deploy.yml`)

## Content

- Products: `src/content/products/*.yaml` (Keystatic collection) — 5 demo products at launch; the owner adds the rest in the CMS.
- Categories: `src/content/categories/*.yaml`
- Site settings (shop name, WhatsApp number, phone, address): `src/content/site-settings.yaml` — phone/address are empty until the owner provides them.

## Pages

- `/` — search, category tiles, featured products, how ordering works
- `/category/<slug>/` — product grid
- `/product/<slug>/` — gallery, price/MRP, MOQ, specs, add to cart
- `/search?q=` — product search
- `/cart` — cart + order form (name, shop, WhatsApp) → Supabase + `wa.me` handoff
- `/order-success` — confirmation
- `/my-orders` — retailer order lookup by WhatsApp number
- `/admin` — owner dashboard: orders (newest first), status change, retailer list (Supabase Auth login)
- `/keystatic` — CMS admin (needs the Keystatic Cloud project to exist)

## Develop

```bash
pnpm install
pnpm dev        # local dev server
pnpm build      # production build (dist/)
pnpm check      # astro check (types)
```

Supabase is optional for local work — copy `.env.example` to `.env` and fill
`PUBLIC_SUPABASE_URL` + `PUBLIC_SUPABASE_ANON_KEY` to enable order saving,
`/admin` and `/my-orders`. Without them the site still works via WhatsApp.
See `supabase/README.md` for the full setup.
