// SS Accessories — Firebase client (Auth + Firestore, browser only).
// Config comes ONLY from environment variables (PUBLIC_FIREBASE_* — set
// them in Cloudflare Pages; see FIREBASE_SETUP.md). No config is ever
// hardcoded: when the vars are missing, every call degrades gracefully —
// auth/order UI shows a "not configured yet" state and orders still go
// through via WhatsApp, as before.
//
// Data model (see firestore.rules for the enforced shape):
//   customers/{uid}            — { name, email, phone, shopName?,
//     addressLine1?, addressLine2?, landmark?, city?, state?, pin? }
//   customers/{uid}/orders/{orderNo} — mirror of the customer's orders
//   orders/{autoId}            — top-level order (admin pipeline); the
//     auto-ID is random + unguessable, so it doubles as the guest
//     tracking link. `orderNo` (O-YYYYMMDD-####) is the human reference.
//   retailers/{phoneE164}      — phone-keyed record for guest retailers
//   admins/{uid}               — { isAdmin: true } (boolean); only a doc
//     with isAdmin == true is an admin — presence alone is NOT enough.
//
// Prices are denormalized into each order (priceAtOrder) so a later price
// change never rewrites history. Rules forbid the client from writing
// anything but `qty` 1-99, status 'pending' on create, and ownerUid must
// equal the signed-in uid (guests write ownerUid null + a phone).

