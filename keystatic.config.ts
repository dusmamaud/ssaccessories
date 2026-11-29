// SS Accessories — Keystatic CMS configuration
// Stack: Astro + Keystatic (Cloud mode). The admin UI runs on Keystatic Cloud;
// local files in src/content/ are only the build input (what the site renders).
//
// ── Cloud project ──────────────────────────────────────────────────────────
// Keystatic Cloud project: 'kumbuildcms/ssaccessories' (team kumbuildcms).
// Created by the user 2026-11-28. Linked repo: dusmamaud/ssaccessories.
// Primary URL: https://ssaccessories.pages.dev
// The public site builds and deploys from the local src/content files
// regardless; /keystatic needs this Cloud project to exist (it does now).
// Do NOT invite the client until the user says so.
// Local tip: to try the admin UI without Cloud, temporarily change
// `kind: 'cloud'` to `kind: 'local'` and remove the `cloud` block.
//
// ── Images ─────────────────────────────────────────────────────────────────
// Product/category images are stored in the repo under src/assets/images/*
// so Astro's <Image /> can optimise them (WebP + resize). This follows
// Keystatic's official Astro-images recipe:
// https://keystatic.com/docs/recipes/astro-images
// NEVER paste a direct URL to somebody else's image (hotlinking).
//
// ── Rule ───────────────────────────────────────────────────────────────────
// Every field the owner should control lives here — no hardcoded shop phone,
// address, WhatsApp number or prices in components. Those live in the
// `siteSettings` singleton below. Phone/address are EMPTY until the owner
// provides them — do not invent them.

import { config, fields, collection, singleton } from '@keystatic/core';

const productImage = (label: string, description: string) =>
  fields.image({
    label,
    description,
    directory: 'src/assets/images/products',
    publicPath: '@assets/images/products/',
  });

