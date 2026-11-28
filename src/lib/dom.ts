// SS Accessories — tiny typed DOM helpers for inline client scripts.
// getElementById returns HTMLElement | null under strict TS; these throw a
// clear error when an expected element is missing instead of sprinkling
// null-checks through every handler.

export function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
}
