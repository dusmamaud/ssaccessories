// SS Accessories — Google Maps link resolver (server-side only, no Astro deps).
// The shop owner pastes ANY Google Maps link into Keystatic → Site Settings
// → "Google Maps link" (Maps app → Share → Copy link). This turns it into
// the three URLs the footer needs: the embed iframe src, "View larger map"
// and "Get directions".
//
// The map is NEVER blank: every format the owner might paste is handled,
// and anything unknown falls back to the shop area map while the pasted link
// itself is still used for view/directions (the browser resolves it to the
// exact place). Formats handled:
//   - full embed URL (output=embed or /maps/embed) → used as-is for the iframe
//   - share link with @lat,lng, q=lat,lng, ll=, or !3d/!4d (pb) coords →
//     embed + directions built from the exact coordinates
//   - search link with q=/query= place name → embed built from that query
//   - short link (maps.app.goo.gl) or place link without coords → area map
//     in the iframe, pasted link itself for view/directions
//   - plain address text (no URL) → treated as a search query
//   - empty → the current area map (Gerukabari, Bijni)

export const DEFAULT_MAP_QUERY = 'Gerukabari, Bijni, Bongaigaon, Assam 783390';

export interface MapLinks {
  embedUrl: string;
  viewUrl: string;
  directionsUrl: string;
}

const AT_COORDS_RE = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/;
// Canonical embed pb param: !3d<lat>!4d<lng> marks the place.
const PB_MARKER_RE = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/;
// pb map-centre form: !2d<lng>!3d<lat>.
const PB_CENTRE_RE = /!2d(-?\d+(?:\.\d+)?)!3d(-?\d+(?:\.\d+)?)/;
const COORD_PAIR_RE = /^(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)$/;

function linksFromQuery(query: string): MapLinks {
  const q = encodeURIComponent(query);
  return {
    embedUrl: `https://maps.google.com/maps?q=${q}&output=embed`,
    viewUrl: `https://www.google.com/maps?q=${q}`,
    directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${q}`,
  };
}

function linksFromCoords(lat: string, lng: string): MapLinks {
  const q = `${lat},${lng}`;
  const enc = encodeURIComponent(q);
  return {
    embedUrl: `https://maps.google.com/maps?q=${enc}&output=embed`,
    viewUrl: `https://www.google.com/maps?q=${enc}`,
    directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${enc}`,
  };
}

function defaultLinks(): MapLinks {
  return linksFromQuery(DEFAULT_MAP_QUERY);
}

function queryParam(url: string, name: string): string | null {
  try {
    return new URL(url).searchParams.get(name);
  } catch {
    return null;
  }
}

function extractCoords(text: string): { lat: string; lng: string } | null {
  const at = AT_COORDS_RE.exec(text);
  if (at) return { lat: at[1], lng: at[2] };
  const marker = PB_MARKER_RE.exec(text);
  if (marker) return { lat: marker[1], lng: marker[2] };
  const centre = PB_CENTRE_RE.exec(text);
  if (centre) return { lat: centre[2], lng: centre[1] };
  // q= / ll= / destination= / center= holding "lat,lng".
  for (const name of ['q', 'll', 'destination', 'center']) {
    const v = queryParam(text, name);
    if (v) {
      const m = COORD_PAIR_RE.exec(v.trim());
      if (m) return { lat: m[1], lng: m[2] };
    }
  }
  return null;
}

export function resolveMapLinks(raw: string | undefined | null): MapLinks {
  const link = (raw ?? '').trim();
  if (!link) return defaultLinks();

  // Not a URL at all — the owner typed an address or place name instead.
  if (!/^https?:\/\//i.test(link)) return linksFromQuery(link);

  // 1. Already a full embed URL → use it as-is for the iframe.
  if (/output=embed/i.test(link) || /\/maps\/embed/i.test(link)) {
    const coords = extractCoords(link);
    if (coords) {
      const c = linksFromCoords(coords.lat, coords.lng);
      return { embedUrl: link, viewUrl: c.viewUrl, directionsUrl: c.directionsUrl };
    }
    const q = queryParam(link, 'q') ?? queryParam(link, 'query');
    if (q) {
      const fromQ = linksFromQuery(q);
      return { embedUrl: link, viewUrl: fromQ.viewUrl, directionsUrl: fromQ.directionsUrl };
    }
    // Opaque embed (pb= only): open the pasted link itself for view/directions.
    return { embedUrl: link, viewUrl: link, directionsUrl: link };
  }

  // 2. Coordinates anywhere in the link.
  const coords = extractCoords(link);
  if (coords) {
    const c = linksFromCoords(coords.lat, coords.lng);
    return { embedUrl: c.embedUrl, viewUrl: link, directionsUrl: c.directionsUrl };
  }

  // 3. A search query in the link (q= / query= place name).
  const q = queryParam(link, 'q') ?? queryParam(link, 'query');
  if (q) {
    const fromQ = linksFromQuery(q);
    return { embedUrl: fromQ.embedUrl, viewUrl: link, directionsUrl: fromQ.directionsUrl };
  }

  // 4. Anything else (short link maps.app.goo.gl, place link without
  // coords): keep the area map in the iframe, but view/directions open the
  // pasted link itself — the browser resolves it to the exact place.
  const d = defaultLinks();
  return { embedUrl: d.embedUrl, viewUrl: link, directionsUrl: link };
}