export default config({
  storage: {
    kind: 'cloud',
  },
  cloud: {
    // Keystatic Cloud project 'kumbuildcms/ssaccessories'.
    // Primary URL: https://ssaccessories.pages.dev
    project: 'kumbuildcms/ssaccessories',
  },
  collections: {
    categories: collection({
      label: 'Categories',
      slugField: 'name',
      path: 'src/content/categories/*',
      format: { data: 'yaml' },
      columns: ['name'],
      schema: {
        name: fields.slug({
          name: { label: 'Category name' },
        }),
        description: fields.text({
          label: 'Short description',
          description: 'Optional. Shown under the category name on its page.',
          multiline: true,
        }),
        cover: fields.image({
          label: 'Cover image',
          description:
            'Shown on the homepage category tile. Upload here — do not paste an external image URL.',
          directory: 'src/assets/images/categories',
          publicPath: '@assets/images/categories/',
        }),
      },
    }),

    products: collection({
      label: 'Products',
      slugField: 'name',
      path: 'src/content/products/*',
      format: { data: 'yaml' },
      columns: ['name', 'category', 'price', 'inStock'],
      schema: {
        name: fields.slug({
          name: { label: 'Product name' },
        }),
        category: fields.relationship({
          label: 'Category',
          description: 'Which category tile this product appears under.',
          collection: 'categories',
        }),
        // Wholesale price in ₹. Leave EMPTY when the price is "on request"
        // (no MRP on the box yet) — the site shows "Price on request" and
        // never invents a price.
        price: fields.number({
          label: 'Wholesale price (₹)',
          description:
            'Leave empty for "Price on request". This is the retailer (wholesale) price, not MRP.',
        }),
        mrp: fields.number({
          label: 'MRP (₹)',
          description:
            'Optional. Only when printed on the box. Shown as a small note on the product page — never on cards.',
        }),
        moq: fields.integer({
          label: 'MOQ (minimum order quantity)',
          description:
            'Optional. Shown on the product card and product page when set (like Quicksell), e.g. MOQ: 10.',
        }),
        description: fields.text({
          label: 'Short description',
          description: '1–2 lines shown on the product page.',
          multiline: true,
        }),
        specs: fields.text({
          label: 'Specifications',
          description: 'One spec per line. Shown collapsed under "Specifications" on the product page.',
          multiline: true,
        }),
        photo: productImage(
          'Main photo',
          'Square product photo for cards and the detail page.',
        ),
        gallery: fields.array(
          productImage('Photo', 'Extra photo shown in the detail gallery.'),
          {
            label: 'More photos',
            description: 'Optional extra photos (e.g. back of the box).',
          },
        ),
        inStock: fields.checkbox({
          label: 'In stock',
          description: 'Untick to hide the Add to Cart button (shows "Out of stock").',
          defaultValue: true,
        }),
        featured: fields.checkbox({
          label: 'Featured on homepage',
          description: 'Show in the homepage Featured products section.',
          defaultValue: false,
        }),
      },
    }),

    // Static informational pages (About, Privacy Policy, Terms, Disclaimer,
    // Cookie Policy). Rendered by src/pages/[slug].astro — the URL is the
    // file name (e.g. src/content/pages/terms.mdoc → /terms). The owner
    // edits the text in Keystatic; no page text is hardcoded in components.
    pages: collection({
      label: 'Pages',
      slugField: 'title',
      path: 'src/content/pages/*',
      format: { contentField: 'body' },
      entryLayout: 'content',
      columns: ['title'],
      schema: {
        title: fields.slug({
          name: { label: 'Page title' },
        }),
        body: fields.markdoc({
          label: 'Page content',
          description:
            'The page text. The file name decides the URL — e.g. "terms" for /terms. Keep it in plain Indian English.',
        }),
      },
    }),
  },

  singletons: {
    siteSettings: singleton({
      label: 'Site Settings',
      // No trailing slash → stored as a single file: src/content/site-settings.yaml
      path: 'src/content/site-settings',
      schema: {
        shopName: fields.text({ label: 'Shop name', defaultValue: 'SS Accessories' }),
        tagline: fields.text({
          label: 'Tagline',
          defaultValue: 'Wholesale Mobile & Electrical Accessories',
        }),
        // EMPTY until the owner provides the real number — do not invent one.
        whatsappNumber: fields.text({
          label: 'Owner WhatsApp number',
          description:
            'E.164 WITHOUT the + sign, e.g. 919XXXXXXXXX. Orders are sent here via wa.me. Leave empty until the owner provides it — the site then shows the order summary on screen instead of a broken link.',
        }),
        phone: fields.text({
          label: 'Shop phone',
          description: 'Shown in the header/footer. Leave empty until provided.',
        }),
        phone2: fields.text({
          label: 'Second shop phone (optional)',
          description:
            'Shown in the footer contact list. Leave empty if there is no second number.',
        }),
        address: fields.text({
          label: 'Shop address',
          description: 'Shown in the footer. Leave empty until provided.',
          multiline: true,
        }),
        email: fields.text({
          label: 'Contact email',
          description: 'Shown in the footer. Leave empty until provided.',
        }),
        footerAbout: fields.text({
          label: 'Footer About text',
          description: 'Short intro shown in the footer.',
          multiline: true,
          defaultValue:
            'SS Accessories is a wholesale shop for mobile accessories and electrical accessories. Retailers can browse the catalogue, add products to a cart and place an order — the shop confirms every order on the phone.',
        }),
        mapsLink: fields.text({
          label: 'Google Maps link',
          description:
            'Paste the Google Maps link of the shop here — Maps app → Share → Copy link. For the EXACT shop pin: long-press the shop on the map, tap "Dropped pin", then Share → Copy link and paste it here. Any Maps link works (short link, share link or full embed link). Leave empty to keep the current area map (Gerukabari, Bijni).',
          defaultValue:
            'https://maps.google.com/maps?q=Gerukabari,+Bijni,+Bongaigaon,+Assam+783390&output=embed',
        }),
        footerTrustPoints: fields.text({
          label: 'Footer trust points',
          description:
            'One point per line. Shown as a tick list in the footer brand column.',
          multiline: true,
          defaultValue: [
            'Wholesale only — prices are retailer (wholesale) prices',
            'Payment is arranged directly with the shop',
            'Every order is confirmed on the phone',
            'Your cart is linked to your WhatsApp number',
          ].join('\n'),
        }),
        footerVisitText: fields.text({
          label: 'Visit our shop text',
          description: 'Text shown next to the Google Map in the footer.',
          multiline: true,
          defaultValue:
            'Wholesale mobile & electrical accessories, Gerukabari, Bijni. Visit the shop or order on WhatsApp — every order is confirmed on the phone.',
        }),
        footerCredit: fields.text({
          label: 'Footer credit line',
          description: 'Second line of the footer bottom bar.',
          defaultValue: 'Powered by Kumbuild',
        }),
        websiteUrl: fields.text({
          label: 'Website address',
          description: 'Shown as a link in the footer contact column.',
          defaultValue: 'https://ssaccessories.in',
        }),
      },
    }),
  },
});
