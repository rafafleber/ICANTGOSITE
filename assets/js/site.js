import { rawUrl, CONFIG } from './github-browser.js';

const app = document.querySelector('#app');
const toastEl = document.querySelector('#toast');
const query = new URLSearchParams(location.search);
const previewMode = query.get('preview') === '1';
const standalonePreview = previewMode && query.get('standalone') === '1';
const state = {
  store: null,
  cart: loadLocal('icant_cart', []),
  favorites: loadLocal('icant_favorites', []),
  appliedCoupon: loadLocal('icant_coupon', ''),
  selectedProduct: null,
  selectedOptions: {},
  ui: null
};

function loadLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function saveLocal(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } }
function e(value = '') { return String(value).replace(/[&<>'"]/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' }[char])); }
function safeUrl(value, fallback = '#') {
  const url = String(value || '').trim();
  if (!url) return fallback;
  if (/^(https?:\/\/|mailto:|tel:|\/|#)/i.test(url)) return url;
  return fallback;
}
function money(value) {
  const commerce = state.store?.settings?.commerce || {};
  try { return new Intl.NumberFormat(commerce.locale || 'pt-BR', { style: 'currency', currency: commerce.currency || 'BRL' }).format(Number(value || 0)); }
  catch { return `R$ ${Number(value || 0).toFixed(2).replace('.', ',')}`; }
}
function toast(message) {
  toastEl.textContent = message; toastEl.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => toastEl.classList.remove('show'), 2400);
}
function svg(name) {
  const icons = {
    menu:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    search:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/></svg>',
    user:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-4 3.2-6 7-6s6.2 2 7 6"/></svg>',
    bag:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>',
    home:'<svg viewBox="0 0 24 24"><path d="m4 11 8-7 8 7v9H4Z"/><path d="M9 20v-6h6v6"/></svg>',
    heart:'<svg viewBox="0 0 24 24"><path d="M20 8.5c0 5-8 10-8 10s-8-5-8-10a4.5 4.5 0 0 1 8-2.7A4.5 4.5 0 0 1 20 8.5Z"/></svg>',
    shirt:'<svg viewBox="0 0 24 24"><path d="M8 4 4 6l-2 5 4 2v7h12v-7l4-2-2-5-4-2c-.8 1.2-2.1 2-4 2S8.8 5.2 8 4Z"/></svg>'
  };
  return icons[name] || '';
}
function productImages(product) {
  const images = Array.isArray(product.images) ? product.images : [];
  if (product.image && !images.length) images.push(product.image);
  return images.filter(Boolean).map(url => safeUrl(url, '')).filter(Boolean);
}
function productStock(product) { const variants=Array.isArray(product.variants)?product.variants:[]; return variants.length?variants.reduce((sum,v)=>sum+Number(v.stock||0),0):Number(product.stock??0); }
function selectedVariant(product, options=state.selectedOptions){const variants=Array.isArray(product?.variants)?product.variants:[];if(!variants.length)return null;return variants.find(v=>(!options.color||v.color===options.color)&&(!options.size||v.size===options.size))||null;}
function cartCount() { return state.cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0); }
function cartTotal() { return state.cart.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0); }
function activeCoupon() {
  const code = String(state.appliedCoupon || '').trim().toUpperCase(); if (!code) return null;
  const coupon = (state.store?.coupons || []).find(item => String(item.code || '').toUpperCase() === code && item.enabled !== false);
  if (!coupon) return null;
  if (coupon.endAt && new Date(coupon.endAt).getTime() < Date.now()) return null;
  if (cartTotal() < Number(coupon.minOrder || 0)) return null;
  return coupon;
}
function cartDiscount() { const coupon=activeCoupon(); if(!coupon)return 0; const total=cartTotal(); return Math.min(total,coupon.type==='fixed'?Number(coupon.value||0):total*Number(coupon.value||0)/100); }
function cartGrandTotal() { return Math.max(0,cartTotal()-cartDiscount()); }
function visibleProducts() { return (state.store?.products || []).filter(product => product.status !== 'draft' && product.enabled !== false); }

function applyTheme() {
  const settings = state.store.settings || {}; const t = settings.theme || {}; const b = settings.brand || {};
  const root = document.documentElement;
  const vars = {
    '--bg': t.background, '--surface': t.surface, '--text': t.text, '--inverse': t.inverse, '--muted': t.muted,
    '--accent': t.accent, '--card': t.card, '--radius': `${Number(t.radius || 0)}px`, '--font': t.fontFamily,
    '--header-bg': t.headerBackground || '#000000', '--header-text': t.headerText || '#ffffff',
    '--announcement-bg': t.announcementBackground || '#ffffff', '--announcement-text': t.announcementText || '#000000',
    '--benefits-bg': t.benefitsBackground || '#0c0c0c', '--benefits-text': t.benefitsText || '#ffffff',
    '--footer-bg': t.footerBackground || '#080808', '--footer-text': t.footerText || '#ffffff',
    '--base': `${Number(t.baseSize || 15)}px`, '--container': `${Number(t.container || 1460)}px`,
    '--logo-speed': `${Math.max(.3, Number(b.logoSpeed || 2.1))}s`, '--logo-desktop': `${Number(b.logoWidthDesktop || 205)}px`, '--logo-mobile': `${Number(b.logoWidthMobile || 145)}px`
  };
  Object.entries(vars).forEach(([key, value]) => value && root.style.setProperty(key, value));
  document.title = settings.seo?.title || `${b.name || 'ICANT'} — Official Store`;
  document.querySelector('meta[name="description"]')?.setAttribute('content', settings.seo?.description || b.slogan || '');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.background || '#000000');
  let custom = document.querySelector('#icantCustomCss');
  if (!custom) { custom = document.createElement('style'); custom.id = 'icantCustomCss'; document.head.appendChild(custom); }
  custom.textContent = settings.advanced?.customCSS || '';
  document.documentElement.classList.toggle('animations-off', settings.advanced?.animationsEnabled === false);
}

