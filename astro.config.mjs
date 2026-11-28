// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import keystatic from '@keystatic/astro';
import cloudflare from '@astrojs/cloudflare';

// https://astro.build/config
export default defineConfig({
  site: 'https://ssaccessories.pages.dev',
  integrations: [
    keystatic(),
    sitemap(),
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  // The Cloudflare adapter is needed because the Keystatic admin UI
  // (/keystatic) runs server-side. Public pages stay fully static.
  adapter: cloudflare(),
});
