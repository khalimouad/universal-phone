import { sample, database } from './catalog.js';

const $ = (selector) => document.querySelector(selector);
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const price = (cents) => money.format(cents / 100);
const search = $('#search input');
const detail = $('#detail');
const cartDialog = $('#cart');
let products = sample;
let filter = 'All';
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

function art(product) {
  const wrapper = el('div', '', 'part-art ' + product.category);
  const images = { Displays: 'display', Batteries: 'battery', Charging: 'charging', Tools: 'tools' };
  wrapper.setAttribute('aria-hidden', 'true');
  if (!images[product.category]) {
    wrapper.append(el('i', product.category === 'Accessories' ? '↯' : ''));
    return wrapper;
  }
  const img = new Image();
  img.src = '/images/' + images[product.category] + '.webp';
  img.alt = '';
  img.loading = 'lazy';
  img.addEventListener('error', () => {
    wrapper.replaceChildren(el('i', product.category === 'Batteries' ? 'ϟ' : ''));
  });
  wrapper.append(img);
  return wrapper;
}

function addButton(product) {
  const button = el('button', product.stock ? '+ Add' : 'Sold out', 'add');
  button.setAttribute('aria-label', 'Add ' + product.name + ' to cart');
  button.disabled = !product.stock;
  button.onclick = () => {
    if ((cart[product.sku] ?? 0) >= product.stock) {
      button.textContent = 'Stock limit';
      return;
    }
    changeQuantity(product, 1);
    button.textContent = 'Added ✓';
    setTimeout(() => { button.textContent = '+ Add'; }, 850);
  };
  return button;
}

function showDetail(product) {
  const meta = el('p', product.model + ' · ' + product.sku);
  const stock = el('p', product.stock ? product.stock + ' in stock' : 'Sold out');
  const title = el('h3', product.name);
  $('#detail-content').replaceChildren(art(product), title, meta, el('p', product.description), stock, el('p', price(product.price_cents)), addButton(product));
  detail.showModal();
}

function card(product) {
  const article = el('article', '', 'product');
  const title = el('button', '', 'title');
  title.append(el('h3', product.name));
  title.onclick = () => showDetail(product);
  const row = el('div', '', 'row');
  row.append(el('b', price(product.price_cents)), addButton(product));
  article.append(art(product), el('small', product.category + ' · ' + product.sku), title, el('small', product.stock ? 'In stock' : 'Sold out'), row);
  return article;
}

function renderProducts() {
  const query = search.value.trim().toLowerCase();
  const matches = products.filter((p) => {
    if (filter === 'Parts' && !['Displays', 'Batteries', 'Charging'].includes(p.category)) return false;
    if (filter !== 'All' && filter !== 'Parts' && p.brand !== filter && p.category !== filter) return false;
    return query.split(/\s+/).every((word) => [p.name, p.sku, p.brand, p.model, p.category].join(' ').toLowerCase().includes(word));
  });
  const order = $('#sort').value;
  if (order !== 'featured') matches.sort((a, b) => (a.price_cents - b.price_cents) * (order === 'low' ? 1 : -1));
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
  const lines = products.flatMap((product) => {
    const quantity = Math.min(product.stock, cart[product.sku] ?? 0);
    if (!quantity) return [];
    count += quantity;
    total += quantity * product.price_cents;
    const line = el('div', '', 'cart-line');
    const name = el('div');
    name.append(el('b', product.name), el('small', price(product.price_cents) + ' each'));
    const stepper = el('div');
    for (const delta of [-1, 1]) {
      if (delta === 1) stepper.append(el('span', String(quantity)));
      const button = el('button', delta === -1 ? '−' : '+');
      button.setAttribute('aria-label', (delta === -1 ? 'Reduce quantity of ' : 'Increase quantity of ') + product.name);
      button.disabled = delta === 1 && quantity >= product.stock;
      button.onclick = () => {
        changeQuantity(product, delta);
        const replacement = [...$('#cart-content').querySelectorAll('button')].find((item) => item.getAttribute('aria-label') === button.getAttribute('aria-label') && !item.disabled);
        (replacement ?? $('#cart button')).focus();
      };
      stepper.append(button);
    }
    line.append(name, stepper);
    return [line];
  });
  $('#cart-count').textContent = count;
  $('#cart-content').replaceChildren(...lines, el('p', count ? 'Subtotal ' + price(total) : 'Your cart is empty.'), ...(count ? [el('p', 'This is a sample catalog. Checkout is unavailable.')] : []));
}

function useFilter(next) {
  filter = next;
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
$('#search').onsubmit = (event) => {
  event.preventDefault();
  filter = 'All';
  for (const button of document.querySelectorAll('nav [data-filter]')) button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  renderProducts();
  $('#catalog').scrollIntoView();
};
$('#sort').onchange = renderProducts;
$('#cart-toggle').onclick = () => cartDialog.showModal();

renderProducts();
renderCart();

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
renderProducts();
renderCart();
