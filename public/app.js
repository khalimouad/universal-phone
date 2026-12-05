import { sample, database } from './catalog.js';
import { openQuote } from './account.js';

const $ = (selector) => document.querySelector(selector);
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const price = (cents) => money.format(cents / 100);
const [, route, segment] = location.pathname.split('/');
const brands = ['Apple', 'Samsung', 'Google'];
const categories = ['Phones', 'Accessories', 'Parts', 'Displays', 'Batteries', 'Charging', 'Tools'];
const tags = { 'in-stock': 'In stock', 'under-25': 'Under $25' };
const collectionValue = [...brands, ...categories].find(name => name.toLowerCase() === segment);
const search = $('#search input');
const detail = $('#detail');
const cartDialog = $('#cart');
let products = sample;
let filter = collectionValue || 'All';
let saved = [];
try {
  const stored = JSON.parse(localStorage.getItem('universal-saved'));
  if (Array.isArray(stored)) saved = stored.filter(item => typeof item === 'string');
} catch {}
let catalogStatus = 'Loading catalog…';
let cart = {};
try {
  const saved = JSON.parse(localStorage.getItem('bench-cart'));
  if (saved && typeof saved === 'object') {
    cart = Object.fromEntries(Object.entries(saved).filter(([, qty]) => Number.isSafeInteger(qty) && qty > 0));
  }
} catch {
  // The cart still works for this visit when browser storage is unavailable.
}

function el(tag, value, className) {
  const element = document.createElement(tag);
  if (value) element.textContent = value;
  if (className) element.className = className;
  return element;
}

const devicePhotos = {
  'UM-IP15-128': 'iphone-15',
  'UM-S24-128': 'galaxy-s24',
  'UM-PX8-128': 'pixel-8'
};

function art(product) {
  const wrapper = el('div', '', 'part-art ' + product.category);
  const images = { Displays: 'display', Batteries: 'battery', Charging: 'charging', Tools: 'tools' };
  const photo = devicePhotos[product.sku];
  const image = photo ?? images[product.category];
  wrapper.setAttribute('aria-hidden', 'true');
  if (!image) {
    wrapper.append(el('i'));
    return wrapper;
  }
  const img = new Image();
  img.src = '/images/' + image + '.webp';
  if (photo) {
    wrapper.classList.add('device-art');
    img.className = 'device-photo device-photo--' + photo;
  }
  img.alt = '';
  img.loading = 'lazy';
  img.addEventListener('error', () => {
    wrapper.replaceChildren(el('i', product.category === 'Batteries' ? 'ϟ' : ''));
  });
  wrapper.append(img);
  return wrapper;
}

function addButton(product, amount = () => 1, label = '+ Add') {
  const button = el('button', product.stock ? label : 'Sold out', 'add');
  button.setAttribute('aria-label', 'Add ' + product.name + ' to cart');
  button.disabled = !product.stock;
  button.onclick = () => {
    if ((cart[product.sku] ?? 0) >= product.stock) {
      button.textContent = 'Stock limit';
      return;
    }
    const requested = amount();
    const remaining = product.stock - (cart[product.sku] ?? 0);
    changeQuantity(product, requested);
    button.textContent = requested > remaining ? 'Added ' + remaining + ' (stock limit)' : 'Added ✓';
    setTimeout(() => { button.textContent = label; }, 850);
  };
  return button;
}

function productLink(product, label) {
  const link = el('a', label, 'product-link');
  link.href = '/products/' + encodeURIComponent(product.sku);
  return link;
}

const volumeTiers = [
  { minimum: 10, percent: 10 },
  { minimum: 5, percent: 5 },
  { minimum: 1, percent: 0 }
];

function unitPrice(product, quantity) {
  const tier = volumeTiers.find(item => quantity >= item.minimum) || volumeTiers[2];
  return Math.round(product.price_cents * (100 - tier.percent) / 100);
}

