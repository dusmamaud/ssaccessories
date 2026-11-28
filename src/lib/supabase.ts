// SS Accessories — Supabase client (browser only).
// Reads PUBLIC_SUPABASE_URL + PUBLIC_SUPABASE_ANON_KEY from the environment.
// When they are missing (no Supabase project yet), every call degrades
// gracefully: orders still go through via WhatsApp and /admin shows a
// "not configured" state instead of crashing.
//
// Order placement uses the SECURITY DEFINER `place_order` RPC (see
// supabase/migrations/0001_orders.sql): one atomic call that upserts the
// retailer and inserts the order + items. Anonymous users can EXECUTE the
// RPC but cannot SELECT orders — a retailer sees their own orders through
// the `get_my_orders` RPC, and the owner signs in (Supabase Auth) for
// /admin and the Android app.

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_CONFIGURED = Boolean(
  import.meta.env.PUBLIC_SUPABASE_URL && import.meta.env.PUBLIC_SUPABASE_ANON_KEY,
);

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!SUPABASE_CONFIGURED) return null;
  if (!client) {
    client = createClient(
      import.meta.env.PUBLIC_SUPABASE_URL as string,
      import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string,
    );
  }
  return client;
}

export interface OrderLine {
  slug: string;
  name: string;
  price: number | null;
  qty: number;
}

export interface PlaceOrderInput {
  name: string;
  shopName: string;
  phone: string; // E.164 without '+', e.g. 919XXXXXXXXX
  items: OrderLine[];
  total: number; // total of priced items only
}

/**
 * Save the order in Supabase. Returns the order id, or null when Supabase
 * is not configured / the call fails (the caller still sends the order via
 * WhatsApp in that case — the order is never lost).
 */
export async function placeOrder(input: PlaceOrderInput): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.rpc('place_order', {
      p_name: input.name,
      p_phone: input.phone,
      p_shop_name: input.shopName || null,
      p_items: input.items.map((i) => ({
        product_name: i.name,
        price: i.price,
        qty: i.qty,
      })),
      p_total: input.total,
    });
    if (error) {
      console.error('place_order failed:', error.message);
      return null;
    }
    return (data as string | null) ?? null;
  } catch (err) {
    console.error('place_order failed:', err);
    return null;
  }
}

export interface MyOrderItem {
  product_name: string;
  price: number | null;
  qty: number;
}

export interface MyOrder {
  id: string;
  status: string;
  total_amount: number;
  created_at: string;
  items: MyOrderItem[];
}

/** Orders for one retailer, looked up by their WhatsApp number. */
export async function getMyOrders(phone: string): Promise<MyOrder[] | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('get_my_orders', { p_phone: phone });
  if (error) {
    console.error('get_my_orders failed:', error.message);
    return null;
  }
  return (data as MyOrder[]) ?? [];
}
