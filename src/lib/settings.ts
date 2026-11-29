// SS Accessories — shared server-side helpers (Astro pages only).
import { getCollection } from 'astro:content';
import type { CollectionEntry } from 'astro:content';

export type Settings = CollectionEntry<'siteSettings'>['data'];
export type Homepage = CollectionEntry<'homepage'>['data'];

let cached: Settings | null = null;
let cachedHomepage: Homepage | null = null;

/** The single site-settings entry (src/content/site-settings.yaml). */
export async function getSettings(): Promise<Settings> {
  if (cached) return cached;
  const all = await getCollection('siteSettings');
  cached = all[0]?.data ?? {
    shopName: 'SS Accessories',
  };
  return cached;
}

/** The single homepage entry (src/content/homepage.yaml). */
export async function getHomepage(): Promise<Homepage> {
  if (cachedHomepage) return cachedHomepage;
  const all = await getCollection('homepage');
  cachedHomepage = all[0]?.data ?? {
    heroEnabled: true,
    showFeatured: true,
    showNewArrivals: true,
    showBestSellers: true,
    showWhy: true,
    showHow: true,
    showCta: true,
    whyCards: [],
    howSteps: [],
  };
  return cachedHomepage;
}

/** Owner WhatsApp number in E.164 without '+', or '' when not set. */
export function ownerWhatsApp(settings: Settings): string {
  return (settings.whatsappNumber ?? '').replace(/[^0-9]/g, '');
}

/** Indian 10-digit number as '+91 80895 69299'; anything else as-is. */
export function formatPhoneDisplay(raw: string | undefined): string {
  const digits = (raw ?? '').replace(/[^0-9]/g, '');
  const d = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  if (d.length === 10) return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
  return raw ?? '';
}

/** tel: link for an Indian number, e.g. 'tel:+918089569299'. */
export function phoneTelLink(raw: string | undefined): string {
  const digits = (raw ?? '').replace(/[^0-9]/g, '');
  const d = digits.length === 10 ? `91${digits}` : digits;
  return `tel:+${d}`;
}

export function formatINR(n: number): string {
  return '₹' + n.toLocaleString('en-IN');
}
