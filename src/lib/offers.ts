// SS Accessories — offer / announcement date helpers.
// Keystatic `fields.date` values arrive as a 'YYYY-MM-DD' string or a
// Date object depending on the YAML parser, so every helper normalises
// first. Dates are evaluated at BUILD time (the site is static); the
// announcement bar also hides itself client-side once its date passes.

export type DateValue = string | Date | null | undefined;

/** 'YYYY-MM-DD' (UTC date) for a string or Date value, or '' when empty. */
export function isoDate(v: DateValue): string {
  if (!v) return '';
  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? '' : v.toISOString().slice(0, 10);
  }
  return v.slice(0, 10);
}

/** Today's date as 'YYYY-MM-DD'. */
export function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

/** True when the date is today or in the future. Empty = no limit. */
export function notExpired(date: DateValue): boolean {
  const d = isoDate(date);
  if (!d) return true;
  return d >= todayStr();
}

/** True when the date is today or in the past. Empty = no limit. */
export function alreadyStarted(date: DateValue): boolean {
  const d = isoDate(date);
  if (!d) return true;
  return d <= todayStr();
}

/** '12 Dec 2026' for a date value; '' when empty. */
export function formatDateShort(date: DateValue): string {
  const d = isoDate(date);
  if (!d) return '';
  return new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export interface ProductOffer {
  offerPrice?: number | null;
  offerEndsOn?: DateValue;
}

/**
 * The price a product should show: the offer price when set and not
 * expired, otherwise the wholesale price. `wasPrice` is set only when an
 * offer is live, so templates can strike the original through.
 */
export function effectivePrice(
  p: ProductOffer,
  price: number | null | undefined,
): { price: number | null; wasPrice: number | null; offerEndsOn: string } {
  if (p.offerPrice != null && notExpired(p.offerEndsOn)) {
    return { price: p.offerPrice, wasPrice: price ?? null, offerEndsOn: isoDate(p.offerEndsOn) };
  }
  return { price: price ?? null, wasPrice: null, offerEndsOn: '' };
}

export interface OfferEntry {
  active?: boolean;
  startDate?: DateValue;
  endDate?: DateValue;
}

/** True when an offer should be shown right now. */
export function isOfferLive(o: OfferEntry): boolean {
  if (o.active === false) return false;
  if (!alreadyStarted(o.startDate)) return false;
  if (!notExpired(o.endDate)) return false;
  return true;
}

/** True when an announcement should be shown right now. */
export function isAnnouncementLive(enabled: boolean | undefined, endsOn: DateValue): boolean {
  if (!enabled) return false;
  return notExpired(endsOn);
}
