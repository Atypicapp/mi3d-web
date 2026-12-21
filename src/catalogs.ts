import { nowIso, uuid } from './models';
import { get, list } from './store';
import { settings } from './data';
import { productOf, volumeGroupOf, volumeUnit, type Product } from './sales';

// Catálogos: mismos nombres de campo que la app de iPhone (Catalog.swift).

export interface Catalog {
  id: string;
  title: string;
  subtitle: string;
  intro: string;
  productIDs: string[];
  descriptions: Record<string, string>;
  showPrices: boolean;
  pricesFrom: boolean;
  groupByCategory: boolean;
  layout: 'grid' | 'list';
  qrLink: 'page' | 'instagram' | 'whatsapp' | 'website' | 'tiktok' | 'none';
  footer: string;
  orderForm: boolean;
  webSlug: string;
  publishedURL: string;
  publishedAt?: string | null;
  coverImage?: string | null;
  sortIndex: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  [extra: string]: unknown;
}

export const DEFAULT_FOOTER = 'Pedidos por mensaje. Cada pieza se imprime bajo pedido: los colores se pueden personalizar.';

export const newCatalog = (): Catalog => ({
  id: uuid(),
  title: 'Catálogo',
  subtitle: '',
  intro: '',
  productIDs: [],
  descriptions: {},
  showPrices: true,
  pricesFrom: false,
  groupByCategory: true,
  layout: 'grid',
  qrLink: 'instagram',
  footer: DEFAULT_FOOTER,
  orderForm: true,
  webSlug: '',
  publishedURL: '',
  publishedAt: null,
  coverImage: null,
  sortIndex: 0,
  archived: false,
  createdAt: nowIso(),
  updatedAt: nowIso()
});

export const catalogOf = (d: Partial<Catalog>): Catalog => ({ ...newCatalog(), ...d, id: d.id ?? uuid() }) as Catalog;

export const catalogTitle = (c: Catalog): string => c.title.trim() || 'Catálogo';

export function allCatalogs(): Catalog[] {
  return list('catalog')
    .map((d) => catalogOf(d.data as Partial<Catalog>))
    .sort((a, b) => (a.sortIndex !== b.sortIndex ? a.sortIndex - b.sortIndex : b.createdAt.localeCompare(a.createdAt)));
}

// -- Contacto -----------------------------------------------------------------------------------

export const cleanHandle = (s: string): string => {
  let t = s.trim();
  const i = t.lastIndexOf('/');
  if (i >= 0) t = t.slice(i + 1);
  while (t.startsWith('@')) t = t.slice(1);
  return t;
};

export function whatsappNumber(phone: string): string | null {
  let digits = phone.replace(/\D/g, '');
  if (phone.trim().startsWith('00')) digits = digits.slice(2);
  if (digits.length === 9) digits = '34' + digits;
  return digits.length >= 10 ? digits : null;
}

export const instagramProfile = (u: string): string | null => (cleanHandle(u) ? `https://www.instagram.com/${cleanHandle(u)}` : null);
export const tiktokProfile = (u: string): string | null => (cleanHandle(u) ? `https://www.tiktok.com/@${cleanHandle(u)}` : null);
export const webAddress = (w: string): string | null => {
  const t = w.trim();
  return t ? (t.toLowerCase().startsWith('http') ? t : `https://${t}`) : null;
};

// -- Web: nombres y direcciones -----------------------------------------------------------------

/** «Navidad 2026» → «navidad-2026». */
export function slugify(s: string): string {
  const folded = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let out = '';
  let dash = false;
  for (const ch of folded) {
    if (/[a-z0-9]/.test(ch)) {
      out += ch;
      dash = false;
    } else if (!dash && out) {
      out += '-';
      dash = true;
    }
  }
  out = out.replace(/-+$/, '');
  return out ? out.slice(0, 60) : 'catalogo';
}

export function cleanDomain(d: string): string {
  let x = d.trim().toLowerCase();
  for (const p of ['https://', 'http://']) if (x.startsWith(p)) x = x.slice(p.length);
  return x.replace(/\/+$/, '');
}

export function pageURL(owner: string, repo: string, slug: string, domain = ''): string {
  const o = owner.toLowerCase();
  const tail = slug ? `${slug}/` : '';
  const d = cleanDomain(domain);
  if (d) return `https://${d}/${tail}`;
  if (repo.toLowerCase() === `${o}.github.io`) return `https://${o}.github.io/${tail}`;
  return `https://${o}.github.io/${repo}/${tail}`;
}

export function uniqueSlug(c: Catalog): string {
  if (c.webSlug) return c.webSlug;
  const base = slugify(catalogTitle(c));
  const used = new Set(allCatalogs().filter((x) => x.id !== c.id).map((x) => x.webSlug));
  let slug = base;
  let n = 2;
  while (used.has(slug)) slug = `${base}-${n++}`;
  return slug;
}

/** Etiqueta que va al final de los pedidos de la web: #nombredelestudio. */
export function orderHashtag(): string {
  const base = slugify(settings().studioName).replace(/-/g, '');
  return !base || base === 'catalogo' ? '#pedido' : `#${base}`;
}