function renderHeader() {
  const s = state.store.settings; const brand = s.brand || {}; const logo = safeUrl(brand.logo, '/assets/img/icant-logo.png');
  const announcement = s.announcement?.enabled ? `<div class="announcement">${e(s.announcement.text)}</div>` : '';
  const benefits = Array.isArray(s.benefits) && s.benefits.length ? `<div class="benefits">${s.benefits.slice(0,3).map(item => `<div class="benefit"><span>${e(item.icon)}</span><span>${e(item.text)}</span></div>`).join('')}</div>` : '';
  const navigation = (s.navigation || []).filter(item => item.enabled !== false).map(item => `<a href="${e(safeUrl(item.url, '#'))}">${e(item.label)}</a>`).join('');
  return `${announcement}${benefits}
    <header class="site-header sticky">
      <div class="header-left"><button class="icon-btn mobile-menu" data-action="menu" aria-label="Abrir menu">${svg('menu')}</button></div>
      <a class="brand ${brand.logoAnimation === false ? '' : 'logo-animated'}" href="/" aria-label="${e(brand.name || 'ICANT')}"><img src="${e(logo)}" alt="${e(brand.logoAlt || brand.name || 'ICANT')}"></a>
      <nav class="main-nav" aria-label="Navegação principal">${navigation}</nav>
      <div class="header-actions">
        <button class="icon-btn" data-action="search" aria-label="Buscar">${svg('search')}</button>
        <button class="icon-btn desktop-account" data-action="account" aria-label="Conta">${svg('user')}</button>
        <button class="icon-btn" data-action="cart" aria-label="Carrinho">${svg('bag')}<span class="counter" data-cart-counter>${cartCount()}</span></button>
      </div>
    </header>`;
}

