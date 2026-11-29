// SS Accessories — Astro content collections.
// Mirrors the Keystatic schema in keystatic.config.ts so Astro can list and
// render the same files. Keep the two files in sync: a field renamed in one
// and not the other breaks the build (by design — fail fast, not silently).
//
// NOTE: Keystatic does NOT write a `slug` value into frontmatter — the slug
// lives in the filename. Templates derive the URL slug from the entry id:
//   const slug = entry.id; // 'oneplus-bullets-z2-anc'
// `slug` is OPTIONAL in the schema below in case a future Keystatic version
// ever writes it into frontmatter.
//
// Images: `fields.image` stores '@assets/images/products/<file>' (with the
// `@assets/*` path alias in tsconfig.json) and Astro's image() helper
// resolves it to image metadata for <Image /> (automatic WebP + resize).
// Keystatic docs, "Astro images" recipe:
// https://keystatic.com/docs/recipes/astro-images
//
// Relationship: Keystatic `fields.relationship` stores the related entry's
// slug as a plain string, so `category` is z.string() here.

import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const categories = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/categories' }),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      slug: z.string().optional(),
      description: z.string().optional(),
      cover: image().optional(),
    }),
});

const products = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/products' }),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      slug: z.string().optional(),
      category: z.string(),
      price: z.number().optional(),
      mrp: z.number().optional(),
      moq: z.number().int().optional(),
      description: z.string().optional(),
      specs: z.string().optional(),
      photo: image().optional(),
      gallery: z.array(image()).optional().default([]),
      inStock: z.boolean().default(true),
      featured: z.boolean().default(false),
    }),
});

const pages = defineCollection({
  loader: glob({ pattern: '**/*.mdoc', base: './src/content/pages' }),
  schema: z.object({
    title: z.string(),
    // See "Slug" note above: Keystatic stores the slug in the filename,
    // not in frontmatter. Derive it from the entry id in templates.
    slug: z.string().optional(),
  }),
});

const siteSettings = defineCollection({
  loader: glob({ pattern: 'site-settings.yaml', base: './src/content' }),
  schema: z.object({
    shopName: z.string().default('SS Accessories'),
    tagline: z.string().optional(),
    whatsappNumber: z.string().optional(),
    phone: z.string().optional(),
    phone2: z.string().optional(),
    address: z.string().optional(),
    email: z.string().optional(),
    footerAbout: z.string().optional(),
    mapsLink: z.string().optional(),
    footerTrustPoints: z.string().optional(),
    footerVisitText: z.string().optional(),
    footerCredit: z.string().optional(),
    websiteUrl: z.string().optional(),
  }),
});

export const collections = { categories, products, pages, siteSettings };
