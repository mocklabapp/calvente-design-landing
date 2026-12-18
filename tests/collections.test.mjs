// @ts-check
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import test from 'node:test';
import { stepView } from '../src/lib/gallery.ts';
import { filterCategories, nextProduct, parseCatalog } from '../src/lib/products.ts';

const file = (/** @type {string} */ path) => new URL(`../${path}`, import.meta.url);
const raw = JSON.parse(await readFile(file('src/data/products.json'), 'utf8'));

const text = (/** @type {string} */ value) => ({ es: value, en: value });
const size = (/** @type {string} */ src) => ({ src, width: 10, height: 8 });
const image = {
  ...size('/products/mesa-x/mesa-x-01.webp'),
  medium: size('/products/mesa-x/mesa-x-01-1920.webp'),
  thumb: size('/products/mesa-x/mesa-x-01-thumb.webp'),
  alt: text('Mesa X, vista 1'),
};
const category = { id: 'tables', name: text('Mesas') };
const collection = { id: 'estudio', order: 1, name: text('Estudio'), description: text('d'), products: ['mesa-x'] };
const product = {
  id: 'mesa-x', collection: 'estudio', category: 'tables', order: 1, name: text('Mesa X'),
  description: text('d'), materials: { es: ['Roble'], en: ['Oak'] }, images: [image], related: [],
};
/** @param {Record<string, unknown>} [overrides] */
const catalog = (overrides = {}) => ({
  categories: [category], collections: [collection], products: [{ ...product, ...overrides }],
});
const anyImage = () => true;

test('the shipped catalog validates and every image size exists in public/', async () => {
  const parsed = parseCatalog(raw, anyImage);
  assert.equal(parsed.products.length, 24);
  assert.equal(parsed.collections.length, 5);
  let count = 0;
  for (const { images } of parsed.products) {
    for (const { src, medium, thumb } of images) {
      for (const path of [src, medium.src, thumb.src]) await access(file(`public${path}`));
      count += 1;
    }
  }
  assert.equal(count, 126);
});

test('the shipped catalog carries no prices or costs', () => {
  assert.doesNotMatch(JSON.stringify(raw), /price|cost|precio|€/i);
});

test('products follow catalog order and wrap to the first piece', () => {
  const { products } = parseCatalog(raw, anyImage);
  assert.equal(products[0]?.id, 'silla-cuerdas');
  assert.equal(nextProduct(products, 'silla-cuerdas')?.id, 'lampara-mesa');
  assert.equal(nextProduct(products, 'escritorio-tablero-deslizante')?.id, 'silla-cuerdas');
  assert.equal(nextProduct(products, 'missing'), undefined);
});

test('the filter lists only categories with products, with their counts', () => {
  const entries = filterCategories(parseCatalog(raw, anyImage));
  assert.deepEqual(entries.map(({ category: { id }, count }) => [id, count]), [
    ['chairs', 2], ['seating', 1], ['tables', 6], ['desks', 3], ['storage', 8], ['lighting', 3],
    ['accessories', 1],
  ]);
  const empty = filterCategories(parseCatalog({ ...catalog(), categories: [category, { id: 'x', name: text('X') }] },
    anyImage));
  assert.deepEqual(empty.map(({ category: { id } }) => id), ['tables']);
});

test('variants are optional and translations cover es and en only', () => {
  assert.equal(parseCatalog(catalog(), anyImage).products[0]?.variants, undefined);
  const parsed = parseCatalog(catalog({ variants: { es: ['Rojo'], en: ['Red'] } }), anyImage);
  assert.deepEqual(parsed.products[0]?.variants, { es: ['Rojo'], en: ['Red'] });
  assert.throws(() => parseCatalog(catalog({ name: { es: 'X', fr: 'X' } }), anyImage),
    /Product "mesa-x": missing or invalid name\./);
});

