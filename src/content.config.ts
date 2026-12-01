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

// Keystatic writes an empty number field as YAML `.nan` (NaN). A bare
// z.number() rejects NaN, so ONE cleared field used to fail the whole
// build (and block every deploy). Coerce NaN to "absent" for optional
// numbers instead — an empty MRP/MOQ/price simply means "not set".
const optionalNumber = () =>
  z.preprocess(
    (v) => (typeof v === 'number' && Number.isNaN(v) ? undefined : v),
    z.number().optional(),
  );
const optionalInt = () =>
  z.preprocess(
    (v) => (typeof v === 'number' && Number.isNaN(v) ? undefined : v),
    z.number().int().optional(),
  );

const categories = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/categories' }),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      slug: z.string().optional(),
      description: z.string().optional(),
      cover: image().optional(),
      // Homepage circle image only — the category detail page keeps
      // using `cover` (banner fallback + OG image). When set, the
      // homepage circle shows homeCover and the detail page is untouched.
      homeCover: image().optional(),
      bannerImage: image().optional(),
      bannerHeadline: z.string().optional(),
      bannerText: z.string().optional(),
      seoTitle: z.string().optional(),
      seoDescription: z.string().optional(),
    }),
});

const products = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/products' }),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      slug: z.string().optional(),
      category: z.string(),
      price: optionalNumber(),
      mrp: optionalNumber(),
      moq: optionalInt(),
      description: z.string().optional(),
      specs: z.string().optional(),
      photo: image().optional(),
      gallery: z.array(image()).optional().default([]),
      inStock: z.boolean().default(true),
      featured: z.boolean().default(false),
      brand: z.string().optional(),
      newArrival: z.boolean().default(false),
      bestSeller: z.boolean().default(false),
      offerPrice: optionalNumber(),
      offerEndsOn: z.coerce.date().optional(),
      priceSlabs: z
        .preprocess(
          // Drop any slab whose qty/price is NaN (cleared Keystatic field).
          (v) =>
            Array.isArray(v)
              ? v.filter(
                  (s) =>
                    s &&
                    typeof s === 'object' &&
                    Number.isFinite((s as { minQty?: unknown }).minQty) &&
                    Number.isFinite((s as { price?: unknown }).price),
                )
              : v,
          z
            .array(z.object({ minQty: z.number().int(), price: z.number() }))
            .optional()
            .default([]),
        ),
    }),
});

const offers = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/offers' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      slug: z.string().optional(),
      image: image().optional(),
      text: z.string().optional(),
      link: z.string().optional(),
      startDate: z.coerce.date().optional(),
      endDate: z.coerce.date().optional(),
      active: z.boolean().default(true),
    }),
});

const testimonials = defineCollection({
  loader: glob({ pattern: '**/*.yaml', base: './src/content/testimonials' }),
  schema: z.object({
    shopName: z.string(),
    slug: z.string().optional(),
    text: z.string(),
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
  schema: ({ image }) =>
    z.object({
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
      announcementText: z.string().optional(),
      announcementLink: z.string().optional(),
      announcementEnabled: z.boolean().default(false),
      announcementEndsOn: z.coerce.date().optional(),
      gstNumber: z.string().optional(),
      shopPhotos: z.array(image()).optional().default([]),
      instagramUrl: z.string().optional(),
      facebookUrl: z.string().optional(),
      youtubeUrl: z.string().optional(),
    }),
});

const homepage = defineCollection({
  loader: glob({ pattern: 'homepage.yaml', base: './src/content' }),
  schema: ({ image }) =>
    z.object({
      heroImage: image().optional(),
      heroTitle: z.string().optional(),
      heroSubtitle: z.string().optional(),
      heroButtonText: z.string().optional(),
      heroButtonLink: z.string().optional(),
      heroEnabled: z.boolean().default(true),
      showFeatured: z.boolean().default(true),
      showNewArrivals: z.boolean().default(true),
      showBestSellers: z.boolean().default(true),
      showWhy: z.boolean().default(true),
      showHow: z.boolean().default(true),
      showCta: z.boolean().default(true),
      whyTitle: z.string().optional(),
      whyCards: z
        .array(
          z.object({
            icon: z.string().optional(),
            title: z.string(),
            text: z.string(),
          }),
        )
        .optional()
        .default([]),
      howTitle: z.string().optional(),
      howSteps: z
        .array(z.object({ title: z.string(), text: z.string() }))
        .optional()
        .default([]),
      ctaHeading: z.string().optional(),
      ctaText: z.string().optional(),
    }),
});

export const collections = {
  categories,
  products,
  pages,
  siteSettings,
  offers,
  testimonials,
  homepage,
};
