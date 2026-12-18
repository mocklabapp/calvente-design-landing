/**
 * Locales the catalog is translated into: Spanish (mandatory) and English, the only languages
 * with product route files. Other enabled locales publish no product pages, so they need none.
 */
export const productLocales = ['es', 'en'] as const;
export type ProductLocale = (typeof productLocales)[number];

/** A text available in every product locale. */
export type LocalizedText = Record<ProductLocale, string>;
/** A non-empty list of texts per product locale (materials, variants). */
export type LocalizedList = Record<ProductLocale, string[]>;

export interface ProductCategory {
  id: string;
  name: LocalizedText;
}

export interface ProductCollection {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
}

/** One pre-optimized file under public/, with its intrinsic size. */
export interface ImageFile {
  src: string;
  width: number;
  height: number;
}

/** One product view in three sizes: full (4K), medium (1920 px) and thumbnail (800 px). */
export interface ProductImage extends ImageFile {
  medium: ImageFile;
  thumb: ImageFile;
  alt: LocalizedText;
}

export interface Product {
  id: string;
  /** Id of a collection in the catalog. */
  collection: string;
  /** Id of a category in the catalog. */
  category: string;
  name: LocalizedText;
  description: LocalizedText;
  materials: LocalizedList;
  /** Colours or finishes, when the piece has them. */
  variants?: LocalizedList;
  /** The first image is the cover. */
  images: ProductImage[];
  /** Ids of related products. */
  related: string[];
}

export interface Catalog {
  categories: ProductCategory[];
  collections: ProductCollection[];
  products: Product[];
}

/** One entry of the filter bar: a category that has products. */
export interface CategoryFilter {
  category: ProductCategory;
  count: number;
}

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function localized(value: unknown): value is LocalizedText {
  return isRecord(value) && productLocales.every((locale) => text(value[locale]));
}

function list(value: unknown): value is unknown[] {
  return Array.isArray(value) && value.length > 0;
}

function localizedList(value: unknown): value is LocalizedList {
  return isRecord(value) && productLocales.every((locale) => {
    const entries = value[locale];
    return list(entries) && entries.every(text);
  });
}

function isSlug(value: unknown): value is string {
  return text(value) && slug.test(value);
}

/** A positive-size WebP file inside this product's own public folder (no traversal). */
function imageFile(value: unknown, id: string): value is ImageFile {
  if (!isRecord(value) || !text(value.src)) return false;
  const [root, folder, name, ...rest] = value.src.split('/').slice(1);
  const sized = [value.width, value.height].every((n) => typeof n === 'number' && Number.isInteger(n) && n > 0);
  return root === 'products' && folder === id && rest.length === 0 && value.src.startsWith('/')
    && /^[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/.test(name ?? '') && sized;
}

function productImage(value: unknown, id: string): value is ProductImage {
  return isRecord(value) && imageFile(value, id) && imageFile(value.medium, id) && imageFile(value.thumb, id)
    && localized(value.alt);
}

function pick({ src, width, height }: ImageFile): ImageFile {
  return { src, width, height };
}

function parseCategory(raw: unknown, index: number): ProductCategory {
  if (!isRecord(raw) || !isSlug(raw.id) || !localized(raw.name)) {
    throw new Error(`[products] Malformed category at index ${index}.`);
  }
  return { id: raw.id, name: raw.name };
}

function parseCollection(raw: unknown, index: number): ProductCollection {
  if (!isRecord(raw) || !isSlug(raw.id) || !localized(raw.name) || !localized(raw.description)) {
    throw new Error(`[products] Malformed collection at index ${index}.`);
  }
  return { id: raw.id, name: raw.name, description: raw.description };
}

function parseProduct(raw: unknown, index: number, catalog: Omit<Catalog, 'products'>,
  hasImage: (src: string) => boolean): Product {
  if (!isRecord(raw) || !isSlug(raw.id)) throw new Error(`[products] Malformed product at index ${index}.`);
  const { id } = raw;
  const invalid = (field: string) => new Error(`[products] Product "${id}": missing or invalid ${field}.`);
  if (!localized(raw.name)) throw invalid('name');
  if (!localized(raw.description)) throw invalid('description');
  if (!localizedList(raw.materials)) throw invalid('materials');
  if (raw.variants !== undefined && !localizedList(raw.variants)) throw invalid('variants');
  if (!list(raw.images) || !raw.images.every((image) => productImage(image, id))) throw invalid('images');
  if (!Array.isArray(raw.related) || !raw.related.every(isSlug)) throw invalid('related');

  const { category, collection } = raw;
  if (!catalog.categories.some((known) => known.id === category)) {
    throw new Error(`[products] Product "${id}": unknown category "${String(category)}".`);
  }
  if (!catalog.collections.some((known) => known.id === collection)) {
    throw new Error(`[products] Product "${id}": unknown collection "${String(collection)}".`);
  }
  const images = raw.images.map((image) => ({
    ...pick(image), medium: pick(image.medium), thumb: pick(image.thumb), alt: image.alt,
  }));
  for (const image of images) {
    for (const { src } of [image, image.medium, image.thumb]) {
      if (!hasImage(src)) throw new Error(`[products] Product "${id}": unknown image "${src}".`);
    }
  }
  return {
    id, collection: collection as string, category: category as string, name: raw.name,
    description: raw.description, materials: raw.materials,
    ...(raw.variants === undefined ? {} : { variants: raw.variants }), images, related: raw.related,
  };
}

/**
 * Validate external catalog data into typed products, in file order. Throws an explicit
 * `[products]` error on the first malformed entry, unknown category, collection or related
 * product, duplicate id, or image path the project lacks.
 */
export function parseCatalog(raw: unknown, hasImage: (src: string) => boolean): Catalog {
  if (!isRecord(raw) || !list(raw.categories) || !list(raw.collections) || !list(raw.products)) {
    throw new Error('[products] Malformed catalog: expected categories, collections and products.');
  }
  const categories = raw.categories.map(parseCategory);
  const collections = raw.collections.map(parseCollection);
  const products = raw.products.map((product, index) =>
    parseProduct(product, index, { categories, collections }, hasImage));
  const seen = new Set<string>();
  for (const { id } of products) {
    if (seen.has(id)) throw new Error(`[products] Duplicate product id "${id}".`);
    seen.add(id);
  }
  for (const { id, related } of products) {
    const missing = related.find((other) => !seen.has(other));
    if (missing) throw new Error(`[products] Product "${id}": unknown related product "${missing}".`);
  }
  return { categories, collections, products };
}

/** The product with this id, or `undefined`. */
export function findProduct(products: readonly Product[], id: string): Product | undefined {
  return products.find((product) => product.id === id);
}

/** The piece after `id` in catalog order, wrapping around; `undefined` for an unknown id. */
export function nextProduct(products: readonly Product[], id: string): Product | undefined {
  const index = products.findIndex((product) => product.id === id);
  return index < 0 ? undefined : products[(index + 1) % products.length];
}

/** Categories that have products, with counts, in catalog order. */
export function filterCategories(catalog: Catalog): CategoryFilter[] {
  return catalog.categories
    .map((category) => ({
      category,
      count: catalog.products.filter((product) => product.category === category.id).length,
    }))
    .filter(({ count }) => count > 0);
}