const invalid = (/** @type {string} */ field) => `[products] Product "mesa-x": missing or invalid ${field}.`;
/** @type {[string, unknown, string][]} */
const rejected = [
  ['a non-object catalog', null, '[products] Malformed catalog: expected categories, collections and products.'],
  ['an empty product list', { ...catalog(), products: [] },
    '[products] Malformed catalog: expected categories, collections and products.'],
  ['a malformed category', { ...catalog(), categories: [{ id: 'Mesas', name: text('M') }] },
    '[products] Malformed category at index 0.'],
  ['a malformed collection', { ...catalog(), collections: [{ id: 'estudio' }] },
    '[products] Malformed collection at index 0.'],
  ['a non-object product', { ...catalog(), products: ['x'] }, '[products] Malformed product at index 0.'],
  ['an unsafe product id', catalog({ id: 'Mesa X' }), '[products] Malformed product at index 0.'],
  ['a missing name translation', catalog({ name: { es: 'X' } }), invalid('name')],
  ['a missing description', catalog({ description: undefined }), invalid('description')],
  ['empty materials', catalog({ materials: { es: [], en: ['Oak'] } }), invalid('materials')],
  ['malformed variants', catalog({ variants: { es: ['Rojo'] } }), invalid('variants')],
  ['no images', catalog({ images: [] }), invalid('images')],
  ['an image outside the product folder', catalog({ images: [{ ...image, src: '/products/otra/a.webp' }] }),
    invalid('images')],
  ['an image path with traversal', catalog({ images: [{ ...image, thumb: size('/products/mesa-x/../a.webp') }] }),
    invalid('images')],
  ['an image without dimensions', catalog({ images: [{ ...image, width: 0 }] }), invalid('images')],
  ['an image without alt text', catalog({ images: [{ ...image, alt: { es: 'a' } }] }), invalid('images')],
  ['malformed related ids', catalog({ related: 'mesa-y' }), invalid('related')],
  ['an unknown category', catalog({ category: 'bancos' }), '[products] Product "mesa-x": unknown category "bancos".'],
  ['an unknown collection', catalog({ collection: 'otra' }),
    '[products] Product "mesa-x": unknown collection "otra".'],
  ['an unknown related product', catalog({ related: ['mesa-y'] }),
    '[products] Product "mesa-x": unknown related product "mesa-y".'],
  ['a duplicate id', { ...catalog(), products: [product, product] }, '[products] Duplicate product id "mesa-x".'],
];
for (const [name, value, message] of rejected) {
  test(`parseCatalog rejects ${name}`, () => {
    assert.throws(() => parseCatalog(value, anyImage), { message });
  });
}

test('parseCatalog rejects an image the project does not have', () => {
  const ghost = '/products/mesa-x/mesa-x-01-thumb.webp';
  assert.throws(() => parseCatalog(catalog(), (src) => src !== ghost),
    { message: `[products] Product "mesa-x": unknown image "${ghost}".` });
});

// Generated-HTML checks read the build output, so they need the parent's build first.
const read = (/** @type {string} */ path) => readFile(file(`dist/client/${path}/index.html`), 'utf8');
const hrefs = (/** @type {string} */ markup) =>
  [...markup.matchAll(/<a\b[^>]*?href="([^"]+)"/g)].map((match) => match[1]);

