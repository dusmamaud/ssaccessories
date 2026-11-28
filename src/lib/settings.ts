// SS Accessories — shared server-side helpers (Astro pages only).
import { getCollection } from 'astro:content';
import type { CollectionEntry } from 'astro:content';

export type Settings = CollectionEntry<'siteSettings'>['data'];

let cached: Settings | null = null;

/** The single site-settings entry (src/content/site-settings.yaml). */
export async function getSettings(): Promise<Settings> {
  if (cached) return cached;
  const all = await getCollection('siteSettings');
  cached = all[0]?.data ?? {
    shopName: 'SS Accessories',
  };
  return cached;
}

/** Owner WhatsApp number in E.164 without '+', or '' when not set. */
export function ownerWhatsApp(settings: Settings): string {
  return (settings.whatsappNumber ?? '').replace(/[^0-9]/g, '');
}

export function formatINR(n: number): string {
  return '₹' + n.toLocaleString('en-IN');
}