function productDetails(product) {
  const panel = el('div', '', 'product-layout');
  const info = el('div', '', 'product-info');
  const meta = el('div', '', 'item-meta');
  meta.append(el('small', product.category + ' / ' + product.sku),
    el('span', product.stock ? product.stock + ' in stock' : 'Sold out', product.stock ? 'stock-pill available' : 'stock-pill'));
  const priceLine = el('div', '', 'unit-price');
  const displayedPrice = el('strong');
  priceLine.append(displayedPrice, el('span', 'per unit'));
  const purchase = el('section', '', 'purchase-panel');
  const tiers = el('div', '', 'tier-options');
  const quantity = el('input');
  quantity.type = 'number';
  quantity.min = '1';
  quantity.value = '1';
  quantity.setAttribute('aria-label', 'Quantity to add');
  const add = addButton(product, () => quantity.valueAsNumber, 'Add to cart');
  const quantityLabel = el('label', 'Quantity');
  quantityLabel.append(quantity);
  const controls = el('div', '', 'item-actions');
  controls.append(quantityLabel, add, saveButton(product));

  function refresh() {
    const inCart = Math.min(product.stock, cart[product.sku] || 0);
    quantity.max = String(product.stock - inCart);
    quantity.disabled = inCart >= product.stock;
    add.disabled = quantity.disabled || !quantity.value || !quantity.validity.valid;
    const combined = Math.min(product.stock, inCart + (quantity.valueAsNumber || 0));
    const active = volumeTiers.find(tier => combined >= tier.minimum);
    displayedPrice.textContent = price(unitPrice(product, combined));
    for (const button of tiers.children) {
      const minimum = Number(button.dataset.minimum);
      button.classList.toggle('current-tier', active?.minimum === minimum);
      button.disabled = quantity.disabled;
    }
  }
  for (const tier of [...volumeTiers].reverse()) {
    if (tier.minimum > product.stock) continue;
    const option = el('button');
    option.dataset.minimum = tier.minimum;
    option.append(el('small', tier.minimum + '+ units'), el('strong', price(unitPrice(product, tier.minimum))));
    option.onclick = () => {
      quantity.value = String(Math.max(1, tier.minimum - (cart[product.sku] || 0)));
      refresh();
    };
    tiers.append(option);
  }
  quantity.oninput = refresh;
  add.addEventListener('click', refresh);
  add.addEventListener('focus', refresh);
  quantity.addEventListener('focus', refresh);
  purchase.append(el('h3', 'Demo volume pricing'), tiers, controls);
  info.append(meta, el('h2', product.name), priceLine, el('p', product.description, 'item-description'),
    el('small', 'Compatible with ' + product.model, 'compatibility'), purchase);
  panel.append(art(product), info);
  refresh();
  return panel;
}

function showDetail(product) {
  $('#detail-content').replaceChildren(productDetails(product), productLink(product, 'Open product page'));
  detail.showModal();
}

function renderProductPage() {
  const sku = (route === 'products' ? segment : new URLSearchParams(location.search).get('product'));
  if (!sku) return;
  document.querySelectorAll('main > section').forEach(section => { section.hidden = true; });
  const page = $('#product-page');
  page.hidden = false;
  const back = el('a', '← Back to catalog', 'product-link');
  back.href = '/shop';
  const product = products.find(item => encodeURIComponent(item.sku) === sku || item.sku === sku);
  page.replaceChildren(back, product ? productDetails(product) : el('h2', 'Product unavailable'));
  if (product) document.title = product.name + ' | Universal Mobile';
}

function saveButton(product) {
  const button = el('button', saved.includes(product.sku) ? 'Saved' : 'Save', 'save');
  button.setAttribute('aria-pressed', String(saved.includes(product.sku)));
  button.setAttribute('aria-label', (saved.includes(product.sku) ? 'Remove ' : 'Save ') + product.name);
  button.onclick = () => {
    saved = saved.includes(product.sku) ? saved.filter(sku => sku !== product.sku) : [...saved, product.sku];
    try { localStorage.setItem('universal-saved', JSON.stringify(saved)); } catch {}
    button.textContent = saved.includes(product.sku) ? 'Saved' : 'Save';
    button.setAttribute('aria-pressed', String(saved.includes(product.sku)));
    button.setAttribute('aria-label', (saved.includes(product.sku) ? 'Remove ' : 'Save ') + product.name);
    if (!detail.open && !button.closest('#product-page')) renderProducts();
    renderSaved();
  };
  return button;
}