function sectionShell(section, content) {
  return `<section class="section-wrap" data-preview-section="${e(section.id)}" data-section-type="${e(section.type)}">${content}</section>`;
}
function renderHero(section) {
  const d = section.data || {}; const image = safeUrl(d.image, '');
  const style = `--hero-height:${Number(d.heightDesktop || 610)}px;--hero-mobile-height:${Number(d.heightMobile || 520)}px;--hero-bg:${e(d.backgroundColor || '#f7f7f7')};--hero-color:${e(d.textColor || '#000')};--hero-overlay:${Math.min(1, Math.max(0, Number(d.overlay || 0) / 100))};${image ? `background-image:url('${e(image)}')` : ''}`;
  const content = `<div class="hero" style="${style}"><div class="hero-content align-${e(d.align || 'left')}">
    ${d.eyebrow ? `<div class="eyebrow">${e(d.eyebrow)}</div>` : ''}<h1>${e(d.title || '')}</h1>${d.text ? `<p>${e(d.text)}</p>` : ''}
    ${d.buttonText ? `<a class="btn" href="${e(safeUrl(d.buttonLink, '#shop'))}">${e(d.buttonText)}</a>` : ''}</div></div>`;
  return sectionShell(section, content);
}
function productsBySource(source) {
  const products = visibleProducts();
  if (source === 'new') return products.filter(p => p.isNew || p.tags?.includes('new')).sort((a,b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  if (source === 'bestseller') return products.filter(p => p.isBestseller || p.tags?.includes('bestseller')).sort((a,b) => Number(b.sold || 0) - Number(a.sold || 0));
  if (source === 'featured') return products.filter(p => p.featured);
  if (String(source || '').startsWith('category:')) return products.filter(p => p.categoryId === source.split(':')[1]);
  if (String(source || '').startsWith('drop:')) return products.filter(p => p.drop === source.split(':')[1]);
  return products;
}
function renderProductCard(product) {
  const images = productImages(product); const image = images[0]; const favorite = state.favorites.includes(product.id);
  return `<article class="product-card" data-product-id="${e(product.id)}" tabindex="0">
    <div class="product-visual">${image ? `<img src="${e(image)}" alt="${e(product.name)}" loading="lazy">` : '<div class="product-placeholder">SEM FOTO</div>'}
      ${product.badge ? `<span class="badge">${e(product.badge)}</span>` : ''}<button class="favorite ${favorite ? 'active' : ''}" data-favorite="${e(product.id)}" aria-label="Favoritar">♡</button></div>
    <div class="product-info"><h3 class="product-name">${e(product.name || 'Produto sem nome')}</h3><div class="product-price">${money(product.price)}${Number(product.oldPrice) > Number(product.price) ? `<span class="old-price">${money(product.oldPrice)}</span>` : ''}</div>
      ${(product.colors || []).length ? `<div class="swatches">${product.colors.slice(0,6).map(color => `<span class="swatch" title="${e(typeof color === 'string' ? color : color.name)}" style="background:${e(typeof color === 'string' ? color : color.hex || '#ddd')}"></span>`).join('')}</div>` : ''}
      <div class="product-meta"><span>${e(product.brand || 'ICANT')}</span><span>${productStock(product) > 0 ? `${productStock(product)} em estoque` : 'Esgotado'}</span></div></div>
  </article>`;
}
function renderProductGrid(section) {
  const d = section.data || {}; const products = productsBySource(d.source).slice(0, Math.max(1, Number(d.limit || 8)));
  const cards = products.length ? products.map(renderProductCard).join('') : `<div class="empty-state"><strong>CATÁLOGO PRONTO PARA RECEBER PRODUTOS</strong><span>Cadastre as peças pelo painel privado da ICANT.</span></div>`;
  const content = `<div id="${e(d.anchor || '')}" class="content-section"><div class="content-inner"><div class="section-head"><div><h2 class="section-title">${e(d.title || 'PRODUTOS')}</h2>${d.subtitle ? `<p class="section-subtitle">${e(d.subtitle)}</p>` : ''}</div>${d.showViewAll ? '<a class="text-link" href="#shop">VER TUDO</a>' : ''}</div><div class="product-grid" style="--columns:${Math.max(2,Math.min(6,Number(d.columns || 4)))}">${cards}</div></div></div>`;
  return sectionShell(section, content);
}
function renderMediaSplit(section) {
  const d = section.data || {}; const media = safeUrl(d.image || d.video, ''); const video = d.mediaType === 'video' || /\.(mp4|webm|mov)(\?|$)/i.test(media);
  const content = `<div id="${e(d.anchor || '')}" class="media-split ${d.imageSide === 'left' ? 'reverse' : ''}" style="--split-bg:${e(d.backgroundColor || '#090909')};--split-color:${e(d.textColor || '#fff')}">
    <div class="media-copy">${d.eyebrow ? `<div class="eyebrow">${e(d.eyebrow)}</div>` : ''}<h2>${e(d.title || '')}</h2><p>${e(d.text || '')}</p>${d.buttonText ? `<a class="btn light" href="${e(safeUrl(d.buttonLink, '#'))}">${e(d.buttonText)}</a>` : ''}</div>
    <div class="media-visual">${media ? (video ? `<video src="${e(media)}" ${d.autoplay ? 'autoplay muted loop playsinline' : 'controls playsinline'}></video>` : `<img src="${e(media)}" alt="${e(d.title || '')}" loading="lazy">`) : '<div class="product-placeholder">ADICIONE UMA MÍDIA</div>'}</div></div>`;
  return sectionShell(section, content);
}
function renderText(section) {
  const d = section.data || {};
  return sectionShell(section, `<div id="${e(d.anchor || '')}" class="text-block" style="--block-bg:${e(d.backgroundColor || '#fff')};--block-color:${e(d.textColor || '#111')};--text-align:${e(d.align || 'left')}"><div class="text-block-inner">${d.eyebrow ? `<div class="eyebrow">${e(d.eyebrow)}</div>` : ''}<h2>${e(d.title || '')}</h2><p>${e(d.text || '')}</p>${d.buttonText ? `<a class="btn" href="${e(safeUrl(d.buttonLink, '#'))}">${e(d.buttonText)}</a>` : ''}</div></div>`);
}
function renderCategories(section) {
  const d = section.data || {}; const categories = (state.store.categories || []).filter(c => c.enabled !== false).slice(0, Number(d.limit || 8));
  const cards = categories.map(category => `<a class="category-card" href="#shop" data-category="${e(category.id)}">${category.image ? `<img src="${e(safeUrl(category.image, ''))}" alt="">` : ''}<strong>${e(category.name)}</strong></a>`).join('') || '<div class="empty-state"><strong>SEM CATEGORIAS</strong><span>Crie categorias no painel.</span></div>';
  return sectionShell(section, `<div id="${e(d.anchor || 'categorias')}" class="content-section"><div class="content-inner"><div class="section-head"><div><h2 class="section-title">${e(d.title || 'CATEGORIAS')}</h2><p class="section-subtitle">${e(d.subtitle || '')}</p></div></div><div class="category-grid">${cards}</div></div></div>`);
}
function renderNewsletter(section) {
  const d = section.data || {};
  return sectionShell(section, `<div class="newsletter" style="--newsletter-bg:${e(d.backgroundColor || '#eee')};--newsletter-color:${e(d.textColor || '#111')}"><div class="newsletter-inner"><h2>${e(d.title || '')}</h2><p>${e(d.text || '')}</p><form class="newsletter-form" data-newsletter><input type="email" required placeholder="${e(d.placeholder || 'SEU E-MAIL')}" aria-label="E-mail"><button type="submit">${e(d.buttonText || 'ENTRAR')}</button></form></div></div>`);
}
function renderMarquee(section) {
  const d = section.data || {}; const text = String(d.text || 'ICANT').trim(); const separator = String(d.separator || '✦');
  const repeated = Array.from({length:8}, () => `${e(text)} <span>${e(separator)}</span>`).join(' ');
  return sectionShell(section, `<div class="marquee" style="--marquee-bg:${e(d.backgroundColor||'#000')};--marquee-color:${e(d.textColor||'#fff')};--marquee-speed:${Math.max(4,Number(d.speed||18))}s"><div class="marquee-track">${repeated}</div></div>`);
}
function renderCountdown(section) {
  const d = section.data || {}; const end = new Date(d.endDate || Date.now()+86400000).getTime();
  return sectionShell(section, `<div class="countdown-section" style="--countdown-bg:${e(d.backgroundColor||'#111')};--countdown-color:${e(d.textColor||'#fff')}"><div class="countdown-inner">${d.eyebrow?`<div class="eyebrow">${e(d.eyebrow)}</div>`:''}<h2>${e(d.title||'PRÓXIMO DROP')}</h2>${d.text?`<p>${e(d.text)}</p>`:''}<div class="countdown-grid" data-countdown="${Number.isFinite(end)?end:Date.now()}"><div><strong data-days>00</strong><span>DIAS</span></div><div><strong data-hours>00</strong><span>HORAS</span></div><div><strong data-minutes>00</strong><span>MIN</span></div><div><strong data-seconds>00</strong><span>SEG</span></div></div>${d.buttonText?`<a class="btn light" href="${e(safeUrl(d.buttonLink,'#drops'))}">${e(d.buttonText)}</a>`:''}</div></div>`);
}
function renderGallery(section) {
  const d = section.data || {}; const images = Array.isArray(d.images) ? d.images : String(d.images||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const cells = images.length ? images.map((url,index)=>`<figure class="gallery-cell"><img src="${e(safeUrl(url,''))}" alt="${e(d.title||'ICANT')} ${index+1}" loading="lazy"></figure>`).join('') : '<div class="empty-state"><strong>GALERIA VAZIA</strong><span>Adicione imagens no painel.</span></div>';
  return sectionShell(section, `<div class="gallery-section" style="--gallery-bg:${e(d.backgroundColor||'#fff')};--gallery-color:${e(d.textColor||'#111')};--gallery-columns:${Math.max(1,Math.min(6,Number(d.columns||3)))}"><div class="content-inner"><div class="section-head"><div><h2 class="section-title">${e(d.title||'GALERIA')}</h2>${d.subtitle?`<p class="section-subtitle">${e(d.subtitle)}</p>`:''}</div></div><div class="gallery-grid">${cells}</div></div></div>`);
}
function renderOutfit(section) {
  const d = section.data || {}; const ids = Array.isArray(d.productIds) ? d.productIds : String(d.productIds||'').split(',').map(x=>x.trim()).filter(Boolean);
  const products = ids.map(id => visibleProducts().find(p=>p.id===id)).filter(Boolean).slice(0,6);
  return sectionShell(section, `<div id="${e(d.anchor||'outfits')}" class="outfit-section" style="--outfit-bg:${e(d.backgroundColor||'#eee')};--outfit-color:${e(d.textColor||'#111')}"><div class="outfit-main">${d.image?`<img src="${e(safeUrl(d.image,''))}" alt="${e(d.title||'Outfit ICANT')}" loading="lazy">`:'<div class="product-placeholder">ADICIONE A FOTO DO OUTFIT</div>'}</div><div class="outfit-copy"><div class="eyebrow">SHOP THE LOOK</div><h2>${e(d.title||'OUTFIT ICANT')}</h2><p>${e(d.text||'')}</p><div class="outfit-products">${products.length?products.map(renderProductCard).join(''):'<div class="empty-state"><strong>SELECIONE PRODUTOS</strong><span>Copie os IDs dos produtos no painel.</span></div>'}</div></div></div>`);
}
function renderSpacer(section) {
  const d = section.data || {};
  return sectionShell(section, `<div class="section-spacer" style="--spacer-desktop:${Math.max(0,Number(d.heightDesktop||80))}px;--spacer-mobile:${Math.max(0,Number(d.heightMobile||40))}px;--spacer-bg:${e(d.backgroundColor||'#fff')}"></div>`);
}
function renderSection(section) {
  if (!section || section.enabled === false) return '';
  if (section.type === 'hero') return renderHero(section);
  if (section.type === 'productGrid') return renderProductGrid(section);
  if (section.type === 'mediaSplit') return renderMediaSplit(section);
  if (section.type === 'text') return renderText(section);
  if (section.type === 'categories') return renderCategories(section);
  if (section.type === 'newsletter') return renderNewsletter(section);
  if (section.type === 'marquee') return renderMarquee(section);
  if (section.type === 'countdown') return renderCountdown(section);
  if (section.type === 'gallery') return renderGallery(section);
  if (section.type === 'outfit') return renderOutfit(section);
  if (section.type === 'spacer') return renderSpacer(section);
  return sectionShell(section, `<div class="content-section"><div class="content-inner"><div class="empty-state"><strong>BLOCO ${e(section.type || 'desconhecido')}</strong><span>Edite ou remova este bloco pelo painel.</span></div></div></div>`);
}
function renderInstitutionalPage(page) {
  if (!page) return '';
  if (page.seoTitle) document.title = page.seoTitle;
  if (page.seoDescription) document.querySelector('meta[name="description"]')?.setAttribute('content', page.seoDescription);
  return `<section class="institutional-page"><div class="institutional-inner"><div class="eyebrow">ICANT</div><h1>${e(page.title||'')}</h1><div class="institutional-copy">${e(page.content||'').replace(/\n/g,'<br>')}</div></div></section>`;
}

function renderFooter() {
  const s = state.store.settings; const b = s.brand || {}; const c = s.contact || {}; const f = s.footer || {};
  return `<footer class="footer"><div class="footer-inner"><div><img class="footer-logo" src="${e(safeUrl(b.logo, '/assets/img/icant-logo.png'))}" alt="${e(b.name || 'ICANT')}"><h3>${e(b.slogan || '')}</h3><p>${e(f.text || '')}</p></div><div><h4>NAVEGAÇÃO</h4>${(s.navigation || []).slice(0,7).map(item => `<a href="${e(safeUrl(item.url, '#'))}">${e(item.label)}</a>`).join('')}</div><div><h4>ATENDIMENTO</h4>${c.email ? `<a href="mailto:${e(c.email)}">${e(c.email)}</a>` : ''}${c.whatsapp ? `<a href="https://wa.me/${e(String(c.whatsapp).replace(/\D/g,''))}" target="_blank" rel="noopener">WHATSAPP</a>` : ''}${c.instagram ? `<a href="https://instagram.com/${e(c.instagram.replace('@',''))}" target="_blank" rel="noopener">INSTAGRAM</a>` : ''}<p>${e(c.address || '')}</p></div><div><h4>ICANT</h4>${(state.store.pages||[]).filter(page=>page.enabled!==false).slice(0,8).map(page=>`<a href="/?page=${e(page.slug)}">${e(page.title)}</a>`).join('')||'<a href="#sobre">SOBRE</a><a href="#shop">SHOP</a><a href="#drops">DROPS</a>'}</div></div><div class="footer-bottom"><span>${e(f.copyright || '')}</span><span>CONSTRUÍDO NO PAINEL PRIVADO ICANT</span></div>${s.advanced?.customFooterHTML || ''}</footer>`;
}
function renderMobileBottom() {
  return `<nav class="mobile-bottom" aria-label="Navegação móvel"><a href="/">${svg('home')}<span>INÍCIO</span></a><button data-action="search">${svg('search')}<span>BUSCAR</span></button><a href="#outfits">${svg('shirt')}<span>OUTFIT</span></a><button data-action="cart">${svg('bag')}<span>CARRINHO</span></button><button data-action="account">${svg('user')}<span>PERFIL</span></button></nav>`;
}
function renderStore() {
  if (!state.store) return;
  applyTheme(); const maintenance = state.store.settings?.maintenance;
  if (maintenance?.enabled && !previewMode) {
    app.className = ''; app.innerHTML = `<main class="maintenance"><img src="${e(safeUrl(state.store.settings.brand?.logo, '/assets/img/icant-logo.png'))}" alt="ICANT"><h1>${e(maintenance.title || 'ICANT')}</h1><p>${e(maintenance.message || '')}</p></main>`; return;
  }
  const requestedPage = !previewMode ? new URLSearchParams(location.search).get('page') : '';
  const page = requestedPage ? (state.store.pages || []).find(item => item.slug === requestedPage && item.enabled !== false) : null;
  const sections = page ? renderInstitutionalPage(page) : [...(state.store.sections || [])].sort((a,b) => Number(a.order || 0) - Number(b.order || 0)).map(renderSection).join('');
  app.className = 'store-shell'; app.innerHTML = `${renderHeader()}<main>${sections}</main>${renderFooter()}${renderMobileBottom()}${previewMode ? '<div class="preview-badge">PRÉVIA AO VIVO</div>' : ''}`;
  bindStoreEvents();
}

function startCountdown(element) {
  const update = () => {
    const left = Math.max(0, Number(element.dataset.countdown || 0) - Date.now());
    const days = Math.floor(left / 86400000); const hours = Math.floor(left / 3600000) % 24; const minutes = Math.floor(left / 60000) % 60; const seconds = Math.floor(left / 1000) % 60;
    const set = (selector,value) => { const node=element.querySelector(selector); if(node) node.textContent=String(value).padStart(2,'0'); };
    set('[data-days]',days); set('[data-hours]',hours); set('[data-minutes]',minutes); set('[data-seconds]',seconds);
    if (left <= 0) clearInterval(element._timer);
  };
  update(); element._timer = setInterval(update, 1000);
}

function bindStoreEvents() {
  app.querySelectorAll('[data-action]').forEach(button => button.addEventListener('click', event => {
    event.preventDefault(); const action = button.dataset.action;
    if (action === 'cart') openCart(); if (action === 'search') openSearch(); if (action === 'menu') openMenu(); if (action === 'account') toast('Área de cliente pronta para integração futura.');
  }));
  app.querySelectorAll('.product-card').forEach(card => {
    card.addEventListener('click', event => { if (event.target.closest('[data-favorite]')) return; openProduct(card.dataset.productId); });
    card.addEventListener('keydown', event => { if (event.key === 'Enter') openProduct(card.dataset.productId); });
  });
  app.querySelectorAll('[data-favorite]').forEach(button => button.addEventListener('click', event => { event.stopPropagation(); toggleFavorite(button.dataset.favorite); }));
  app.querySelectorAll('[data-newsletter]').forEach(form => form.addEventListener('submit', event => { event.preventDefault(); const email = form.querySelector('input').value; const list = loadLocal('icant_newsletter', []); if (!list.includes(email)) list.push(email); saveLocal('icant_newsletter', list); form.reset(); toast('Você entrou na lista ICANT.'); }));
  app.querySelectorAll('[data-countdown]').forEach(startCountdown);
  if (previewMode) {
    app.querySelectorAll('[data-preview-section]').forEach(section => {
      section.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); parent.postMessage({ type:'ICANT_SECTION_SELECT', id:section.dataset.previewSection }, location.origin); });
      section.addEventListener('mouseenter', () => section.classList.add('preview-hover'));
      section.addEventListener('mouseleave', () => section.classList.remove('preview-hover'));
    });
  }
}
function toggleFavorite(id) {
  const index = state.favorites.indexOf(id); if (index >= 0) state.favorites.splice(index,1); else state.favorites.push(id);
  saveLocal('icant_favorites', state.favorites); renderStore(); toast(index >= 0 ? 'Removido dos favoritos.' : 'Adicionado aos favoritos.');
}
function isVideoUrl(url) { return /\.(mp4|webm|mov)(\?|$)/i.test(String(url || '')); }
function productMediaMarkup(url, alt = '') {
  if (!url) return '<div class="product-placeholder">SEM FOTO</div>';
  return isVideoUrl(url) ? `<video src="${e(url)}" controls playsinline></video>` : `<img src="${e(url)}" alt="${e(alt)}">`;
}

