# SS Accessories — Firebase setup

Order history + retailer accounts run on Firebase (Auth + Firestore).
Supabase was removed completely — do not create a Supabase project for
this site. Until the steps below are done, the site works exactly as
before: browsing, cart, and WhatsApp orders all work, and the
account/order pages show a clean "coming soon" state.

## 1. Create the Firebase project

1. Open https://console.firebase.google.com/ and sign in with Google.
2. **Add project** → name it `ss-accessories` → continue.
3. Google Analytics: you can leave it **off** (the site already has its
   own analytics through Cloudflare) → **Create project**.

## 2. Enable Authentication (Email/Password + Google)

1. Left menu → **Build → Authentication** → **Get started**.
2. Tab **Sign-in method** → enable these two:
   - **Email/Password** → Enable → Save.
   - **Google** → Enable → pick the support email → Save.
3. The Google button on the site will not work until this is on.

## 3. Create the Firestore database

1. Left menu → **Build → Firestore Database** → **Create database**.
2. Location: **`asia-south1` (Mumbai)** — closest to the shop's
   customers. (Location cannot be changed later.)
3. Start in **production mode** → Create. The rules in this repo
   (`firestore.rules`) are what actually protect the data — production
   mode alone is not enough.

## 4. Copy the web app config

1. Left menu → **Project settings** (gear icon) → **Your apps** →
   **Web app** (`</>` icon) → nickname `ss-accessories-web` → **Register
   app** (do NOT tick Firebase Hosting).
2. Copy the `firebaseConfig` values into the `env:` block of the
   **Build** step in `.github/workflows/deploy.yml` (the site is built
   in GitHub Actions — that is where the values must be, because Astro
   inlines `PUBLIC_FIREBASE_*` at build time). The values are **public**
   — they are safe to ship in the browser (security lives in
   `firestore.rules`, not in the keys). Never paste a **service account
   key** anywhere here — the site does not use one.
3. NOTE: setting the same values as Cloudflare Pages dashboard env vars
   does NOT work for this site — the dashboard vars never reach the
   GitHub Actions build, so the site stays in "not configured" state.
   (Verified live 2026-12-01: dashboard vars set, deploy green, yet
   signup still showed "coming soon" until the values moved into the
   workflow.)
4. Push any commit to redeploy — the new build bakes the config in.

## 5. Deploy the security rules

```bash
npm install -g firebase-tools   # once, on your computer
firebase login                  # sign in with the same Google account
cd ss-accessories               # this repo
firebase deploy --only firestore:rules
```

Without this step the default rules apply (locked down, so nothing will
save). Verify in the console: **Firestore → Rules** should show the
rules from this repo.

## 6. Create the owner (admin) login

1. **Authentication → Users → Add user** → email + a strong password →
   Add user. Note the **User UID** (click the user row to see it).
2. **Firestore Database → Start collection** → collection id `admins` →
   **Document ID = the User UID from step 1** → add one field:
   `isAdmin` (boolean) = `true` → Save.
3. Only UIDs whose `admins/{uid}` document has `isAdmin: true` can open
   `/admin` and see orders — a document without that boolean (or with
   `false`) is NOT an admin. To remove an admin later, set `isAdmin` to
   `false` or delete the document (the Auth user stays, but loses admin
   access).

## 7. Check it works

1. Open the live site → **Sign up** → create a test retailer account
   (email + password + name + phone) → you should land on **My orders**.
2. Add a product to the cart → **Continue as guest** → place a test
   order → it appears in **My orders** (after signing in) and in
   **/admin** (after signing in as the owner).
3. Guest tracking: open the tracking link from the order-success page
   in a private window — the order shows without signing in.

## What lives where

| Data | Firestore path |
|---|---|
| Retailer account | `customers/{uid}` — name, email, phone |
| Retailer order history | `customers/{uid}/orders/{orderNo}` (mirror) |
| All orders (admin) | `orders/{autoId}` — the auto-ID is the guest tracking link |
| Guest retailer record | `retailers/{phone}` — name, shop, phone |
| Admins | `admins/{uid}` — `{ isAdmin: true }` (boolean) = admin |

## Notes

- **Order numbers** look like `O-20261130-4821` (date + random 4
  digits). They are a human reference, not a secret — the tracking
  link uses the random document id instead.
- **Guest orders** save with `ownerUid: null` and the phone number.
  If that guest later creates an account with the same phone, old
  guest orders stay under the guest record (they are not merged into
  the account) — the shop can still see them in `/admin`.
- **Prices are frozen at order time** (`price` on each order item), so
  later catalogue price changes never rewrite old orders.
- Rules cannot loop-check every order item's shape (Firestore rules
  have no iteration) — list size (1–99) and top-level types are
  enforced in the rules; per-item shape is validated in
  `src/lib/firebase.ts`. Full server-side validation would need a
  backend or Cloud Function later.
