# Scentivity — Revert NEW holiday price discounts only (7 Dec 2026)

This package removes the added GH₵10 / GH₵20 Card/MoMo discounts, crossed-out old prices, and extra discount notices. It **keeps** Card and MoMo only, standard product prices, existing combo/bundle pricing, the regular holiday promotion caption/marquee, and the homepage video reliability patch.

## Important: update both the FRONTEND and the NETLIFY FUNCTION
Just removing sale prices from HTML does **NOT** restore regular Paystack charges. The checkout server function must be updated too. Confirm a test payment is charged the catalog price before reopening for customers.

## For sites where you ALREADY uploaded the previous holiday discount patch
1. In GitHub root, replace `scentivity-stock-safe-checkout-20260805.js` with this version.
2. Replace `netlify/functions/create-paystack-checkout.js` with this version; BACK UP AND COMPARE YOUR CURRENT LIVE CODE FIRST. This version reads current product data from GitHub and validates prices/stock. Only Card and MoMo are accepted. Built-in combo/bundle deals are not altered.
3. Update your **CURRENT** `index.html` and `product.html` rather than overwriting newer versions:
   - Remove the `<link>` loading `scentivity-online-holiday-sale-20261207.css`.
   - Remove the `<script>` loading `scentivity-online-holiday-sale-20261207.js`.
   - In `index.html`, change `Pay securely with Card or MoMo and enjoy the holiday discount.` to `Pay securely with Card or MoMo.`
   - Add the new `scentivity-holiday-announcement-desktop-fix-20261207.css` link to the HTML `<head>` (already shown in the reference HTML files); this retains the desktop notice visibility fix.
   - In `index.html`, update the stock checkout script URL query to `?v=regular-prices-20261207` (see included HTML for the exact example).
   - The full `index.html` and `product.html` included are based on the previous patch and are **REFERENCE COPIES**; do not overwrite newer GitHub files without checking diffs.
4. Keep `scentivity-holiday-break-2026.js`, the holiday CSS, and the two `scentivity-video-reliable-20261207` files unchanged. They retain the holiday caption and video fixes. They're in the ZIP for completeness.
5. Upload `scentivity-holiday-announcement-desktop-fix-20261207.css` to the repository root so the desktop announcement remains visible. Optionally delete the two unused `scentivity-online-holiday-sale-20261207.js/.css` files from GitHub after verifying both HTML files no longer reference them.
6. Commit `Remove special Card MoMo holiday price discounts`; let Netlify redeploy.
7. Hard refresh on desktop/mobile and check regular prices on cards, product page, cart and actual Paystack charge.

## If you DID NOT upload the previous discount patch
You don't need to roll back discount code that was never installed. Keep your current checkout function and ensure it still charges your existing regular prices; only use the holiday caption/video pieces if desired.

## Never upload/overwrite
- `data/products.json`
- `assets/` or `assets/products/uploads/`
- `admin/config.yml`
- `netlify/functions/paystack-stock-webhook.js`
- `data/paystack-stock-processed.json`

The existing bundle-builder discounts are NOT removed by this patch, because those were already part of Scentivity before the GH₵10/GH₵20 promotion.
