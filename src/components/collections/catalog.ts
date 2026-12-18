import { existsSync } from 'node:fs';
import { join } from 'node:path';
import data from '@/data/products.json';
import type { Locale } from '@/i18n/locales';
import { pathFor } from '@/i18n/routes';
import {
  filterCategories, findProduct, nextProduct, parseCatalog, type Product, type ProductCategory,
  type ProductCollection,
} from '@/lib/products';

/** Product images are pre-optimized files under public/ (`/products/<id>/…`), served unchanged. */
function imageExists(src: string): boolean {
  return existsSync(join(process.cwd(), 'public', src));
}

// Validated once at build; a malformed entry, unknown reference or missing image fails it.
const catalog = parseCatalog(data as unknown, imageExists);

/** Every published product, in catalog order. */
export const products: readonly Product[] = catalog.products;

/** Filter bar entries: only categories that have products. */
export const filters = filterCategories(catalog);

export const byId = (id: string): Product | undefined => findProduct(products, id);
export const next = (id: string): Product | undefined => nextProduct(products, id);

export function categoryOf(product: Product): ProductCategory {
  const category = catalog.categories.find(({ id }) => id === product.category);
  if (!category) throw new Error(`[products] Product "${product.id}": unknown category.`);
  return category;
}

export function collectionOf(product: Product): ProductCollection {
  const collection = catalog.collections.find(({ id }) => id === product.collection);
  if (!collection) throw new Error(`[products] Product "${product.id}": unknown collection.`);
  return collection;
}

/**
 * Static paths of the product pages for one locale. Empty unless that locale publishes both the
 * collections and contact pages (disabled languages and partial registries generate nothing).
 */
export function productPaths(locale: Locale) {
  if (pathFor('collections', locale) === undefined || pathFor('contact', locale) === undefined) return [];
  return products.map((product) => ({ params: { id: product.id }, props: { product } }));
}
