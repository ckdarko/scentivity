/* Scentivity online sale 2026-12-08 (GH₵100 inclusive in GH₵10 tier).
 * Cosmetic prices only: never edits stored product data or localStorage cart amounts.
 * Checkout recalculates the same offer independently on the Netlify server.
 */
(() => {
  'use strict';
  if (window.__scentivityOnlineSale20261208) return;
  window.__scentivityOnlineSale20261208 = true;
  const CART_STORAGE_KEY = 'scentivityCartV1';
  const TIER = 100;
  const MIN_FINAL = 1;
  const MONEY = n => `GH₵${Number(n).toLocaleString('en-GH', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
  const parseMoney = raw => {
    const m = String(raw == null ? '' : raw).replace(/,/g, '').match(/\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : NaN;
  };
  const tidy = val => String(val == null ? '' : val).trim().toLowerCase().replace(/\s+/g,' ');
  const slug = val => String(val||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  const isBundle = item => ['combo','bundle','custom bundle'].includes(tidy(item?.itemType || item?.type || 'product'));
  const salePrice = original => Math.max(MIN_FINAL, Number((original - (original <= TIER ? 10 : 20)).toFixed(2)));
  const markup = (original, sale) => `<span class="sc-online-original"><del>${MONEY(original)}</del></span> <span class="sc-online-now">${MONEY(sale)}</span>`;
  let products = [];
  let byKey = new Map();
  let byName = new Map();
  let scheduled = false;

  function readCart() {
    try { const val = JSON.parse(localStorage.getItem(CART_STORAGE_KEY)||'[]'); return Array.isArray(val) ? val : []; }
    catch (_) { return []; }
  }
  function renderPrice(node, original) {
    if (!node || !Number.isFinite(original) || original <= MIN_FINAL) return;
    const paid = salePrice(original);
    if (paid >= original) return;
    const html = markup(original,paid);
    if (node.innerHTML !== html) node.innerHTML = html;
  }
  function buildIndexes() {
    byKey = new Map(); byName = new Map();
    products.forEach((p,idx)=>{
      const keys=[p.id,p._key,p.key,p.slug,slug(`${p.name||'product'}-${p.size||''}-${p.price||''}-${idx}`)];
      keys.filter(Boolean).forEach(k=>byKey.set(tidy(k),p));
      const name=tidy(p.name);
      if (name && !byName.has(name)) byName.set(name,p);
    });
  }
  function findCardProduct(card) {
    const dataKey = tidy(card.getAttribute('data-product-key') || card.querySelector('[data-product-key]')?.getAttribute('data-product-key'));
    if (dataKey && byKey.has(dataKey)) return byKey.get(dataKey);
    const title=tidy(card.querySelector('h3')?.textContent || card.getAttribute('aria-label')?.replace(/^View details for\s+/i,''));
    return byName.get(title) || null;
  }
  function updateProductPrices() {
    if (!products.length) return;
    document.querySelectorAll('#productGrid .product-card, #homepageProductSlides .showcase-slide').forEach(card=>{
      const product=findCardProduct(card);
      if (!product) return;
      const el=card.querySelector('.compact-product-bottom strong,.showcase-bottom strong');
      renderPrice(el,parseMoney(product.price));
    });
    document.querySelectorAll('.related-products-grid .related-product-card').forEach(card=>{
      const product=findCardProduct(card);
      if(product) renderPrice(card.querySelector('span:last-child'),parseMoney(product.price));
    });
    // Product detail is rendered asynchronously by the site's original script.
    const detail=document.getElementById('productPageContent');
    if (!detail) return;
    const heading=detail.querySelector('#productDetailTitle,h1,h2');
    const product=byName.get(tidy(heading?.textContent));
    if (!product) return;
    let priceNode=detail.querySelector('.product-detail-price');
    if (!priceNode && heading) {
      priceNode=document.getElementById('scDetailSalePrice');
      if (!priceNode) {
        priceNode=document.createElement('strong');
        priceNode.id='scDetailSalePrice';
        priceNode.className='sc-online-detail-fallback';
        heading.insertAdjacentElement('afterend',priceNode);
      }
    }
    renderPrice(priceNode,parseMoney(product.price));
  }
  function updateCartPrices() {
    const cart=readCart();
    let sum=0;
    const rows=document.querySelectorAll('#cartItems .cart-item');
    cart.forEach((item,index)=>{
      const qty=Number(item.quantity);
      const original=Number(item.unitPrice) || parseMoney(item.priceText || item.price);
      if (!Number.isFinite(qty) || qty<=0 || !Number.isFinite(original) || original<0) return;
      const paid=isBundle(item) ? original : salePrice(original);
      sum += Math.round(paid*100) * qty;
      if (!isBundle(item) && rows[index]) renderPrice(rows[index].querySelector('.cart-price-line'),original);
    });
    const total=document.getElementById('cartTotal');
    if (total && cart.length && Number.isFinite(sum) && sum>=0) {
      const display=MONEY(sum/100);
      if (total.textContent !== display) total.textContent=display;
    }
  }
  function enforceOnlinePaymentOnly() {
    const selector=document.getElementById('paymentMethod');
    if (!selector) return;
    Array.from(selector.options).forEach(opt=>{
      if (!['card','momo'].includes(opt.value)) opt.remove();
    });
    if (!['card','momo'].includes(selector.value)) selector.value='card';
  }
  function refresh() {
    enforceOnlinePaymentOnly();
    updateProductPrices();
    updateCartPrices();
  }
  function queueRefresh() {
    if (scheduled) return;
    scheduled=true;
    requestAnimationFrame(()=>{scheduled=false;refresh();});
  }
  function observe(id) {
    const el=document.getElementById(id);
    if (el) new MutationObserver(queueRefresh).observe(el,{subtree:true,childList:true,characterData:true});
  }
  function boot() {
    refresh();
    ['productGrid','homepageProductSlides','productPageContent','productDetailContent','cartItems','cartTotal'].forEach(observe);
    document.getElementById('paymentMethod')?.addEventListener('change',queueRefresh);
    // The live product catalogue may be replaced by Decap uploads; always read it fresh.
    fetch('data/products.json', {cache:'no-store'}).then(r=>{
      if(!r.ok) throw Error('Catalog unavailable');
      return r.json();
    }).then(data=>{
      products=Array.isArray(data.products)?data.products:[];
      buildIndexes(); queueRefresh();
    }).catch(err=>console.warn('Sale display awaiting product data:',err.message));
    window.addEventListener('storage',event=>{if(event.key===CART_STORAGE_KEY)queueRefresh();});
  }
  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();