function renderSaved() {
  const items = products.filter(product => saved.includes(product.sku));
  $('#saved-count').textContent = items.length;
  const wishlistContent = $('#wishlist-content') || $('#saved-content');
  wishlistContent.replaceChildren(...(items.length ? items.map(product => {
    const line = el('div', '', 'cart-line');
    const name = el('div');
    name.append(productLink(product, product.name), el('small', price(product.price_cents)));
    line.append(art(product), name, saveButton(product), addButton(product));
    return line;
  }) : [el('p', 'You have no saved products yet.')]));
}

function populateFilters() {
  for (const [selector, field] of [['#brand', 'brand'], ['#category', 'category']]) {
    const select = $(selector);
    const selected = select.value;
    select.replaceChildren(select.options[0]);
    for (const value of [...new Set(products.map(product => product[field]))].sort()) {
      const option = el('option', value);
      option.value = value;
      select.append(option);
    }
    select.value = selected;
  }
}

function card(product) {
  const article = el('article', '', 'product');
  const title = el('h3');
  title.append(productLink(product, product.name));
  const preview = el('button', 'Quick view', 'quick-view');
  preview.onclick = () => showDetail(product);
  const row = el('div', '', 'row');
  row.append(el('b', price(product.price_cents)), addButton(product));
  article.append(saveButton(product), art(product), el('small', product.category + ' · ' + product.sku), title, preview, el('small', product.stock ? 'In stock' : 'Sold out'), row);
  return article;
}

let sortOrder = 'featured';
const filterFields = ['#brand', '#category', '#price-min', '#price-max', '#stock-only'];
const productNames = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

function resetFilter(field) {
  if (field.type === 'checkbox') field.checked = false;
  else field.value = '';
}

function renderProducts() {
  const minimum = $('#price-min');
  const maximum = $('#price-max');
  const invalidRange = !minimum.validity.valid || !maximum.validity.valid ||
    (minimum.value !== '' && maximum.value !== '' && minimum.valueAsNumber > maximum.valueAsNumber);
  $('#price-error').hidden = !invalidRange;
  $('#filter-done').disabled = invalidRange;
  const low = minimum.value === '' || invalidRange ? 0 : Math.round(minimum.valueAsNumber * 100);
  const high = maximum.value === '' || invalidRange ? Infinity : Math.round(maximum.valueAsNumber * 100);
  const query = search.value.trim().toLowerCase();
  const matches = products.filter((p) => {
    if (route === 'tags' && segment === 'in-stock' && !p.stock) return false;
    if (route === 'tags' && segment === 'under-25' && p.price_cents >= 2500) return false;
    if ($('#brand').value && p.brand !== $('#brand').value) return false;
    if ($('#category').value && p.category !== $('#category').value) return false;
    if ($('#stock-only').checked && !p.stock) return false;
    if (p.price_cents < low || p.price_cents > high) return false;
    if (filter === 'Parts' && !['Displays', 'Batteries', 'Charging'].includes(p.category)) return false;
    if (filter !== 'All' && filter !== 'Parts' && p.brand !== filter && p.category !== filter) return false;
    return matchesQuery(p, query);
  });
  const order = sortOrder;
  if (order === 'low' || order === 'high') matches.sort((a, b) => (a.price_cents - b.price_cents) * (order === 'low' ? 1 : -1));
  if (order === 'az' || order === 'za') matches.sort((a, b) => productNames.compare(a.name, b.name) * (order === 'az' ? 1 : -1));
  const chips = [
    ['#brand', $('#brand').value], ['#category', $('#category').value],
    ['#price-min', low > 0 ? 'From ' + price(low) : ''],
    ['#price-max', Number.isFinite(high) ? 'Up to ' + price(high) : ''],
    ['#stock-only', $('#stock-only').checked ? 'In stock' : '']
  ].filter(([, label]) => label);
  $('#filter-count').textContent = chips.length;
  $('#filter-count').hidden = !chips.length;
  $('#active-filters').hidden = !chips.length;
  $('#active-filters').replaceChildren(...chips.map(([selector, label]) => {
    const button = el('button', label + ' ×');
    button.setAttribute('aria-label', 'Remove filter: ' + label);
    button.onclick = () => {
      resetFilter($(selector));
      renderProducts();
      $('#filter-toggle').focus();
    };
    return button;
  }));
  $('#filter-done').textContent = 'Show ' + matches.length + (matches.length === 1 ? ' product' : ' products');
  $('#catalog-heading').textContent = query ? 'Search results' : filter === 'All' ? 'Featured products' : filter === 'Parts' ? 'Phone parts' : filter;
  const count = matches.length ? matches.length + (matches.length === 1 ? ' product' : ' products') : 'No products found. Try another search or category.';
  $('#results').textContent = catalogStatus ? count + ' · ' + catalogStatus : count;
  $('#products').replaceChildren(...matches.map(card));
}

