// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import react from '@astrojs/react';
import markdoc from '@astrojs/markdoc';
import keystatic from '@keystatic/astro';
import cloudflare from '@astrojs/cloudflare';

// https://astro.build/config
export default defineConfig({
  site: 'https://ssaccessories.in',
  // Prefetch product pages on hover (the default strategy). Only links
  // that carry data-astro-prefetch are prefetched — prefetchAll stays
  // OFF, so a 90-link category grid costs nothing until a link is
  // hovered, and no grid link uses the viewport strategy.
  prefetch: true,
  integrations: [
    // React + Markdoc are REQUIRED by Keystatic (official install guide:
    // https://keystatic.com/docs/installation-astro). The /keystatic admin
    // page is a React component (<Keystatic client:only="react" />); without
    // @astrojs/react the worker throws "NoMatchingRenderer: Unable to render
    // `Keystatic`" and /keystatic returns an empty page.
    react(),
    markdoc(),
    keystatic(),
    sitemap({
      // Account / checkout / utility pages do not belong in search results.
      filter: (page) =>
        !/\/(admin|login|signup|my-orders|account|cart|order-success|offline|keystatic|auth)(\/|$)/.test(
          new URL(page).pathname,
        ),
    }),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  // The Cloudflare adapter is needed because the Keystatic admin UI
  // (/keystatic) runs server-side. Public pages stay fully static.
  adapter: cloudflare(),
});
