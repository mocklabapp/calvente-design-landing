import type { Locale } from '@/i18n/locales';

/** Collections copy; the prototype wording is kept and English is translated. */
export interface CollectionsCopy {
  all: string;
  items: string;
  filterLabel: string;
  empty: string;
  materials: string;
  /** Label of the colours or finishes row, shown only when a piece has variants. */
  finishes: string;
  madeToOrder: string;
  madeToOrderNote: string;
  availability: string;
  collection: string;
  /** `{n}` and `{total}` are replaced by the current and total view numbers. */
  viewCount: string;
  viewLabel: string;
  views: string;
  previousView: string;
  nextView: string;
  next: string;
  related: string;
}

export const copy: Record<Locale, CollectionsCopy> = {
  es: {
    all: 'Todo',
    items: 'productos',
    filterLabel: 'Filtrar por categoría',
    empty: 'No hay piezas en esta categoría todavía.',
    materials: 'Materiales',
    finishes: 'Acabados',
    madeToOrder: 'Fabricación por encargo',
    madeToOrderNote: 'Cada pieza se fabrica a mano en nuestro taller de Sevilla.',
    availability: 'Consultar disponibilidad',
    collection: 'Colección',
    viewCount: 'Vista {n} / {total}',
    viewLabel: 'Vista {n}',
    views: 'Vistas del producto',
    previousView: 'Vista anterior',
    nextView: 'Vista siguiente',
    next: 'Siguiente pieza',
    related: 'Piezas relacionadas',
  },
  en: {
    all: 'All',
    items: 'products',
    filterLabel: 'Filter by category',
    empty: 'No pieces in this category yet.',
    materials: 'Materials',
    finishes: 'Finishes',
    madeToOrder: 'Made to order',
    madeToOrderNote: 'Each piece is handmade in our Seville workshop.',
    availability: 'Check availability',
    collection: 'Collection',
    viewCount: 'View {n} / {total}',
    viewLabel: 'View {n}',
    views: 'Product views',
    previousView: 'Previous view',
    nextView: 'Next view',
    next: 'Next piece',
    related: 'Related pieces',
  },
};

/** Fill the `{name}` placeholders of a copy template. */
export function fill(template: string, values: Record<string, number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
}