function changeQuantity(product, delta) {
  const quantity = Math.min(product.stock, (cart[product.sku] ?? 0) + delta);
  if (quantity > 0) cart[product.sku] = quantity;
  else delete cart[product.sku];
  try { localStorage.setItem('bench-cart', JSON.stringify(cart)); } catch {}
  renderCart();
}

function renderCart() {
  let count = 0;
  let total = 0;
  let savings = 0;
  const lines = products.flatMap((product) => {
    const quantity = Math.min(product.stock, cart[product.sku] ?? 0);
    if (!quantity) return [];
    count += quantity;
    const each = unitPrice(product, quantity);
    total += quantity * each;
    savings += quantity * (product.price_cents - each);
    const line = el('div', '', 'cart-line');
    const name = el('div');
    name.append(productLink(product, product.name), el('small', price(each) + ' each'), el('b', price(quantity * each)));
    const remove = el('button', 'Remove', 'quick-view');
    remove.setAttribute('aria-label', 'Remove ' + product.name + ' from cart');
    remove.onclick = () => { changeQuantity(product, -quantity); (route === 'cart' ? $('#shopping-page h1') : $('#cart button')).focus(); };
    name.append(remove);
    const stepper = el('div');
    for (const delta of [-1, 1]) {
      if (delta === 1) stepper.append(el('span', String(quantity)));
      const button = el('button', delta === -1 ? '−' : '+');
      button.setAttribute('aria-label', (delta === -1 ? 'Reduce quantity of ' : 'Increase quantity of ') + product.name);
      button.disabled = delta === 1 && quantity >= product.stock;
      button.onclick = () => {
        changeQuantity(product, delta);
        const replacement = [...(route === 'cart' ? $('#shopping-page') : cartDialog).querySelectorAll('button')].find((item) => item.getAttribute('aria-label') === button.getAttribute('aria-label') && !item.disabled);
        (replacement ?? (route === 'cart' ? $('#shopping-page h1') : $('#cart button'))).focus();
      };
      stepper.append(button);
    }
    line.append(art(product), name, stepper);
    return [line];
  });
  $('#cart-count').textContent = count;
  for (const input of document.querySelectorAll('.item-actions input')) input.oninput();
  const cartContent = route === 'cart' ? $('#shopping-page .shopping-content') : $('#cart-content');
  if (!cartContent) return;
  cartContent.replaceChildren(...lines, ...(savings ? [el('p', 'Volume savings ' + price(savings), 'volume-savings')] : []), el('p', count ? 'Estimated subtotal ' + price(total) : 'Your cart is empty.'));
  if (route === 'cart' && count) {
    const quote = el('button', 'Request a quote', 'primary');
    quote.onclick = () => {
      const items = products.flatMap(product => {
        const quantity = Math.min(product.stock, cart[product.sku] ?? 0);
        return quantity > 0 ? [{ sku: product.sku, quantity }] : [];
      });
      openQuote(items, count);
    };
    cartContent.append(el('p', 'Final pricing and availability are confirmed in your quote.'), quote);
  }
}

function useFilter(next) {
  location.href = next === 'All' ? '/shop' : (brands.includes(next) ? '/brands/' : '/categories/') + next.toLowerCase();
}

function applyLegacyFilter(next) {
  filter = next;
  if ($('#menu-drawer').open) $('#menu-drawer').close();
  $('#brand').value = '';
  $('#category').value = '';
  $('#stock-only').checked = false;
  search.value = '';
  for (const button of document.querySelectorAll('nav [data-filter]')) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === next));
  }
  renderProducts();
  const catalog = $('#catalog');
  catalog.tabIndex = -1;
  catalog.focus({ preventScroll: true });
  catalog.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}

