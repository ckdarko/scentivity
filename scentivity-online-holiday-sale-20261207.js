/* SCENTIVITY HOLIDAY SALE UI — 2026-12-07
 * Display-only client labels plus payment-choice UI; server function independently
 * calculates Paystack charges. NEVER alter data/products.json or localStorage prices.
 * New filename deliberately bypasses old desktop cached reopening script.
 */
(function () {
  'use strict';
  if (window.__scentivityOnlineHolidaySaleV1) return;
  window.__scentivityOnlineHolidaySaleV1 = true;

  const CATALOG_URL = 'data/products.json';
  const CART_KEY = 'scentivityCartV1';
  const ONLINE = new Set(['card','momo','mobile_money']);
  const offer = price => Math.max(1, price - (price < 70 ? 10 : 20));
  const ghs = n => `GH₵${Number(n).toLocaleString('en-GH',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
  const parseMoney = value => {
    const m = String(value == null ? '' : value).replace(/,/g,'').match(/\d+(?:\.\d+)?/);
    return m ? Number(m[0]) : NaN;
  };
  const tidy = x => String(x == null ? '' : x).trim().toLowerCase().replace(/\s+/g,' ');
  const safeText = (n, text) => { if (n && n.textContent !== text) n.textContent = text; };
  let products = [];
  let scheduled = false;

  function readCart() {
    try { const c=JSON.parse(localStorage.getItem(CART_KEY)||'[]'); return Array.isArray(c) ? c : []; }
    catch(_) { return []; }
  }
  function isOnline() { return ONLINE.has(document.querySelector('#paymentMethod,select[name="paymentMethod"]')?.value || 'card'); }
  function regularItem(item) { return !['combo','bundle','custom bundle'].includes(tidy(item?.itemType || 'product')); }
  function wrapPrice(original, online) {
    return `<span class="sc-sale-original"><del>${ghs(original)}</del></span> `+
      `<span class="sc-sale-now">${ghs(online)}</span>`+
      `<small class="sc-sale-tag">Card/MoMo only · Save ${ghs(original-online)}</small>`;
  }

  function ensurePaymentOptions() {
    const dropdown=document.querySelector('#paymentMethod,select[name="paymentMethod"]');
    if (!dropdown) return;
    // Card and MoMo are the ONLY payment methods. Pickup remains a fulfillment choice.
    for (const opt of Array.from(dropdown.options)) {
      if (!['card','momo'].includes(opt.value)) opt.remove();
    }
    if (!['card','momo'].includes(dropdown.value)) dropdown.value='card';
    for (const opt of dropdown.options) {
      if (opt.value==='card') safeText(opt,'Card — Holiday discount');
      else if (opt.value==='momo') safeText(opt,'MoMo — Holiday discount');
    }
    if (!dropdown.dataset.scHolidayWired) {
      dropdown.addEventListener('change',refreshCartUI);
      // Remove any obsolete payment option added later by an old cached script.
      new MutationObserver(()=>ensurePaymentOptions()).observe(dropdown,{childList:true});
      dropdown.dataset.scHolidayWired='true';
    }
    let note=document.getElementById('scHolidayCheckoutDiscountNote');
    if (!note) {
      note=document.createElement('p'); note.id='scHolidayCheckoutDiscountNote'; note.className='sc-checkout-discount-note';
      dropdown.closest('label')?.insertAdjacentElement('afterend',note);
    }
    safeText(note,'🎁 Card/MoMo exclusive: GH₵10 off each regular product below GH₵70; GH₵20 off each regular product GH₵70 and above. Existing combos retain their bundle price.');
    // Keep earlier static text consistent with Card/MoMo-only checkout.
    document.querySelectorAll('#orderSlides article p,.about-modal .check-list p').forEach(node=>{
      const t=node.textContent.trim();
      if (/Use Card.*MoMo|Pay on pickup/i.test(t)) {
        if (node.closest('#orderSlides')) safeText(node,'Pay securely with Card or MoMo and enjoy the holiday discount.');
        else if (node.closest('.about-modal')) safeText(node,'✓ Easy cart checkout with pickup, delivery, and secure Card/MoMo payment.');
      }
    });
  }

  function renderAnnouncement() {
    // Re-use the old holiday elements so visitors do NOT see two promotions.
    if (Date.now() < Date.UTC(2026,11,1)) return;
    const main=document.querySelector('main');
    if (!main) return;
    let bar=document.getElementById('scentivityHolidayMarquee');
    if (!bar) {
      bar=document.createElement('div'); bar.id='scentivityHolidayMarquee';
      document.body.insertBefore(bar,document.body.firstChild);
    }
    bar.classList.add('scentivity-holiday-marquee','sc-promo-visible');
    bar.setAttribute('role','status');
    bar.setAttribute('aria-label','Holiday sale at Scentivity. Card and MoMo online discounts.');
    const messages=['HOLIDAY SALE IS HERE! ✨','GH₵10 OFF PRODUCTS BELOW GH₵70','GH₵20 OFF PRODUCTS GH₵70 AND ABOVE','CARD & MOMO ONLINE PAYMENTS ONLY 💳','SHOP THE HOLIDAY DEALS TODAY 🎁'];
    const group=()=>`<div class="scentivity-holiday-marquee__group" aria-hidden="true">${messages.map(s=>`<span class="scentivity-holiday-marquee__dot">✦</span><span>${s}</span>`).join('')}</div>`;
    const html=`<div class="scentivity-holiday-marquee__inner">${group()}${group()}</div>`;
    if (bar.innerHTML!==html) bar.innerHTML=html;

    let notice=document.getElementById('scentivityHolidayNotice');
    if (!notice) {
      notice=document.createElement('section'); notice.id='scentivityHolidayNotice';
      main.insertBefore(notice,main.firstElementChild);
    }
    notice.classList.add('scentivity-holiday-notice','sc-sale-notice-visible');
    notice.setAttribute('aria-label','Scentivity holiday sale');
    const content=`<div><p class="scentivity-holiday-notice__eyebrow">December just got sweeter! ✨</p>
      <h2>Unwrap sweet scents & holiday deals! 🎁💖</h2>
      <p>Shop the scents you love and save <strong>GH₵10 on products below GH₵70</strong> or
        <strong>GH₵20 on products GH₵70 and above</strong> when you pay online with <strong>Card or MoMo</strong>.</p>
      <p class="sc-sale-disclaimer">Holiday discounts apply to Card and MoMo payments only. Existing combo/bundle deals keep their listed prices.</p></div>`;
    if (notice.innerHTML!==content) notice.innerHTML=content;
  }

  function findProductForCard(card) {
    const name=tidy(card.querySelector('h3')?.textContent || card.getAttribute('aria-label')?.replace(/^View details for\s+/i,''));
    if (!name) return null;
    return products.find(p=>tidy(p.name)===name) || null;
  }
  function renderShopPrices() {
    if (!products.length) return;
    document.querySelectorAll('#productGrid .product-card,#homepageProductSlides .showcase-slide').forEach(card=>{
      const product=findProductForCard(card);
      if (!product) return;
      const base=parseMoney(product.price);
      if (!Number.isFinite(base) || base <= 1) return;
      const discounted=offer(base);
      if (discounted>=base) return;
      const target=card.querySelector('.compact-product-bottom strong,.showcase-bottom strong');
      if (!target) return;
      const markup=wrapPrice(base,discounted);
      if (target.innerHTML!==markup) target.innerHTML=markup;
    });
    // Avoid rewriting product detail price markup that also controls images & layout.
    // Insert a compact sale price panel after the product heading instead.
    const panel=document.querySelector('#productPageContent');
    const heading=panel?.querySelector('h1,h2');
    if (heading) {
      const product=products.find(p=>tidy(p.name)===tidy(heading.textContent));
      if (product) {
        const base=parseMoney(product.price);
        if (Number.isFinite(base) && base>1 && offer(base)<base) {
          let info=document.getElementById('scProductDetailSale');
          if (!info) { info=document.createElement('div');info.id='scProductDetailSale';info.className='sc-product-detail-sale'; heading.insertAdjacentElement('afterend',info); }
          const markup=wrapPrice(base,offer(base)); if(info.innerHTML!==markup) info.innerHTML=markup;
        }
      }
    }
  }

  function refreshCartUI() {
    ensurePaymentOptions();
    const cart=readCart();
    const rows=Array.from(document.querySelectorAll('#cartItems .cart-item'));
    let priceTotal=0,discountTotal=0;
    cart.forEach((item,index)=>{
      const qty=Math.max(1,Math.floor(Number(item.quantity||1)));
      const base=Number(item.unitPrice||parseMoney(item.priceText||item.price));
      if(!Number.isFinite(base)||base<=0)return;
      const discounted=regularItem(item) ? offer(base) : base;
      priceTotal+=discounted*qty;
      discountTotal+=(base-discounted)*qty;
      const row=rows[index];
      if (!row||!regularItem(item))return;
      const target=row.querySelector('.cart-price-line');
      if (!target)return;
      const markup=discounted<base ? wrapPrice(base,discounted) : `<span class="sc-sale-now">${ghs(base)}</span>`;
      if (target.innerHTML!==markup) target.innerHTML=markup;
    });
    const target=document.querySelector('#cartTotal');
    if (target&&cart.length&&Number.isFinite(priceTotal)) safeText(target,ghs(priceTotal));
    let summary=document.getElementById('scCartSavingsInfo');
    if (!summary) {
      const totals=document.querySelector('.cart-totals');
      if (totals) { summary=document.createElement('p');summary.id='scCartSavingsInfo';summary.className='sc-cart-savings';totals.insertAdjacentElement('afterend',summary); }
    }
    if (summary) safeText(summary, discountTotal>0 ? `🎁 Card/MoMo discount included: You save ${ghs(discountTotal)} (excluding delivery).` : 'Card/MoMo holiday discount applies to eligible regular products.');
  }

  function schedule() {
    if (scheduled) return;
    scheduled=true;
    window.requestAnimationFrame(()=>{scheduled=false;renderShopPrices();refreshCartUI();});
  }
  function observe(container) {
    if (!container) return;
    new MutationObserver(schedule).observe(container,{subtree:true,childList:true,characterData:true});
  }
  function boot() {
    renderAnnouncement();
    ensurePaymentOptions();
    renderShopPrices();
    refreshCartUI();
    observe(document.getElementById('productGrid'));
    observe(document.getElementById('homepageProductSlides'));
    observe(document.getElementById('cartItems'));
    observe(document.getElementById('cartTotal'));
    observe(document.getElementById('productPageContent'));
    fetch(CATALOG_URL,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Catalog unavailable');return r.json();})
      .then(data=>{products=Array.isArray(data.products)?data.products:[];schedule();})
      .catch(e=>console.warn('Scentivity sale prices will use standard display until products are available:',e.message));
    // Fix the desktop holiday message even if the old defer script finishes shortly after this one.
    window.setTimeout(renderAnnouncement,700);
    window.setTimeout(renderAnnouncement,2400);
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
