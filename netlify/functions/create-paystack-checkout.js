// Scentivity: server-verified holiday discount, 07 December 2026.
// Card/MoMo: GHS10 off a single regular product priced below GHS70;
// GHS20 off a regular product priced GHS70 or more. No additional
// discount for pre-discounted combos/custom bundles. Only Card and MoMo accepted.
'use strict';
const PAYSTACK_INITIALIZE_URL = 'https://api.paystack.co/transaction/initialize';
const PRODUCTS_PATH = 'data/products.json';
const MIN_UNIT_PRICE_GHS = 1; // avoid free/negative checkout lines

function jsonResponse(statusCode, body) {
  return { statusCode, headers: {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
  }, body: JSON.stringify(body) };
}
function cleanText(value) { return String(value == null ? '' : value).replace(/[<>]/g, '').trim(); }
function normalize(value) { return cleanText(value).toLowerCase().replace(/\s+/g,' '); }
function slugify(value) { return cleanText(value).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,''); }
function productKey(product, index) { return slugify(`${product.name || 'product'}-${product.size || ''}-${product.price || ''}-${index}`) || `product-${index}`; }
function money(raw) { const value = String(raw == null ? '' : raw).replace(/,/g, '').match(/\d+(?:\.\d+)?/); return value ? Number(value[0]) : NaN; }
function toPesewas(ghs) { return Math.round(ghs * 100); }
function hasStockField(product) { return ['availableQuantity','stockQuantity','quantityAvailable','stock'].some(k => Object.prototype.hasOwnProperty.call(product,k)); }
function getStock(product) {
  if (!hasStockField(product)) return null;
  const raw = product.availableQuantity ?? product.stockQuantity ?? product.quantityAvailable ?? product.stock;
  if (raw === '' || raw == null) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
}
function repoName() {
  return (process.env.SCENTIVITY_GITHUB_REPO || process.env.GITHUB_REPO || process.env.GITHUB_REPOSITORY || '')
    .replace(/^https?:\/\/github\.com\//,'').replace(/\.git$/,'').trim();
}
async function getCatalog() {
  const token = process.env.GITHUB_TOKEN || process.env.SCENTIVITY_GITHUB_TOKEN;
  const repo = repoName();
  if (!token || !/^[^/]+\/[^/]+$/.test(repo)) throw new Error('Repository configuration is missing');
  const branch = process.env.GITHUB_BRANCH || 'main';
  const response = await fetch(`https://api.github.com/repos/${repo}/contents/${PRODUCTS_PATH}?ref=${encodeURIComponent(branch)}`, {
    headers: { Authorization: `Bearer ${token}`, Accept:'application/vnd.github+json',
      'X-GitHub-Api-Version':'2022-11-28','User-Agent':'scentivity-sale-checkout' }
  });
  if (!response.ok) throw new Error(`Unable to read current product prices (${response.status})`);
  const result = await response.json();
  const data = JSON.parse(Buffer.from(String(result.content || ''),'base64').toString('utf8'));
  if (!Array.isArray(data.products)) throw new Error('Product catalog format is invalid');
  return { products:data.products, combos:Array.isArray(data.combos) ? data.combos : [] };
}
function findProduct(products, item) {
  const idList = [item.key,item.productKey,item.id,item.slug].filter(Boolean).map(normalize);
  if (idList.length) {
    const found = products.find((p,index) =>
      [p.id,p._key,p.key,p.slug,productKey(p,index)].filter(Boolean).some(k => idList.includes(normalize(k))));
    if (found) return found;
  }
  const sameName = products.filter(p => normalize(p.name) === normalize(item.name));
  if (sameName.length === 1) return sameName[0];
  return sameName.find(p => normalize(p.size) === normalize(item.size)) || null;
}
function validQty(raw) {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 100 ? n : null;
}
function discountForUnit(ghs) { return Math.min(ghs - MIN_UNIT_PRICE_GHS, ghs < 70 ? 10 : 20); }
function isBundle(item) { return ['combo','bundle','custom bundle'].includes(normalize(item.itemType || item.type || 'product')); }
function resolveCustomBundle(item, products) {
  // The existing storefront builds bundles from product NAMEs joined by ' + '.
  const names = cleanText(item.includedItems || item.size).split(/\s+\+\s+/).map(s=>s.trim()).filter(Boolean);
  if (names.length < 2 || names.length > 20) return null;
  let price = 0;
  for (const name of names) {
    const matches = products.filter(p => normalize(p.name) === normalize(name));
    if (matches.length !== 1) return null;
    const raw = money(matches[0].price);
    if (!Number.isFinite(raw) || raw <= 0) return null;
    price += raw;
  }
  const discount = names.length === 2 ? .05 : .10;
  return Math.max(MIN_UNIT_PRICE_GHS, Math.round(price - Math.round(price * discount)));
}
function priceOrder(items, catalog) {
  let subtotalPesewas = 0, paidPesewas = 0;
  const pricedItems = [];
  // Aggregate quantities per actual product to avoid splitting cart lines to bypass stock.
  const totalsByProduct = new Map();
  for (const item of items) {
    if (!item || !cleanText(item.name)) throw new Error('Invalid cart item');
    const quantity = validQty(item.quantity);
    if (quantity === null) throw new Error('Invalid quantity in cart');
    let unitPrice, finalUnit, originalProduct = null;
    if (isBundle(item)) {
      const combo = catalog.combos.find(c => normalize(c.name) === normalize(item.name));
      if (combo) {
        unitPrice = money(combo.comboPrice || combo.price);
      } else if (normalize(item.name) === 'build your own bundle') {
        unitPrice = resolveCustomBundle(item,catalog.products);
      } else throw new Error(`Could not verify combo: ${cleanText(item.name)}`);
      if (!Number.isFinite(unitPrice) || unitPrice < MIN_UNIT_PRICE_GHS) throw new Error('Combo price is unavailable');
      finalUnit = unitPrice; // no stacking the online offer with existing combo/bundle discount
    } else {
      originalProduct = findProduct(catalog.products,item);
      if (!originalProduct) throw new Error(`Product not found in current catalog: ${cleanText(item.name)}`);
      unitPrice = money(originalProduct.price);
      if (!Number.isFinite(unitPrice) || unitPrice < MIN_UNIT_PRICE_GHS) throw new Error(`Price unavailable: ${cleanText(item.name)}`);
      finalUnit = Math.max(MIN_UNIT_PRICE_GHS, unitPrice - discountForUnit(unitPrice));
      totalsByProduct.set(originalProduct, (totalsByProduct.get(originalProduct) || 0) + quantity);
    }
    const originalUnitPesewas = toPesewas(unitPrice), paidUnitPesewas = toPesewas(finalUnit);
    subtotalPesewas += originalUnitPesewas * quantity;
    paidPesewas += paidUnitPesewas * quantity;
    pricedItems.push({
      key:cleanText(item.key || item.id || ''), id:cleanText(item.id || ''), slug:cleanText(item.slug || ''),
      name:cleanText(item.name), size:cleanText(item.size), itemType:cleanText(item.itemType || 'product'),
      includedItems:cleanText(item.includedItems || ''), quantity,
      unitPrice:unitPrice, discountedUnitPrice:finalUnit,
      priceText:`GH₵${unitPrice.toFixed(2)}`,
      discountText:finalUnit < unitPrice ? `Card/MoMo discount: GH₵${(unitPrice-finalUnit).toFixed(2)} off each` : ''
    });
  }
  for (const [product, quantity] of totalsByProduct) {
    const stock = getStock(product);
    if (stock !== null && quantity > stock) throw new Error(`${cleanText(product.name)} has only ${stock} in stock.`);
  }
  return { originalGHS:subtotalPesewas/100, paidGHS:paidPesewas/100,
    discountGHS:(subtotalPesewas-paidPesewas)/100, items:pricedItems };
}
exports.handler = async function handler(event) {
  if (event.httpMethod === 'OPTIONS') return jsonResponse(200,{ok:true});
  if (event.httpMethod !== 'POST') return jsonResponse(405,{error:'Method not allowed'});
  const holidayStart = Date.UTC(2026,10,15);
  const holidayEnd = Date.UTC(2026,11,1);
  if (Date.now() >= holidayStart && Date.now() < holidayEnd) return jsonResponse(423, {
    error:'Scentivity orders are paused until 1 December 2026.', checkout_paused:true
  });
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) return jsonResponse(500,{error:'Paystack is not configured. Check PAYSTACK_SECRET_KEY.'});
  let order;
  try { order=JSON.parse(event.body || '{}'); } catch (_) { return jsonResponse(400,{error:'Invalid order payload.'}); }
  const customer = order.customer || {};
  const name=cleanText(customer.name), phone=cleanText(customer.phone);
  if (!name || !phone) return jsonResponse(400,{error:'Name and phone number are required.'});
  const method=normalize(order.paymentMethod);
  if (!['card','momo','mobile_money'].includes(method)) return jsonResponse(400,{error:'Only Card and MoMo payments are accepted.'});
  if (!Array.isArray(order.items) || !order.items.length) return jsonResponse(400,{error:'Cart is empty.'});
  let priced;
  try {
    // Never trust the browser-supplied totals or product prices when starting a payment.
    // Read the latest product prices and stock from GitHub and calculate on the server.
    priced=priceOrder(order.items,await getCatalog());
  } catch(e) { return jsonResponse(409,{error:e.message || 'Could not verify current product prices.'}); }
  const amount = toPesewas(priced.paidGHS);
  if (amount < 100) return jsonResponse(400,{error:'Order total is too low.'});
  const reference=`SCENTIVITY-${Date.now()}-${Math.random().toString(36).slice(2,8).toUpperCase()}`;
  const phoneDigits=phone.replace(/\D/g,'').slice(-12) || reference.toLowerCase();
  const email=cleanText(customer.email) || `customer-${phoneDigits}@scentivitygh.com`;
  const siteUrl=process.env.URL || process.env.DEPLOY_PRIME_URL || 'https://scentivitygh.com';
  const cartSummary=priced.items.map(x=>`${x.name}${x.size ? ` (${x.size})` : ''} x${x.quantity}: GH₵${x.discountedUnitPrice.toFixed(2)}/unit`).join('; ');
  const payload={
    email, amount:String(amount), currency:'GHS', reference,
    callback_url:`${siteUrl.replace(/\/$/,'')}/thank-you.html`,
    channels: method === 'card' ? ['card'] : ['mobile_money'],
    metadata: {
      business:'Scentivity', customer_name:name, customer_phone:phone,
      fulfillment:cleanText(order.fulfillment), delivery_address:cleanText(order.deliveryAddress),
      pickup_location:cleanText(order.pickupLocation), order_notes:cleanText(order.notes),
      subtotal_ghs:priced.originalGHS, discount_ghs:priced.discountGHS, total_ghs:priced.paidGHS,
      payment_method:method, cart_items:cartSummary, items:priced.items,
      delivery_fee_note:'Delivery fee applies to delivery orders and will be determined after checkout based on location.',
      custom_fields: [
        {display_name:'Customer Name',variable_name:'customer_name',value:name},
        {display_name:'Customer Phone',variable_name:'customer_phone',value:phone},
        {display_name:'Payment Method',variable_name:'payment_method',value:method==='card'?'Card':'MoMo'},
        {display_name:'Fulfillment',variable_name:'fulfillment',value:cleanText(order.fulfillment)},
        {display_name:'Delivery Address',variable_name:'delivery_address',value:cleanText(order.deliveryAddress||'N/A')},
        {display_name:'Cart Items',variable_name:'cart_items',value:cartSummary}
      ]
    }
  };
  try {
    const response=await fetch(PAYSTACK_INITIALIZE_URL, {
      method:'POST', headers:{Authorization:`Bearer ${secretKey}`,'Content-Type':'application/json'}, body:JSON.stringify(payload)
    });
    const data=await response.json();
    if (!response.ok || !data.status || !data.data?.authorization_url) {
      return jsonResponse(502,{error:cleanText(data.message) || 'Paystack could not initialize payment.'});
    }
    return jsonResponse(200,{authorization_url:data.data.authorization_url,
      access_code:data.data.access_code,reference,subtotal_ghs:priced.originalGHS,
      discount_ghs:priced.discountGHS,total_ghs:priced.paidGHS,priced_items:priced.items});
  } catch(error) { return jsonResponse(500,{error:error.message || 'Payment initialization failed.'}); }
};
