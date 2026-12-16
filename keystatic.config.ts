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
        homeCover: fields.image({
          label: 'Homepage circle image',
          description:
            'Optional. Shown only in the homepage category circle. Leave empty to use the cover image there. The category page always uses the cover/banner, never this image.',
          directory: 'src/assets/images/categories',
          publicPath: '@assets/images/categories/',
        }),
        bannerImage: fields.image({
          label: 'Category banner image',
          description:
            'Optional. A different photo from the cover — shown large at the top of the category page (mobile too). Leave empty to use the cover image.',
          directory: 'src/assets/images/categories',
          publicPath: '@assets/images/categories/',
        }),
        bannerHeadline: fields.text({
          label: 'Banner headline',
          description:
            'Optional. Shown instead of the category name in the banner. Leave empty to use the category name.',
        }),
        bannerText: fields.text({
          label: 'Banner text',
          description:
            'Optional. One line under the headline in the banner. Leave empty to use the short description.',
          multiline: true,
        }),
        seoTitle: fields.text({
          label: 'SEO title',
          description:
            'Optional. Browser tab title for the category page. Leave empty for the default.',
        }),
        seoDescription: fields.text({
          label: 'SEO description',
          description:
            'Optional. Search-result description for the category page. Leave empty for the default.',
          multiline: true,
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
        brand: fields.text({
          label: 'Brand',
          description:
            'Optional. e.g. OnePlus, Apple, realme. Used for the brand filter on category and search pages.',
        }),
        newArrival: fields.checkbox({
          label: 'New arrival',
          description: 'Show in the homepage New arrivals section.',
          defaultValue: false,
        }),
        bestSeller: fields.checkbox({
          label: 'Best seller',
          description: 'Show in the homepage Best sellers section.',
          defaultValue: false,
        }),
        offerPrice: fields.number({
          label: 'Offer price (₹)',
          description:
            'Optional. When set (and the offer end date below has not passed), the card and product page show this price with the wholesale price struck through. Leave empty when there is no offer — never invent one.',
        }),
        offerEndsOn: fields.date({
          label: 'Offer ends on',
          description:
            'Optional. The offer price stops showing after this date. Leave empty for an open-ended offer.',
        }),
        priceSlabs: fields.array(
          fields.object({
            minQty: fields.integer({
              label: 'Minimum quantity',
              description: 'e.g. 10 — this price applies from 10 pieces up.',
            }),
            price: fields.number({
              label: 'Price per piece (₹)',
            }),
          }),
          {
            label: 'Bulk price slabs',
            description:
              'Optional. Volume pricing, e.g. 10+ pieces at ₹X, 50+ at ₹Y. Shown as a table on the product page when filled.',
          },
        ),
      },
    }),

    // Promotional offers / banners. Shown on the homepage ONLY while
    // active AND inside the start/end dates. No seed offers — the owner
    // adds a real offer here when there is one; an empty list shows nothing.
    offers: collection({
      label: 'Offers',
      slugField: 'title',
      path: 'src/content/offers/*',
      format: { data: 'yaml' },
      columns: ['title', 'active'],
      schema: {
        title: fields.slug({
          name: { label: 'Offer title' },
        }),
        image: fields.image({
          label: 'Offer image',
          description:
            'Shown with the offer on the homepage. Upload here — do not paste an external image URL.',
          directory: 'src/assets/images/offers',
          publicPath: '@assets/images/offers/',
        }),
        text: fields.text({
          label: 'Offer text',
          description: 'One or two lines about the offer.',
          multiline: true,
        }),
        link: fields.text({
          label: 'Link (optional)',
          description: 'Where the offer button goes, e.g. /category/chargers/ — leave empty for no button.',
        }),
        startDate: fields.date({
          label: 'Starts on',
          description: 'Optional. The offer shows only from this date.',
        }),
        endDate: fields.date({
          label: 'Ends on',
          description: 'Optional. The offer hides itself after this date.',
        }),
        active: fields.checkbox({
          label: 'Active',
          description: 'Untick to hide the offer without deleting it.',
          defaultValue: true,
        }),
      },
    }),

    // Retailer testimonials — real ones only, added by the owner.
    // Empty list shows nothing on the site. Never invent testimonials.
    testimonials: collection({
      label: 'Testimonials',
      slugField: 'shopName',
      path: 'src/content/testimonials/*',
      format: { data: 'yaml' },
      columns: ['shopName'],
      schema: {
        shopName: fields.slug({
          name: { label: 'Retailer / shop name' },
        }),
        text: fields.text({
          label: 'What they said',
          description: 'The retailer’s own words, in plain Indian English.',
          multiline: true,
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
          description:
            'Shown as plain text in the header and footer (NOT a link) until the domain points at this site.',
          defaultValue: 'https://ssaccessories.in',
        }),
        announcementText: fields.text({
          label: 'Announcement bar text',
          description:
            'Optional. One short line shown in a bar above the header on every page — e.g. "Wholesale only — for retailers". Leave empty for no bar.',
        }),
        announcementLink: fields.text({
          label: 'Announcement bar link',
          description:
            'Optional. Where the announcement text links to, e.g. /search — leave empty for no link.',
        }),
        announcementEnabled: fields.checkbox({
          label: 'Show announcement bar',
          description: 'Tick to show the announcement bar (needs text above).',
          defaultValue: false,
        }),
        announcementEndsOn: fields.date({
          label: 'Announcement ends on',
          description:
            'Optional. The bar hides itself after this date. Leave empty to show it until you switch it off.',
        }),
        gstNumber: fields.text({
          label: 'GST number (GSTIN)',
          description:
            'Optional. Shown in the footer contact list when filled. Leave empty until the owner provides it — never invent one.',
        }),
        shopPhotos: fields.array(
          fields.image({
            label: 'Shop photo',
            description: 'Real photos of the shop — shown on the About page.',
            directory: 'src/assets/images/shop',
            publicPath: '@assets/images/shop/',
          }),
          {
            label: 'Shop photos',
            description:
              'Optional. Real photos of the shop (not stock photos). Shown on the About page when filled.',
          },
        ),
        instagramUrl: fields.text({
          label: 'Instagram URL',
          description: 'Optional. Shown as an icon in the footer when filled.',
        }),
        facebookUrl: fields.text({
          label: 'Facebook URL',
          description: 'Optional. Shown as an icon in the footer when filled.',
        }),
        youtubeUrl: fields.text({
          label: 'YouTube URL',
          description: 'Optional. Shown as an icon in the footer when filled.',
        }),
      },
    }),

    // Homepage content — everything the owner should be able to change
    // without touching code: hero banner, section toggles, Why/How copy,
    // WhatsApp CTA banner. Empty arrays fall back to the current copy.
    homepage: singleton({
      label: 'Homepage',
      path: 'src/content/homepage',
      schema: {
        heroImage: fields.image({
          label: 'Hero banner image',
          description:
            'Shown next to the headline on the homepage. A real photo of the shop or a product — never a stock or AI image. Leave empty for the text-only hero.',
          directory: 'src/assets/images/homepage',
          publicPath: '@assets/images/homepage/',
        }),
        heroTitle: fields.text({
          label: 'Hero headline',
          defaultValue: 'Mobile & Electrical Accessories at Wholesale Prices',
        }),
        heroSubtitle: fields.text({
          label: 'Hero subtext',
          description: 'One or two lines under the headline.',
          multiline: true,
          defaultValue:
            'For retailers — browse the catalogue, fill your cart, and order on WhatsApp. Every order is confirmed on the phone.',
        }),
        heroButtonText: fields.text({
          label: 'Hero button text',
          defaultValue: 'Browse all products',
        }),
        heroButtonLink: fields.text({
          label: 'Hero button link',
          defaultValue: '/search',
        }),
        heroEnabled: fields.checkbox({
          label: 'Show hero section',
          description: 'Untick to hide the whole hero section.',
          defaultValue: true,
        }),
        showFeatured: fields.checkbox({
          label: 'Show Featured products',
          defaultValue: true,
        }),
        showNewArrivals: fields.checkbox({
          label: 'Show New arrivals',
          defaultValue: true,
        }),
        showBestSellers: fields.checkbox({
          label: 'Show Best sellers',
          defaultValue: true,
        }),
        showWhy: fields.checkbox({
          label: 'Show "Why SS Accessories"',
          defaultValue: true,
        }),
        showHow: fields.checkbox({
          label: 'Show "How ordering works"',
          defaultValue: true,
        }),
        showCta: fields.checkbox({
          label: 'Show WhatsApp CTA banner',
          defaultValue: true,
        }),
        whyTitle: fields.text({
          label: '"Why" section heading',
          defaultValue: 'Why SS Accessories',
        }),
        whyCards: fields.array(
          fields.object({
            icon: fields.select({
              label: 'Icon',
              options: [
                { label: 'Rupee (pricing)', value: 'inr' },
                { label: 'WhatsApp', value: 'whatsapp' },
                { label: 'Phone', value: 'phone' },
                { label: 'Location pin', value: 'pin' },
              ],
              defaultValue: 'inr',
            }),
            title: fields.text({ label: 'Card title' }),
            text: fields.text({
              label: 'Card text',
              multiline: true,
            }),
          }),
          {
            label: '"Why" cards',
            description: 'Shown in the Why section. Leave empty to use the default four cards.',
          },
        ),
        howTitle: fields.text({
          label: '"How" section heading',
          defaultValue: 'How ordering works',
        }),
        howSteps: fields.array(
          fields.object({
            title: fields.text({ label: 'Step title' }),
            text: fields.text({
              label: 'Step text',
              multiline: true,
            }),
          }),
          {
            label: '"How" steps',
            description: 'Shown in the How section. Leave empty to use the default three steps.',
          },
        ),
        ctaHeading: fields.text({
          label: 'WhatsApp CTA heading',
          defaultValue: 'Placing a bulk order? Send it on WhatsApp.',
        }),
        ctaText: fields.text({
          label: 'WhatsApp CTA text',
          description: 'One or two lines under the heading.',
          multiline: true,
          defaultValue:
            'Pick products from the catalogue, fill your cart, and send your order straight to the shop on WhatsApp.',
        }),
      },
    }),
  },
});
