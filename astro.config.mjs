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
  site: 'https://ssaccessories.pages.dev',
  integrations: [
    // React + Markdoc are REQUIRED by Keystatic (official install guide:
    // https://keystatic.com/docs/installation-astro). The /keystatic admin
    // page is a React component (<Keystatic client:only="react" />); without
    // @astrojs/react the worker throws "NoMatchingRenderer: Unable to render
    // `Keystatic`" and /keystatic returns an empty page.
    react(),
    markdoc(),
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