test('the listing renders the intro, category filter, count and one card per product', async () => {
  const html = await read('colecciones');
  assert.match(html, /<html lang="es"/);
  assert.match(html, /<h1[^>]*>Colecciones<\/h1>/);
  assert.ok(html.includes('Piezas diseñadas y fabricadas por Calvente.'));
  for (const label of ['Todo', 'Sillas', 'Taburetes', 'Mesas', 'Escritorios', 'Almacenaje', 'Iluminación',
    'Complementos']) {
    assert.ok(html.includes(label), `${label} filter missing`);
  }
  assert.match(html, /<span data-count[^>]*>24<\/span> productos/);
  assert.equal((html.match(/data-category="/g) ?? []).length, 24);
  assert.equal((html.match(/data-filter="/g) ?? []).length, 1 + 7);
  assert.ok(html.includes('Silla de cuerdas'));
  assert.ok(html.includes('Playtime Motoreta'));
  assert.ok(html.includes('/products/silla-cuerdas/silla-cuerdas-01-thumb.webp 800w'));
  assert.ok(hrefs(html).includes('/colecciones/silla-cuerdas/'));
  assert.doesNotMatch(html, /€|carrito/i);
});

test('the Spanish product page renders materials, finishes, collection and gallery', async () => {
  const html = await read('colecciones/silla-cuerdas');
  assert.match(html, /<html lang="es"/);
  assert.match(html, /<title>Silla de cuerdas · Sillas \| Calvente Design<\/title>/);
  assert.match(html, /name="description" content="Silla de madera maciza con respaldo y asiento tejidos/);
  assert.match(html, /<h1[^>]*><small[^>]*>Sillas<\/small>Silla de cuerdas<\/h1>/);
  for (const value of ['Materiales', 'Madera maciza', 'Cuerda de colores', 'Acabados', 'Natural', 'Oscuro',
    'Catálogo de muebles', 'Fabricación por encargo', 'Silla de cuerdas, vista 2']) {
    assert.ok(html.includes(value), `${value} missing`);
  }
  assert.doesNotMatch(html, /Medidas|Altura|Peso|Ref\./);
  assert.match(html, /<a[^>]*href="\/contacto\/"[^>]*>Consultar disponibilidad<\/a>/);
  assert.equal((html.match(/<button[^>]*data-view-button/g) ?? []).length, 6);
  assert.equal((html.match(/<div[^>]*data-view-panel/g) ?? []).length, 6);
  assert.equal((html.match(/<div[^>]*data-view-panel[^>]*hidden/g) ?? []).length, 5);
  assert.ok(html.includes('Vista 1 / 6'));
  assert.ok(html.includes('/products/silla-cuerdas/silla-cuerdas-01.webp 3840w'));
  assert.ok(html.includes('Siguiente pieza'));
  assert.ok(hrefs(html).includes('/colecciones/lampara-mesa/'));
  assert.ok(hrefs(html).includes('/en/collections/silla-cuerdas/'));
  assert.doesNotMatch(html, /€|carrito|descargas?/i);
});

test('a product without variants shows no finishes row', async () => {
  const html = await read('colecciones/lampara-mesa');
  assert.ok(html.includes('Madera maciza de fresno'));
  assert.ok(!html.includes('Acabados'));
});

test('the English product page uses the English copy and localized links', async () => {
  const html = await read('en/collections/silla-cuerdas');
  assert.match(html, /<html lang="en"/);
  assert.match(html, /<title>Cord chair · Chairs \| Calvente Design<\/title>/);
  assert.match(html, /<h1[^>]*><small[^>]*>Chairs<\/small>Cord chair<\/h1>/);
  for (const value of ['Materials', 'Coloured cord', 'Finishes', 'Dark', 'Furniture catalogue', 'Made to order',
    'View 1 / 6', 'Next piece', 'Cord chair, view 2']) {
    assert.ok(html.includes(value), `${value} missing`);
  }
  assert.match(html, /<a[^>]*href="\/en\/contact\/"[^>]*>Check availability<\/a>/);
  assert.ok(hrefs(html).includes('/en/collections/lampara-mesa/'));
  assert.ok(hrefs(html).includes('/colecciones/silla-cuerdas/'));
  assert.doesNotMatch(html, /Fabricación por encargo|Consultar disponibilidad|Materiales/);
});

test('the English listing is published with translated names', async () => {
  const listing = await read('en/collections');
  assert.ok(listing.includes('Pieces designed and made by Calvente.'));
  assert.ok(listing.includes('Coloured cord chair'));
  assert.match(listing, /<span data-count[^>]*>24<\/span> products/);
});

test('gallery steps move to the next or previous view and wrap at both ends', () => {
  assert.equal(stepView(0, 1, 6), 1);
  assert.equal(stepView(5, 1, 6), 0);
  assert.equal(stepView(3, -1, 6), 2);
  assert.equal(stepView(0, -1, 6), 5);
  assert.equal(stepView(0, 1, 1), 0);
});

test('the main gallery image has previous and next halves, enabled by the script', async () => {
  const html = await read('colecciones/silla-cuerdas');
  assert.match(html, /<button[^>]*data-view-step="-1"[^>]*aria-label="Vista anterior"[^>]*hidden/);
  assert.match(html, /<button[^>]*data-view-step="1"[^>]*aria-label="Vista siguiente"[^>]*hidden/);
  const english = await read('en/collections/silla-cuerdas');
  assert.match(english, /aria-label="Previous view"/);
  assert.match(english, /aria-label="Next view"/);
});

/** The markup of the related block, or `undefined` when the page has none. */
const relatedBlock = (/** @type {string} */ html) => html.match(/<section[^>]*data-related[\s\S]*?<\/section>/)?.[0];

test('a product page lists its related pieces with the listing card design', async () => {
  const block = relatedBlock(await read('colecciones/perchero-metal'));
  assert.ok(block, 'related block missing');
  assert.match(block, /<h2[^>]*>Piezas relacionadas<\/h2>/);
  assert.deepEqual(hrefs(block), ['/colecciones/columna-metal/', '/colecciones/estructura-cubo-metal/']);
  assert.ok(block.includes('Columna de metal') && block.includes('Playtime Motoreta'));
  assert.ok(block.includes('/products/columna-metal/columna-metal-01-thumb.webp 800w'));
  const english = relatedBlock(await read('en/collections/perchero-metal'));
  assert.match(english ?? '', /<h2[^>]*>Related pieces<\/h2>/);
  assert.deepEqual(hrefs(english ?? ''), ['/en/collections/columna-metal/', '/en/collections/estructura-cubo-metal/']);
});

test('a product without related pieces renders no related block', async () => {
  const html = await read('colecciones/aparador');
  assert.equal(relatedBlock(html), undefined);
  assert.ok(!html.includes('Piezas relacionadas'));
});