for (const button of document.querySelectorAll('[data-filter]')) {
  button.onclick = () => useFilter(button.dataset.filter);
}
const preview = $('#search-preview');
const suggestions = $('#suggestions');
function searchCatalog(query) {
  location.href = '/shop?q=' + encodeURIComponent(query.trim()) + '#catalog';
}
function matchesQuery(product, query) {
  const normalize = value => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const text = normalize([product.name, product.sku, product.model, product.brand, product.category].join(' '));
  return normalize(query).split(/\s+/).every(word => text.includes(word));
}
function updateSuggestions() {
  const query = search.value.trim();
  preview.hidden = false;
  suggestions.replaceChildren();
  $('#search-label').textContent = query ? 'Matching products' : 'Suggested searches';
  if (query) {
    const matches = products.filter(product => matchesQuery(product, query));
    for (const product of matches.slice(0, 5)) {
      const link = productLink(product, product.name);
      link.append(el('small', product.sku + ' · ' + price(product.price_cents)));
      suggestions.append(link);
    }
    if (!matches.length) suggestions.append(el('p', 'No matches. Try a model, part name, or SKU.'));
  } else {
    for (const term of ['iPhone 15 screen', 'Galaxy battery', 'USB-C', 'Pixel 8', 'Screwdriver']) {
      if (!products.some(product => matchesQuery(product, term))) continue;
      const button = el('button', term);
      button.type = 'button';
      button.onclick = () => searchCatalog(term);
      suggestions.append(button);
    }
  }
}
search.addEventListener('focus', updateSuggestions);
search.addEventListener('click', updateSuggestions);
search.addEventListener('input', updateSuggestions);
$('#search').onsubmit = event => { event.preventDefault(); searchCatalog(search.value); };
function dismissSuggestions() {
  search.focus();
  preview.hidden = true;
}
$('#search-dismiss').onclick = dismissSuggestions;
$('#search').addEventListener('keydown', event => {
  if (event.key === 'Escape') dismissSuggestions();
});
$('#search').addEventListener('focusout', event => {
  if (!$('#search').contains(event.relatedTarget)) preview.hidden = true;
});
document.addEventListener('pointerdown', event => {
  if (!$('#search').contains(event.target)) preview.hidden = true;
});

$('#sort-toggle').onclick = () => {
  document.querySelector('input[name="order"][value="' + sortOrder + '"]').checked = true;
  $('#sort-sheet').showModal();
};
$('#sort-apply').onclick = () => {
  const choice = document.querySelector('input[name="order"]:checked');
  sortOrder = choice.value;
  $('#sort-toggle').textContent = 'Sort · ' + choice.parentElement.textContent.trim();
  $('#sort-sheet').close();
  renderProducts();
};
let previousFilters = [];
for (const selector of filterFields) $(selector).addEventListener('input', renderProducts);
$('#filter-toggle').onclick = () => {
  previousFilters = filterFields.map(selector => $(selector).type === 'checkbox' ? $(selector).checked : $(selector).value);
  $('#filters').returnValue = '';
  $('#filters').showModal();
};
$('#filter-done').onclick = () => $('#filters').close('apply');
function discardFilters() {
  filterFields.forEach((selector, index) => {
    const field = $(selector);
    field[field.type === 'checkbox' ? 'checked' : 'value'] = previousFilters[index];
  });
  renderProducts();
}
$('#filters').addEventListener('cancel', discardFilters);
$('#filters form').addEventListener('submit', discardFilters);
$('#clear-filters').onclick = () => {
  filterFields.forEach(selector => resetFilter($(selector)));
  renderProducts();
};
$('#saved-toggle').onclick = () => { renderSaved(); $('#saved').showModal(); };
$('#bulk-open').onclick = () => {
  $('#bulk-message').textContent = '';
  $('#bulk-order').showModal();
};
$('#bulk-form').onsubmit = event => {
  event.preventDefault();
  const requested = new Map();
  const errors = [];
  const rows = $('#bulk-lines').value.trim().split(/\r?\n/);
  rows.forEach((row, index) => {
    if (!row.trim()) return;
    const match = row.trim().match(/^(\S+?)(?:\s*,\s*|\s+)([1-9]\d*)$/);
    const product = match && products.find(item => item.sku.toUpperCase() === match[1].toUpperCase());
    if (!product) {
      errors.push('Line ' + (index + 1) + ': enter a catalog SKU and a positive whole quantity.');
      return;
    }
    requested.set(product, (requested.get(product) || 0) + Number(match[2]));
  });
  for (const [product, qty] of requested) {
    const available = Math.max(0, product.stock - (cart[product.sku] || 0));
    if (qty > available) errors.push(product.sku + ': you can add ' + available + ' more.');
  }
  if (errors.length || !requested.size) {
    $('#bulk-message').textContent = errors.join(' ') || 'Enter at least one SKU.';
    return;
  }
  for (const [product, qty] of requested) cart[product.sku] = (cart[product.sku] || 0) + qty;
  try { localStorage.setItem('bench-cart', JSON.stringify(cart)); } catch {}
  renderCart();
  $('#bulk-form').reset();
  $('#bulk-order').close();
  cartDialog.showModal();
};
$('#cart-toggle').onclick = () => cartDialog.showModal();
$('#locale-toggle').onclick = () => $('#locale-dialog').showModal();
$('.footer-locale').onclick = () => $('#locale-dialog').showModal();
const drawer = $('#menu-drawer');
const menuToggle = $('#menu-toggle');
menuToggle.onclick = () => {
  drawer.showModal();
  menuToggle.setAttribute('aria-expanded', 'true');
};
drawer.addEventListener('close', () => {
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.focus({ preventScroll: true });
});
drawer.addEventListener('click', event => {
  if (event.target === drawer) drawer.close();
});
$('#drawer-saved').onclick = () => {
  drawer.close();
  if (route === 'wishlist') { $('#shopping-page h1').focus(); return; }
  renderSaved();
  $('#saved').showModal();
};
$('#drawer-cart').onclick = () => {
  drawer.close();
  if (route === 'cart') { $('#shopping-page h1').focus(); return; }
  cartDialog.showModal();
};