export const money = (v: number, code: string): string => {
  try {
    return new Intl.NumberFormat('es-ES', { style: 'currency', currency: code || 'EUR' }).format(v);
  } catch {
    return `${v.toFixed(2)} ${code}`;
  }
};

export function volumeText(p: Product, code: string): string {
  const tiers = p.volumePrices.filter((t) => t.price > 0).sort((a, b) => a.minQuantity - b.minQuantity);
  if (!tiers.length) return '';
  return tiers
    .map((t, i) => (t.isPack && i !== tiers.length - 1 ? `${t.minQuantity} por ${money(t.price, code)}` : `${t.minQuantity} o más: ${money(volumeUnit(t), code)}/ud`))
    .join(' · ');
}

// -- Productos de un catálogo ----------------------------------------------------------------------

export interface CatalogEntry {
  id: string;
  name: string;
  category: string;
  variant: string;
  price: string;
  text: string;
  imageRef: string | null;
  sku: string;
  priceValue: number;
  tiers: { min: number; unit: number }[];
  volumeText: string;
  group: string;
}

export function productsById(): Map<string, Product> {
  return new Map(list('product').map((d) => [d.id, productOf(d.data as Partial<Product>)]));
}

/** Foto del producto o, si no tiene, la miniatura del cálculo vinculado. */
export function productImageRef(p: Product): string | null {
  if (p.photo) return p.photo;
  const job = p.jobID ? get(p.jobID) : undefined;
  const t = job?.data?.thumbnail;
  return typeof t === 'string' && t ? t : null;
}

export function catalogEntries(c: Catalog): CatalogEntry[] {
  const code = settings().currencyCode;
  const prods = productsById();
  const out: CatalogEntry[] = [];
  for (const id of c.productIDs) {
    const p = prods.get(id);
    if (!p) continue;
    const price = c.showPrices && p.salePrice > 0 ? (c.pricesFrom ? 'Desde ' : '') + money(p.salePrice, code) : '';
    out.push({
      id: p.id,
      name: p.name.trim() || 'Sin nombre',
      category: p.category.trim(),
      variant: p.variant,
      price,
      text: c.descriptions[p.id] ?? '',
      imageRef: productImageRef(p),
      sku: p.sku.trim(),
      priceValue: c.showPrices ? p.salePrice : 0,
      tiers: c.showPrices
        ? p.volumePrices.filter((t) => t.price > 0).sort((a, b) => a.minQuantity - b.minQuantity).map((t) => ({ min: t.minQuantity, unit: volumeUnit(t) }))
        : [],
      volumeText: c.showPrices ? volumeText(p, code) : '',
      group: volumeGroupOf(p)
    });
  }
  return out;
}

export function catalogSections(c: Catalog): { title: string; entries: CatalogEntry[] }[] {
  const entries = catalogEntries(c);
  if (!c.groupByCategory) return [{ title: '', entries }];
  const order: string[] = [];
  const groups = new Map<string, CatalogEntry[]>();
  for (const e of entries) {
    const key = e.category || 'Otros';
    if (!groups.has(key)) {
      order.push(key);
      groups.set(key, []);
    }
    groups.get(key)!.push(e);
  }
  if (order.length === 1) return [{ title: '', entries }];
  return order.map((t) => ({ title: t, entries: groups.get(t)! }));
}


// -- Enlace del código QR y contacto --------------------------------------------------------------

export const QR_LABELS: Record<Catalog['qrLink'], string> = {
  page: 'Enlace del catálogo', instagram: 'Instagram', whatsapp: 'WhatsApp', website: 'Web', tiktok: 'TikTok', none: 'Sin código QR'
};

/** A dónde lleva el QR del catálogo (vacío si no hay dato para ese destino). */
export function catalogLink(c: Catalog): string {
  const s = settings() as Record<string, any>;
  switch (c.qrLink) {
    case 'page': return c.publishedURL || '';
    case 'instagram': return instagramProfile(String(s.instagram ?? '')) ?? '';
    case 'tiktok': return tiktokProfile(String(s.tiktok ?? '')) ?? '';
    case 'whatsapp': {
      const n = whatsappNumber(String(s.phone ?? ''));
      return n ? `https://wa.me/${n}` : '';
    }
    case 'website': {
      const w = String(s.website ?? '').trim();
      return w ? (/^https?:/i.test(w) ? w : 'https://' + w) : '';
    }
    default: return '';
  }
}

/** Líneas de contacto del estudio (sin datos de clientes). */
export function catalogContact(): string[] {
  const s = settings() as Record<string, any>;
  const out: string[] = [];
  const ig = cleanHandle(String(s.instagram ?? ''));
  if (ig) out.push(`Instagram @${ig}`);
  const tt = cleanHandle(String(s.tiktok ?? ''));
  if (tt) out.push(`TikTok @${tt}`);
  for (const k of ['website', 'email', 'phone']) if (String(s[k] ?? '').trim()) out.push(String(s[k]).trim());
  return out;
}