function openProduct(id) {
  const product = visibleProducts().find(item => item.id === id); if (!product) return;
  state.selectedProduct = product; state.selectedOptions = {};
  const images = productImages(product); const colors = product.colors || []; const sizes = product.sizes || [];
  const colorChoices = colors.length ? `<div class="selector"><div class="selector-label">COR</div><div class="choices">${colors.map((color,index) => `<button class="choice" data-option="color" data-value="${e(typeof color === 'string' ? color : color.name)}">${e(typeof color === 'string' ? color : color.name)}</button>`).join('')}</div></div>` : '';
  const sizeChoices = sizes.length ? `<div class="selector"><div class="selector-label">TAMANHO</div><div class="choices">${sizes.map(size => `<button class="choice" data-option="size" data-value="${e(typeof size === 'string' ? size : size.name)}">${e(typeof size === 'string' ? size : size.name)}</button>`).join('')}</div></div>` : '';
  showLayer(`<div class="modal-wrap" data-close-layer><div class="modal product-modal" data-stop><button class="modal-close" data-close>×</button><div class="product-gallery-shell"><div class="product-gallery" data-product-main>${productMediaMarkup(images[0],product.name)}</div>${images.length>1?`<button class="gallery-arrow prev" data-gallery-step="-1">‹</button><button class="gallery-arrow next" data-gallery-step="1">›</button><div class="product-thumbs">${images.map((url,index)=>`<button class="product-thumb-btn ${index===0?'active':''}" data-gallery-index="${index}">${isVideoUrl(url)?'<span>VÍDEO</span>':`<img src="${e(url)}" alt="">`}</button>`).join('')}</div>`:''}</div><div class="product-detail"><div class="eyebrow">${e(product.brand || 'ICANT')}</div><h1>${e(product.name)}</h1><div class="price-line">${money(product.price)}${Number(product.oldPrice) > Number(product.price) ? `<span class="old-price">${money(product.oldPrice)}</span>` : ''}</div>${product.pricePix?`<div class="pix-price">${money(product.pricePix)} NO PIX</div>`:''}<p class="product-description">${e(product.description || 'Peça selecionada para a loja ICANT.')}</p>${colorChoices}${sizeChoices}<div class="stock-note">${product.preorder?'PRÉ-VENDA • ':''}${productStock(product) > 0 ? `${productStock(product)} unidade(s) disponível(is)` : product.preorder?'Disponível sob encomenda':'Produto esgotado'}</div><div class="product-actions"><button class="btn full" data-add-cart ${(productStock(product) <= 0&&!product.preorder) ? 'disabled' : ''}>${product.preorder?'GARANTIR NA PRÉ-VENDA':'ADICIONAR AO CARRINHO'}</button></div></div></div></div>`);
  let galleryIndex = 0;
  const selectMedia = index => { if (!images.length) return; galleryIndex = (index + images.length) % images.length; const main = document.querySelector('[data-product-main]'); if (main) main.innerHTML = productMediaMarkup(images[galleryIndex], product.name); document.querySelectorAll('[data-gallery-index]').forEach(button => button.classList.toggle('active', Number(button.dataset.galleryIndex) === galleryIndex)); };
  document.querySelectorAll('[data-gallery-index]').forEach(button => button.addEventListener('click', () => selectMedia(Number(button.dataset.galleryIndex))));
  document.querySelectorAll('[data-gallery-step]').forEach(button => button.addEventListener('click', () => selectMedia(galleryIndex + Number(button.dataset.galleryStep))));
  document.querySelectorAll('[data-option]').forEach(button => button.addEventListener('click', () => { document.querySelectorAll(`[data-option="${button.dataset.option}"]`).forEach(item => item.classList.remove('selected')); button.classList.add('selected'); state.selectedOptions[button.dataset.option] = button.dataset.value; }));
  document.querySelector('[data-add-cart]')?.addEventListener('click', addSelectedToCart);
}
function addSelectedToCart() {
  const p = state.selectedProduct; if (!p) return;
  if ((p.colors || []).length && !state.selectedOptions.color) return toast('Selecione uma cor.');
  if ((p.sizes || []).length && !state.selectedOptions.size) return toast('Selecione um tamanho.');
  const variant=selectedVariant(p); if(Array.isArray(p.variants)&&p.variants.length&&!variant)return toast('Essa combinação não existe.'); if(variant&&Number(variant.stock||0)<=0&&!p.preorder)return toast('Essa variação está esgotada.');
  const key = `${p.id}|${state.selectedOptions.color || ''}|${state.selectedOptions.size || ''}`; const existing = state.cart.find(item => item.key === key);
  if (existing) existing.quantity += 1; else state.cart.push({ key, productId:p.id, name:p.name, price:Number(p.price || 0), image:productImages(p)[0] || '', color:state.selectedOptions.color || '', size:state.selectedOptions.size || '', variantSku:variant?.sku||'', quantity:1 });
  saveLocal('icant_cart', state.cart); closeLayer(); updateCounters(); toast('Produto adicionado ao carrinho.');
}
function updateCounters() { document.querySelectorAll('[data-cart-counter]').forEach(counter => counter.textContent = cartCount()); }
function showLayer(html) {
  closeLayer(); const wrap = document.createElement('div'); wrap.id = 'activeLayer'; wrap.innerHTML = html; document.body.appendChild(wrap); document.body.classList.add('no-scroll');
  wrap.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click', closeLayer));
  wrap.querySelectorAll('[data-close-layer]').forEach(backdrop => backdrop.addEventListener('click', closeLayer));
  wrap.querySelectorAll('[data-stop]').forEach(element => element.addEventListener('click', event => event.stopPropagation()));
}
function closeLayer() { document.querySelector('#activeLayer')?.remove(); document.body.classList.remove('no-scroll'); }
function openCart() {
  const coupon=activeCoupon();
  const lines = state.cart.length ? state.cart.map(item => `<div class="cart-line"><div>${item.image ? `<img src="${e(safeUrl(item.image,''))}" alt="">` : '<div class="product-placeholder">SEM FOTO</div>'}</div><div><h4>${e(item.name)}</h4><p>${e([item.color,item.size].filter(Boolean).join(' / '))}</p><strong>${money(item.price)}</strong><div class="qty"><button data-qty="-1" data-key="${e(item.key)}">−</button><span>${Number(item.quantity)}</span><button data-qty="1" data-key="${e(item.key)}">+</button></div></div><button class="remove-line" data-remove="${e(item.key)}">×</button></div>`).join('') : '<div class="empty-state"><strong>SEU CARRINHO ESTÁ VAZIO</strong><span>Escolha uma peça para começar.</span></div>';
  showLayer(`<div class="overlay" data-close-layer></div><aside class="drawer" data-stop><div class="drawer-head"><h2>CARRINHO (${cartCount()})</h2><button class="close-btn" data-close>×</button></div><div class="drawer-body">${lines}${state.cart.length?`<div class="coupon-box"><label>CUPOM</label><div><input data-coupon-input value="${e(state.appliedCoupon||'')}" placeholder="ICANT10"><button data-apply-coupon>APLICAR</button></div>${state.appliedCoupon&&!coupon?'<small>Cupom inválido, vencido ou pedido abaixo do mínimo.</small>':''}${coupon?`<small class="coupon-ok">${e(coupon.code)} aplicado.</small>`:''}</div>`:''}</div><div class="drawer-foot"><div class="totals"><div class="total-row"><span>Subtotal</span><strong>${money(cartTotal())}</strong></div>${coupon?`<div class="total-row"><span>Desconto ${e(coupon.code)}</span><strong>− ${money(cartDiscount())}</strong></div>`:''}<div class="total-row main"><span>Total</span><span>${money(cartGrandTotal())}</span></div></div><button class="btn full" data-checkout ${state.cart.length ? '' : 'disabled'}>FINALIZAR PEDIDO</button></div></aside>`);
  document.querySelectorAll('[data-qty]').forEach(button => button.addEventListener('click', () => changeQty(button.dataset.key, Number(button.dataset.qty))));
  document.querySelectorAll('[data-remove]').forEach(button => button.addEventListener('click', () => removeCart(button.dataset.remove)));
  document.querySelector('[data-apply-coupon]')?.addEventListener('click', () => { state.appliedCoupon=document.querySelector('[data-coupon-input]').value.trim().toUpperCase(); saveLocal('icant_coupon',state.appliedCoupon); openCart(); });
  document.querySelector('[data-checkout]')?.addEventListener('click', checkout);
}
function changeQty(key, delta) { const item = state.cart.find(line => line.key === key); if (!item) return; item.quantity = Math.max(1, item.quantity + delta); saveLocal('icant_cart', state.cart); openCart(); updateCounters(); }
function removeCart(key) { state.cart = state.cart.filter(line => line.key !== key); saveLocal('icant_cart', state.cart); openCart(); updateCounters(); }
function checkout() {
  const c = state.store.settings.contact || {}; const commerce = state.store.settings.commerce || {}; const lines = state.cart.map(item => `• ${item.quantity}x ${item.name}${item.color ? ` | Cor: ${item.color}` : ''}${item.size ? ` | Tam: ${item.size}` : ''} — ${money(item.price * item.quantity)}`).join('\n');
  const coupon = activeCoupon();
  const text = `Olá! Quero finalizar este pedido na ICANT:\n\n${lines}${coupon ? `\n\nCupom: ${coupon.code} (-${money(cartDiscount())})` : ''}\n\nTotal: ${money(cartGrandTotal())}`;
  if (commerce.checkoutMode === 'whatsapp' && c.whatsapp) window.open(`https://wa.me/${String(c.whatsapp).replace(/\D/g,'')}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  else if (c.email) location.href = `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent('Pedido ICANT')}&body=${encodeURIComponent(text)}`;
  else { navigator.clipboard?.writeText(text); toast('Resumo copiado. Configure WhatsApp ou e-mail no painel.'); }
}
function openSearch() {
  showLayer(`<div class="search-screen" data-stop><div class="search-top"><input type="search" data-search-input placeholder="BUSQUE POR PRODUTO, MARCA OU CATEGORIA" autofocus><button class="close-btn" data-close>×</button></div><div class="search-results"><div class="product-grid" data-search-grid></div></div></div>`);
  const input = document.querySelector('[data-search-input]'); const grid = document.querySelector('[data-search-grid]');
  const run = () => { const q = input.value.trim().toLowerCase(); const products = visibleProducts().filter(p => !q || [p.name,p.brand,p.description,(p.tags||[]).join(' ')].join(' ').toLowerCase().includes(q)); grid.innerHTML = products.length ? products.slice(0,30).map(renderProductCard).join('') : '<div class="empty-state"><strong>NENHUM RESULTADO</strong><span>Tente outro termo.</span></div>'; grid.querySelectorAll('.product-card').forEach(card => card.addEventListener('click', () => openProduct(card.dataset.productId))); };
  input.addEventListener('input', run); run(); input.focus();
}
function openMenu() {
  const links = (state.store.settings.navigation || []).map(item => `<a class="btn outline full" href="${e(safeUrl(item.url,'#'))}" data-menu-link>${e(item.label)}</a>`).join('');
  showLayer(`<div class="overlay" data-close-layer></div><aside class="drawer" data-stop><div class="drawer-head"><h2>MENU ICANT</h2><button class="close-btn" data-close>×</button></div><div class="drawer-body" style="display:grid;gap:10px;align-content:start">${links}</div></aside>`);
  document.querySelectorAll('[data-menu-link]').forEach(link => link.addEventListener('click', closeLayer));
}

window.addEventListener('message', event => {
  if (!previewMode || event.origin !== location.origin || event.data?.type !== 'ICANT_PREVIEW_DATA') return;
  state.store = event.data.store; renderStore();
  if (event.data.selectedSectionId) document.querySelector(`[data-preview-section="${CSS.escape(event.data.selectedSectionId)}"]`)?.classList.add('preview-selected');
});
window.addEventListener('keydown', event => { if (event.key === 'Escape') closeLayer(); });

async function fetchStoreState() {
  const sources = [
    rawUrl(CONFIG.storePath, Date.now()),
    `/data/store.json?v=${Date.now()}`
  ];
  let lastError = null;
  for (const source of sources) {
    try {
      const response = await fetch(source, { cache:'no-store' });
      if (!response.ok) throw new Error(`Falha ${response.status}`);
      const data = await response.json();
      if (!data?.published || !data?.draft) throw new Error('Estrutura da loja inválida.');
      return data;
    } catch (error) { lastError = error; }
  }
  throw lastError || new Error('Não foi possível carregar os dados da loja.');
}

async function init() {
  if (standalonePreview) {
    try {
      const data = await fetchStoreState();
      state.store = data.draft;
      renderStore();
    } catch (error) {
      app.innerHTML = `<div class="maintenance"><img src="/assets/img/icant-logo.png" alt="ICANT"><h1>PRÉVIA INDISPONÍVEL</h1><p>${e(error.message)}<br>Abra a prévia pelo editor visual.</p></div>`;
    }
  } else if (previewMode) {
    window.parent.postMessage({ type:'ICANT_PREVIEW_READY' }, location.origin);
    setTimeout(() => { if (!state.store) app.innerHTML = '<div class="loading-screen"><img class="loading-logo" src="/assets/img/icant-logo.png" alt="ICANT"><span>AGUARDANDO DADOS DO EDITOR</span></div>'; }, 700);
  } else {
    try {
      const data = await fetchStoreState();
      state.store = data.published;
      renderStore();
    } catch (error) {
      app.innerHTML = `<div class="maintenance"><img src="/assets/img/icant-logo.png" alt="ICANT"><h1>LOJA TEMPORARIAMENTE INDISPONÍVEL</h1><p>Não foi possível carregar o catálogo agora.<br>Recarregue a página em alguns instantes.</p></div>`;
      console.error('ICANT store load error:', error);
    }
  }
  if ('serviceWorker' in navigator && !previewMode) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
init();