import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  type Auth,
  type User,
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  EmailAuthProvider,
  updateProfile,
  signOut,
  setPersistence,
  browserLocalPersistence,
  sendPasswordResetEmail,
  sendEmailVerification,
  reauthenticateWithCredential,
  updatePassword,
  deleteUser,
  verifyPasswordResetCode,
  confirmPasswordReset,
  applyActionCode,
  checkActionCode,
} from 'firebase/auth';
import {
  getFirestore,
  type Firestore,
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  getDocs,
  query,
  orderBy,
  limit,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';

export const FIREBASE_CONFIGURED = Boolean(
  import.meta.env.PUBLIC_FIREBASE_API_KEY &&
    import.meta.env.PUBLIC_FIREBASE_AUTH_DOMAIN &&
    import.meta.env.PUBLIC_FIREBASE_PROJECT_ID,
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

function getApp(): FirebaseApp | null {
  if (!FIREBASE_CONFIGURED) return null;
  if (!app) {
    app = initializeApp({
      apiKey: import.meta.env.PUBLIC_FIREBASE_API_KEY as string,
      authDomain: import.meta.env.PUBLIC_FIREBASE_AUTH_DOMAIN as string,
      projectId: import.meta.env.PUBLIC_FIREBASE_PROJECT_ID as string,
      storageBucket: (import.meta.env.PUBLIC_FIREBASE_STORAGE_BUCKET as string | undefined) || undefined,
      messagingSenderId: (import.meta.env.PUBLIC_FIREBASE_MESSAGING_SENDER_ID as string | undefined) || undefined,
      appId: (import.meta.env.PUBLIC_FIREBASE_APP_ID as string | undefined) || undefined,
    });
  }
  return app;
}

export function getFirebaseAuth(): Auth | null {
  if (!getApp()) return null;
  if (!auth) {
    auth = getAuth(app as FirebaseApp);
    // Stay signed in across visits on this device (explicit — this is
    // also the web SDK default, but stating it guards against a future
    // default change silently logging retailers out). Fire-and-forget:
    // it resolves before any sign-in the user can realistically start.
    setPersistence(auth, browserLocalPersistence).catch((err) => {
      console.error('setPersistence failed:', err);
    });
  }
  return auth;
}

export function getFirestoreDb(): Firestore | null {
  if (!getApp()) return null;
  if (!db) db = getFirestore(app as FirebaseApp);
  return db;
}

// ── Types ───────────────────────────────────────────────────────────────

export interface CustomerProfile {
  name: string;
  email: string;
  phone: string; // E.164 without '+', e.g. 919XXXXXXXXX
  shopName?: string;
  addressLine1?: string;
  addressLine2?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pin?: string; // 6-digit Indian PIN code, '' when not saved
  createdAt?: unknown;
  updatedAt?: unknown;
}

/** One-line delivery address from the structured profile fields. */
export function formatDeliveryAddress(
  p: Partial<
    Pick<
      CustomerProfile,
      'addressLine1' | 'addressLine2' | 'landmark' | 'city' | 'state' | 'pin'
    >
  >,
): string {
  const cityStatePin = [p.city, p.state, p.pin].filter(Boolean).join(', ');
  return [p.addressLine1, p.addressLine2, p.landmark, cityStatePin]
    .filter(Boolean)
    .join(', ');
}

export interface OrderLineInput {
  slug: string;
  name: string;
  price: number | null;
  qty: number;
  photo: string | null;
}

export interface PlaceOrderInput {
  name: string;
  shopName: string;
  phone: string; // E.164 without '+'
  email?: string | null;
  /** Single formatted delivery address, when the retailer gave one. */
  deliveryAddress?: string;
  items: OrderLineInput[];
  total: number; // total of priced items only
}

export interface OrderItem {
  slug: string;
  name: string;
  price: number | null;
  qty: number;
  photo: string | null;
}

export type OrderStatus = 'pending' | 'confirmed' | 'cancelled';

export interface OrderDoc {
  id: string;
  orderNo: string;
  ownerUid: string | null;
  retailerName: string;
  shopName: string;
  phone: string;
  email: string | null;
  deliveryAddress?: string;
  items: OrderItem[];
  total: number;
  status: OrderStatus;
  createdAt: { seconds: number; nanoseconds: number } | null;
}

export type AuthResult =
  | { ok: true; user: User; needsPhone: boolean }
  | { ok: false; error: string };

// ── Auth state ──────────────────────────────────────────────────────────

/** Current user, or null. May be null while Auth is still initialising —
 *  prefer onAuthChange for UI. */
export function getCurrentUser(): User | null {
  const a = getFirebaseAuth();
  return a?.currentUser ?? null;
}

/**
 * Subscribe to sign-in state. The callback receives the user (or null)
 * plus their customer profile (or null when signed out / not created yet).
 * When Firebase is not configured the callback fires once with (null, null).
 */
export function onAuthChange(
  cb: (user: User | null, profile: CustomerProfile | null) => void,
): () => void {
  const a = getFirebaseAuth();
  if (!a) {
    cb(null, null);
    return () => {};
  }
  return onAuthStateChanged(a, async (user) => {
    if (!user) {
      cb(null, null);
      return;
    }
    const profile = await getCustomerProfile(user.uid);
    cb(user, profile);
  });
}

/** One-shot auth state (for pages that only need it once). */
export async function getAuthState(): Promise<{
  user: User | null;
  profile: CustomerProfile | null;
}> {
  const a = getFirebaseAuth();
  if (!a) return { user: null, profile: null };
  const user = a.currentUser;
  if (!user) {
    // Auth may still be restoring the session — wait for the first event.
    const u = await new Promise<User | null>((resolve) => {
      const unsub = onAuthStateChanged(a, (user) => {
        unsub();
        resolve(user);
      });
    });
    if (!u) return { user: null, profile: null };
    return { user: u, profile: await getCustomerProfile(u.uid) };
  }
  return { user, profile: await getCustomerProfile(user.uid) };
}

export async function getCustomerProfile(uid: string): Promise<CustomerProfile | null> {
  const d = getFirestoreDb();
  if (!d) return null;
  try {
    const snap = await getDoc(doc(d, 'customers', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<CustomerProfile>;
    const str = (v: unknown): string => (typeof v === 'string' ? v : '');
    return {
      name: str(data.name),
      email: str(data.email),
      phone: str(data.phone),
      shopName: str(data.shopName),
      addressLine1: str(data.addressLine1),
      addressLine2: str(data.addressLine2),
      landmark: str(data.landmark),
      city: str(data.city),
      state: str(data.state),
      pin: str(data.pin),
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  } catch (err) {
    console.error('getCustomerProfile failed:', err);
    return null;
  }
}

async function upsertCustomerProfile(
  uid: string,
  profile: Partial<CustomerProfile>,
): Promise<void> {
  const d = getFirestoreDb();
  if (!d) return;
  await setDoc(
    doc(d, 'customers', uid),
    { ...profile, updatedAt: serverTimestamp() },
    { merge: true },
  );
}

/** Save profile / delivery-address edits from the account page. */
export async function updateCustomerProfile(
  uid: string,
  patch: Partial<CustomerProfile>,
): Promise<{ ok: boolean; error?: string }> {
  const d = getFirestoreDb();
  if (!d) return { ok: false, error: 'Firebase is not configured yet.' };
  try {
    await setDoc(
      doc(d, 'customers', uid),
      { ...patch, updatedAt: serverTimestamp() },
      { merge: true },
    );
    return { ok: true };
  } catch (err) {
    console.error('updateCustomerProfile failed:', err);
    return { ok: false, error: 'Could not save. Please check your connection and try again.' };
  }
}

/** Friendly Indian-English message for a Firebase Auth error code. */
export function friendlyAuthError(code: string): string {
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Wrong email or password. Please try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/popup-closed-by-user':
      return 'The Google sign-in window was closed. Please try again.';
    case 'auth/cancelled-popup-request':
      return 'Sign-in was cancelled. Please try again.';
    case 'auth/network-request-failed':
      return 'Network error. Please check your connection and try again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled yet. Please tell the shop.';
    case 'auth/account-exists-with-different-credential':
      return 'This email is already registered with a different sign-in method. Please sign in with that method.';
    case 'auth/requires-recent-login':
      return 'For your security, please sign out, sign in again, and then try this once more.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

// ── Email + password ────────────────────────────────────────────────────

export async function signUpWithEmail(
  name: string,
  email: string,
  password: string,
  phone: string,
  shopName?: string,
): Promise<AuthResult> {
  const a = getFirebaseAuth();
  if (!a) return { ok: false, error: 'Firebase is not configured yet.' };
  try {
    const cred = await createUserWithEmailAndPassword(a, email, password);
    await updateProfile(cred.user, { displayName: name });
    await upsertCustomerProfile(cred.user.uid, {
      name,
      email,
      phone,
      ...(shopName?.trim() ? { shopName: shopName.trim() } : {}),
      createdAt: serverTimestamp() as never,
    });
    // Verification email — best-effort, never blocks the new account.
    sendEmailVerification(cred.user).catch((err) => {
      console.error('sendEmailVerification failed:', err);
    });
    return { ok: true, user: cred.user, needsPhone: false };
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    console.error('signUpWithEmail failed:', code);
    return { ok: false, error: friendlyAuthError(code) };
  }
}

export async function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  const a = getFirebaseAuth();
  if (!a) return { ok: false, error: 'Firebase is not configured yet.' };
  try {
    const cred = await signInWithEmailAndPassword(a, email, password);
    const profile = await getCustomerProfile(cred.user.uid);
    return { ok: true, user: cred.user, needsPhone: !profile?.phone };
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    console.error('signInWithEmail failed:', code);
    return { ok: false, error: friendlyAuthError(code) };
  }
}

// ── Google ──────────────────────────────────────────────────────────────

/**
 * Sign in with Google (popup; falls back to redirect when popups are
 * blocked, e.g. in some mobile browsers). After sign-in, a customer
 * profile is created from the Google account when missing. `needsPhone`
 * is true when the account still has no phone number — the user must
 * complete it before going further.
 */
export async function signInWithGoogle(): Promise<AuthResult> {
  const a = getFirebaseAuth();
  if (!a) return { ok: false, error: 'Firebase is not configured yet.' };
  const provider = new GoogleAuthProvider();
  try {
    const cred = await signInWithPopup(a, provider);
    return await afterGoogleSignIn(cred.user);
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    if (code === 'auth/popup-blocked') {
      try {
        sessionStorage.setItem('ss-google-redirect', '1');
        await signInWithRedirect(a, provider);
        // Redirect leaves the page; the result is handled by
        // completeGoogleRedirect() on the landing page.
        return { ok: false, error: '__redirect__' };
      } catch (err2) {
        const code2 = (err2 as { code?: string }).code ?? '';
        return { ok: false, error: friendlyAuthError(code2) };
      }
    }
    console.error('signInWithGoogle failed:', code);
    return { ok: false, error: friendlyAuthError(code) };
  }
}

/** Finish a redirect-based Google sign-in (call on login/signup pages). */
export async function completeGoogleRedirect(): Promise<AuthResult | null> {
  const a = getFirebaseAuth();
  if (!a || sessionStorage.getItem('ss-google-redirect') !== '1') return null;
  sessionStorage.removeItem('ss-google-redirect');
  try {
    const result = await getRedirectResult(a);
    if (!result) return null;
    return await afterGoogleSignIn(result.user);
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    return { ok: false, error: friendlyAuthError(code) };
  }
}

async function afterGoogleSignIn(user: User): Promise<AuthResult> {
  const profile = await getCustomerProfile(user.uid);
  if (!profile) {
    await upsertCustomerProfile(user.uid, {
      // Rules require name size >= 2; Google displayName can be empty.
      name: (user.displayName ?? '').trim().length >= 2 ? user.displayName!.trim() : 'Customer',
      email: user.email ?? '',
      phone: '',
      createdAt: serverTimestamp() as never,
    });
    return { ok: true, user, needsPhone: true };
  }
  return { ok: true, user, needsPhone: !profile.phone };
}

/** Save the mandatory phone number (Google sign-in completion step). */
export async function completeProfile(
  phone: string,
  name?: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = getCurrentUser();
  if (!user) return { ok: false, error: 'You are not signed in.' };
  try {
    const patch: Partial<CustomerProfile> = { phone };
    if (name) {
      patch.name = name;
      await updateProfile(user, { displayName: name });
    }
    await upsertCustomerProfile(user.uid, patch);
    return { ok: true };
  } catch (err) {
    console.error('completeProfile failed:', err);
    return { ok: false, error: 'Could not save your phone number. Please try again.' };
  }
}

export async function signOutUser(): Promise<void> {
  const a = getFirebaseAuth();
  if (a) {
    try {
      await signOut(a);
    } catch (err) {
      console.error('signOut failed:', err);
    }
  }
}

// ── Account management ──────────────────────────────────────────────────

/** Password-reset email. The caller shows the same message whether or
 *  not the email has an account (no user-enumeration leak). */
export async function sendPasswordReset(
  email: string,
): Promise<{ ok: boolean; error?: string }> {
  const a = getFirebaseAuth();
  if (!a) return { ok: false, error: 'Firebase is not configured yet.' };
  try {
    await sendPasswordResetEmail(a, email);
    return { ok: true };
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    console.error('sendPasswordReset failed:', code);
    return { ok: false, error: friendlyAuthError(code) };
  }
}

// ── Custom email action handler (/auth/action/) ─────────────────────────
// Firebase email templates point here (Console → Authentication →
// Templates → Customize action URL) so reset/verify links stay on
// ssaccessories.in instead of the firebaseapp.com default handler.

/** Validate a password-reset code; returns the account email. */
export async function checkResetCode(
  oobCode: string,
): Promise<{ ok: boolean; email?: string; error?: string }> {
  const a = getFirebaseAuth();
  if (!a) return { ok: false, error: 'Firebase is not configured yet.' };
  try {
    const email = await verifyPasswordResetCode(a, oobCode);
    return { ok: true, email };
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    console.error('checkResetCode failed:', code);
    return { ok: false, error: 'This link has expired or was already used. Please request a new one.' };
  }
}

export async function completePasswordReset(
  oobCode: string,
  newPassword: string,
): Promise<{ ok: boolean; error?: string }> {
  const a = getFirebaseAuth();
  if (!a) return { ok: false, error: 'Firebase is not configured yet.' };
  try {
    await confirmPasswordReset(a, oobCode, newPassword);
    return { ok: true };
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    console.error('completePasswordReset failed:', code);
    return { ok: false, error: friendlyAuthError(code) };
  }
}

/** Apply a verifyEmail / recoverEmail action code. */
export async function completeEmailAction(
  oobCode: string,
): Promise<{ ok: boolean; error?: string }> {
  const a = getFirebaseAuth();
  if (!a) return { ok: false, error: 'Firebase is not configured yet.' };
  try {
    await checkActionCode(a, oobCode);
    await applyActionCode(a, oobCode);
    return { ok: true };
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    console.error('completeEmailAction failed:', code);
    return { ok: false, error: 'This link has expired or was already used. Please request a new one.' };
  }
}

/** Re-send the email-verification link to the signed-in user. */
export async function resendVerificationEmail(): Promise<{ ok: boolean; error?: string }> {
  const user = getCurrentUser();
  if (!user) return { ok: false, error: 'You are not signed in.' };
  try {
    await sendEmailVerification(user);
    return { ok: true };
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    console.error('resendVerificationEmail failed:', code);
    return { ok: false, error: friendlyAuthError(code) };
  }
}

/** Change password (email/password accounts). Re-authenticates with the
 *  current password first, as Firebase requires for this operation. */
export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ ok: boolean; error?: string }> {
  const user = getCurrentUser();
  if (!user?.email) return { ok: false, error: 'You are not signed in.' };
  try {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
    return { ok: true };
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    console.error('changePassword failed:', code);
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
      return { ok: false, error: 'Your current password is wrong. Please try again.' };
    }
    return { ok: false, error: friendlyAuthError(code) };
  }
}

/**
 * Delete the signed-in account: the customer profile document first,
 * then the Firebase Auth user. Firebase may demand a recent sign-in for
 * the Auth deletion — that error is surfaced so the user can sign in
 * again and retry. Past orders stay with the shop (order records).
 */
export async function deleteMyAccount(): Promise<{ ok: boolean; error?: string }> {
  const user = getCurrentUser();
  const d = getFirestoreDb();
  if (!user || !d) return { ok: false, error: 'You are not signed in.' };
  try {
    await deleteDoc(doc(d, 'customers', user.uid));
    await deleteUser(user);
    return { ok: true };
  } catch (err) {
    const code = (err as { code?: string }).code ?? '';
    console.error('deleteMyAccount failed:', code);
    return { ok: false, error: friendlyAuthError(code) };
  }
}

// ── Admin ───────────────────────────────────────────────────────────────

/** True only when the `admins/{uid}` doc has the boolean `isAdmin: true`
 *  (set in the Firebase console — a doc without it, or with `false`, is
 *  NOT an admin). Presence alone is not enough. */
export async function isAdminUser(uid: string): Promise<boolean> {
  const d = getFirestoreDb();
  if (!d) return false;
  try {
    const snap = await getDoc(doc(d, 'admins', uid));
    return snap.exists() && snap.data()?.isAdmin === true;
  } catch (err) {
    console.error('isAdminUser failed:', err);
    return false;
  }
}

// ── Orders ──────────────────────────────────────────────────────────────

function makeOrderNo(): string {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(
    d.getDate(),
  ).padStart(2, '0')}`;
  const n = Math.floor(1000 + Math.random() * 9000);
  return `O-${ymd}-${n}`;
}

function toOrderDoc(id: string, data: Record<string, unknown>): OrderDoc {
  return {
    id,
    orderNo: (data.orderNo as string) ?? '',
    ownerUid: (data.ownerUid as string | null) ?? null,
    retailerName: (data.retailerName as string) ?? '',
    shopName: (data.shopName as string) ?? '',
    phone: (data.phone as string) ?? '',
    email: (data.email as string | null) ?? null,
    deliveryAddress:
      typeof data.deliveryAddress === 'string' ? data.deliveryAddress : undefined,
    items: (data.items as OrderItem[]) ?? [],
    total: (data.total as number) ?? 0,
    status: (data.status as OrderStatus) ?? 'pending',
    createdAt: (data.createdAt as OrderDoc['createdAt']) ?? null,
  };
}

/**
 * Save an order to Firestore. Returns the order id + human order number,
 * or null when Firebase is not configured / the write fails. A failure
 * here never loses the order — the caller still sends it on WhatsApp.
 */
export async function placeOrder(
  input: PlaceOrderInput,
): Promise<{ id: string; orderNo: string } | null> {
  const d = getFirestoreDb();
  if (!d) return null;
  // Client-side shape check (rules enforce the same server-side).
  if (!input.name || !input.phone || input.items.length === 0 || input.items.length > 99) {
    return null;
  }
  for (const it of input.items) {
    if (!Number.isInteger(it.qty) || it.qty < 1 || it.qty > 99) return null;
  }
  const user = getCurrentUser();
  const orderNo = makeOrderNo();
  const deliveryAddress = input.deliveryAddress?.trim().slice(0, 500) || undefined;
  const orderData = {
    orderNo,
    ownerUid: user ? user.uid : null,
    retailerName: input.name,
    shopName: input.shopName,
    phone: input.phone,
    email: input.email ?? null,
    ...(deliveryAddress ? { deliveryAddress } : {}),
    items: input.items.map((i) => ({
      slug: i.slug,
      name: i.name,
      price: i.price,
      qty: i.qty,
      photo: i.photo,
    })),
    total: input.total,
    status: 'pending' as const,
    createdAt: serverTimestamp(),
  };
  try {
    const ref = await addDoc(collection(d, 'orders'), orderData);
    if (user) {
      // Customer mirror (their own history) + profile upsert.
      await setDoc(doc(d, 'customers', user.uid, 'orders', orderNo), orderData);
      await upsertCustomerProfile(user.uid, {
        name: input.name,
        email: input.email ?? user.email ?? '',
        phone: input.phone,
        ...(input.shopName.trim() ? { shopName: input.shopName.trim() } : {}),
      });
    } else {
      // Guest retailer record, keyed by phone — created/updated on order.
      await setDoc(
        doc(d, 'retailers', input.phone),
        {
          name: input.name,
          shopName: input.shopName,
          phone: input.phone,
          ...(deliveryAddress ? { address: deliveryAddress } : {}),
          lastOrderAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
    return { id: ref.id, orderNo };
  } catch (err) {
    console.error('placeOrder failed:', err);
    return null;
  }
}

/** Signed-in customer's own history (newest first). */
export async function getMyOrders(uid: string): Promise<OrderDoc[] | null> {
  const d = getFirestoreDb();
  if (!d) return null;
  try {
    const snap = await getDocs(
      query(
        collection(d, 'customers', uid, 'orders'),
        orderBy('createdAt', 'desc'),
        limit(50),
      ),
    );
    return snap.docs.map((s) => toOrderDoc(s.id, s.data()));
  } catch (err) {
    console.error('getMyOrders failed:', err);
    return null;
  }
}

/** Single order by its (unguessable) document id — guest tracking link. */
export async function getOrderById(id: string): Promise<OrderDoc | null> {
  const d = getFirestoreDb();
  if (!d) return null;
  try {
    const snap = await getDoc(doc(d, 'orders', id));
    if (!snap.exists()) return null;
    return toOrderDoc(snap.id, snap.data());
  } catch (err) {
    console.error('getOrderById failed:', err);
    return null;
  }
}

/** All orders, newest first (admin only — rules enforce it). */
export async function getAllOrders(): Promise<OrderDoc[] | null> {
  const d = getFirestoreDb();
  if (!d) return null;
  try {
    const snap = await getDocs(
      query(collection(d, 'orders'), orderBy('createdAt', 'desc'), limit(100)),
    );
    return snap.docs.map((s) => toOrderDoc(s.id, s.data()));
  } catch (err) {
    console.error('getAllOrders failed:', err);
    return null;
  }
}

export interface CustomerRecord extends CustomerProfile {
  uid: string;
}

/** All registered customers, newest first (admin only — rules enforce
 *  it). Sorted client-side: an orderBy('createdAt') query would silently
 *  drop profile docs that have no createdAt field. */
export async function getAllCustomers(): Promise<CustomerRecord[] | null> {
  const d = getFirestoreDb();
  if (!d) return null;
  try {
    const snap = await getDocs(query(collection(d, 'customers'), limit(500)));
    const str = (v: unknown): string => (typeof v === 'string' ? v : '');
    const rows = snap.docs.map((s) => {
      const data = s.data() as Partial<CustomerProfile>;
      return {
        uid: s.id,
        name: str(data.name),
        email: str(data.email),
        phone: str(data.phone),
        shopName: str(data.shopName),
        addressLine1: str(data.addressLine1),
        addressLine2: str(data.addressLine2),
        landmark: str(data.landmark),
        city: str(data.city),
        state: str(data.state),
        pin: str(data.pin),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      } satisfies CustomerRecord;
    });
    const secs = (v: unknown): number =>
      v && typeof v === 'object' && 'seconds' in v
        ? Number((v as { seconds: number }).seconds) || 0
        : 0;
    rows.sort((a, b) => secs(b.createdAt) - secs(a.createdAt));
    return rows;
  } catch (err) {
    console.error('getAllCustomers failed:', err);
    return null;
  }
}

/** Admin status change — updates the top-level order and the customer
 *  mirror (when the order belongs to an account). */
export async function setOrderStatus(
  order: OrderDoc,
  status: OrderStatus,
): Promise<boolean> {
  const d = getFirestoreDb();
  if (!d) return false;
  try {
    await updateDoc(doc(d, 'orders', order.id), { status });
    if (order.ownerUid) {
      await updateDoc(doc(d, 'customers', order.ownerUid, 'orders', order.orderNo), {
        status,
      });
    }
    return true;
  } catch (err) {
    console.error('setOrderStatus failed:', err);
    return false;
  }
}
