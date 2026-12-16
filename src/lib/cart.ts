// SS Accessories — client-side cart store (localStorage).
// The cart lives on this device only; signing in never clears it, and
// checkout works as a guest too (account creation is invited after the
// order, never forced before it). The buyer's phone is remembered only
// to prefill the order form.

export interface CartItem {
  slug: string;
  name: string;
  /** Wholesale price in ₹, or null when the price is "on request". */
  price: number | null;
  qty: number;
  photo: string | null;
  /** 200px thumb URLs for the cart <picture> (AVIF → WebP → JPG fallback).
   *  Optional so carts saved before this change (only `photo`) still render. */
  photoAvif?: string | null;
  photoWebp?: string | null;
}

const CART_KEY = 'ss-cart-v1';
const PHONE_KEY = 'ss-buyer-phone';

export function loadCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCart(items: CartItem[]): void {
  localStorage.setItem(CART_KEY, JSON.stringify(items));
  document.dispatchEvent(new CustomEvent('ss-cart-updated'));
}

export function addToCart(item: Omit<CartItem, 'qty'>, qty = 1): void {
  const items = loadCart();
  const existing = items.find((i) => i.slug === item.slug);
  if (existing) {
    existing.qty = Math.min(999, existing.qty + qty);
  } else {
    items.push({ ...item, qty });
  }
  saveCart(items);
}

export function setCartQty(slug: string, qty: number): void {
  const items = loadCart().filter((i) => i.slug !== slug || qty > 0);
  const target = items.find((i) => i.slug === slug);
  if (target) target.qty = Math.max(1, Math.min(999, qty));
  saveCart(items);
}

export function removeFromCart(slug: string): void {
  saveCart(loadCart().filter((i) => i.slug !== slug));
}

export function clearCart(): void {
  saveCart([]);
}

export function cartCount(): number {
  return loadCart().reduce((sum, i) => sum + i.qty, 0);
}

/** { priced } is the total of priced items; hasOnRequest is true when any
 *  item has no price (its price is confirmed on the phone). */
export function cartTotal(): { priced: number; hasOnRequest: boolean } {
  let priced = 0;
  let hasOnRequest = false;
  for (const item of loadCart()) {
    if (item.price == null) hasOnRequest = true;
    else priced += item.price * item.qty;
  }
  return { priced, hasOnRequest };
}

export function getBuyerPhone(): string {
  return localStorage.getItem(PHONE_KEY) ?? '';
}

export function setBuyerPhone(phoneE164: string): void {
  localStorage.setItem(PHONE_KEY, phoneE164);
}

/** Forget the remembered buyer phone (on logout). The cart is kept. */
export function clearBuyerPhone(): void {
  try {
    localStorage.removeItem(PHONE_KEY);
  } catch {
    // Storage blocked — nothing to clear.
  }
}

/**
 * Normalise an Indian mobile number to E.164 without '+' (91XXXXXXXXXX).
 * Accepts 10 digits, leading 0, +91 or 91 prefix. Returns null when invalid.
 */
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/[^0-9]/g, '');
  let d = digits;
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  if (d.length !== 10 || !/^[6-9]/.test(d)) return null;
  return '91' + d;
}

export function formatINR(n: number): string {
  return '₹' + n.toLocaleString('en-IN');
}