if (['shop', 'brands', 'categories', 'tags'].includes(route)) {
  document.querySelectorAll('main > .hero, main > .devices, main > .brand-strip').forEach(section => { section.hidden = true; });
  const heading = collectionValue === 'Parts' ? 'Phone parts' : collectionValue || tags[segment] || 'Shop all products';
  $('#collection').hidden = false;
  $('#collection').append(el('h1', heading));
  document.title = heading + ' | Universal Mobile';
}
if (['cart', 'wishlist'].includes(route)) {
  document.querySelectorAll('main > section, .collection-shortcuts').forEach(section => { section.hidden = true; });
  const page = $('#shopping-page');
  page.hidden = false;
  const heading = el('h1', route === 'cart' ? 'Shopping cart' : 'Wishlist');
  heading.tabIndex = -1;
  const content = el('div', '', 'shopping-content');
  if (route === 'wishlist') content.id = 'wishlist-content';
  const link = el('a', '← Continue shopping', 'product-link');
  link.href = '/shop';
  page.append(heading, content, link);
}
if (route === 'cart') $('#cart-toggle').onclick = () => $('#shopping-page h1').focus();
if (route === 'wishlist') $('#saved-toggle').onclick = () => $('#shopping-page h1').focus();
populateFilters();
renderProducts();
renderCart();
renderSaved();

try {
  const url = new URL('/rest/v1/bench_products', database.url);
  url.search = new URLSearchParams({
    select: 'sku,name,brand,model,category,price_cents,stock,description',
    order: 'featured_rank.asc,sku.asc',
    limit: '1000'
  });
  const response = await fetch(url, { headers: { apikey: database.key }, signal: AbortSignal.timeout(6000) });
  if (!response.ok) throw new Error('Catalog request failed');
  products = await response.json();
  catalogStatus = '';
} catch {
  catalogStatus = 'Showing a sample catalog while the database is unavailable';
}
populateFilters();
renderProducts();
renderCart();
renderSaved();

renderSaved();
renderProductPage();
const initialParams = new URLSearchParams(location.search);
if (initialParams.has('category')) applyLegacyFilter(initialParams.get('category'));
if (initialParams.has('q')) { search.value = initialParams.get('q'); renderProducts(); }

const heroControls = [...document.querySelectorAll('.hero-controls button')];
for (const button of heroControls) {
  button.onclick = () => {
    for (const control of heroControls) {
      const selected = control === button;
      control.setAttribute('aria-pressed', String(selected));
      document.getElementById(control.getAttribute('aria-controls')).hidden = !selected;
    }
  };
}
$('#hero-bulk').onclick = () => $('#bulk-open').click();
