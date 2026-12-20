import { nowIso, uuid } from './models';
import { productOf, unitPriceFor, type Product } from './sales';
import { list } from './store';

// Ofertas (Black Friday, rebajas, Navidad…): mismos nombres de campo que Promotions.swift.

export type PromoStyle = 'blackFriday' | 'cyberMonday' | 'christmas' | 'sales' | 'valentine' | 'mothersDay' | 'fathersDay' | 'summer' | 'backToSchool' | 'custom';
export type PromoScope = 'all' | 'categories' | 'products';

export interface Promotion {
  id: string;
  style: PromoStyle;
  name: string;
  headline: string;
  details: string;
  badge: string;
  percent: number;
  scope: PromoScope;
  categories: string[];
  productIDs: string[];
  excludedIDs: string[];
  priceOverrides: Record<string, number>; // producto → precio de oferta propio (con IVA)
  start: string;
  end: string | null;
  enabled: boolean;
  image?: string | null;
  bgHex: string;
  fgHex: string;
  accentHex: string;
  showCountdown: boolean;
  offersFirst: boolean;
  teaserDays: number;
  createdAt: string;
  [extra: string]: unknown;
}

export const PROMO_STYLES: { id: PromoStyle; label: string; emoji: string; name: string; headline: string; bg: string; fg: string; accent: string }[] = [
  { id: 'blackFriday', label: 'Black Friday', emoji: '🖤', name: 'Black Friday', headline: 'Los mejores precios del año, solo unos días', bg: '#0B0B0F', fg: '#FFFFFF', accent: '#FFD60A' },
  { id: 'cyberMonday', label: 'Cyber Monday', emoji: '⚡️', name: 'Cyber Monday', headline: 'Último día de descuentos', bg: '#2B1A7A', fg: '#FFFFFF', accent: '#00E5FF' },
  { id: 'christmas', label: 'Navidad', emoji: '🎄', name: 'Navidad', headline: 'Regalos únicos hechos a mano para Navidad', bg: '#A4161A', fg: '#FFFFFF', accent: '#FFD166' },
  { id: 'sales', label: 'Rebajas', emoji: '🏷️', name: 'Rebajas', headline: 'Rebajas en piezas seleccionadas', bg: '#E63946', fg: '#FFFFFF', accent: '#FFF3B0' },
  { id: 'valentine', label: 'San Valentín', emoji: '💘', name: 'San Valentín', headline: 'Regala algo hecho solo para esa persona', bg: '#E83F6F', fg: '#FFFFFF', accent: '#FFE3EC' },
  { id: 'mothersDay', label: 'Día de la Madre', emoji: '💐', name: 'Día de la Madre', headline: 'Un detalle personalizado para mamá', bg: '#F28AB2', fg: '#3A0B1F', accent: '#FFFFFF' },
  { id: 'fathersDay', label: 'Día del Padre', emoji: '👔', name: 'Día del Padre', headline: 'Un detalle personalizado para papá', bg: '#1F4E9E', fg: '#FFFFFF', accent: '#9AD0FF' },
  { id: 'summer', label: 'Verano', emoji: '☀️', name: 'Verano', headline: 'Ofertas de verano', bg: '#FFB703', fg: '#1D1D1F', accent: '#FB5607' },
  { id: 'backToSchool', label: 'Vuelta al cole', emoji: '✏️', name: 'Vuelta al cole', headline: 'Todo listo para la vuelta al cole', bg: '#2A9D8F', fg: '#FFFFFF', accent: '#FFD166' },
  { id: 'custom', label: 'Personalizada', emoji: '🎁', name: 'Oferta especial', headline: 'Por tiempo limitado', bg: '#5B2C83', fg: '#FFFFFF', accent: '#FFD166' }
];

export const styleOf = (id: string) => PROMO_STYLES.find((s) => s.id === id) ?? PROMO_STYLES[PROMO_STYLES.length - 1];

const iso = (d: Date): string => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
const startOfToday = (): Date => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

export function newPromotion(style: PromoStyle = 'blackFriday'): Promotion {
  const st = styleOf(style);
  const start = startOfToday();
  const end = new Date(start);
  end.setDate(end.getDate() + (style === 'blackFriday' ? 4 : 7));
  return {
    id: uuid(),
    style,
    name: st.name,
    headline: st.headline,
    details: '',
    badge: '',
    percent: 20,
    scope: 'all',
    categories: [],
    productIDs: [],
    excludedIDs: [],
    priceOverrides: {},
    start: iso(start),
    end: iso(end),
    enabled: true,
    image: null,
    bgHex: st.bg,
    fgHex: st.fg,
    accentHex: st.accent,
    showCountdown: true,
    offersFirst: true,
    teaserDays: 3,
    createdAt: nowIso()
  };
}

export const promoOf = (d: Partial<Promotion>): Promotion => ({ ...newPromotion(d.style ?? 'blackFriday'), ...d, id: d.id ?? uuid() }) as Promotion;

/** Cambia el estilo: colores y, si los textos eran los del estilo anterior, también nombre y titular. */
export function applyStyle(p: Promotion, style: PromoStyle): void {
  const st = styleOf(style);
  p.style = style;
  p.bgHex = st.bg;
  p.fgHex = st.fg;
  p.accentHex = st.accent;
  if (!p.name || PROMO_STYLES.some((s) => s.name === p.name)) p.name = st.name;
  if (!p.headline || PROMO_STYLES.some((s) => s.headline === p.headline)) p.headline = st.headline;
}

export const promoName = (p: Promotion): string => p.name.trim() || styleOf(p.style).name;
export const badgeText = (p: Promotion): string => {
  const b = p.badge.trim();
  if (b) return b;
  return p.percent > 0 ? `-${Number.isInteger(p.percent) ? p.percent : String(p.percent).replace('.', ',')} %` : 'Oferta';
};

const ms = (s: string | null | undefined): number => (s ? Date.parse(s) : NaN);
export const startMs = (p: Promotion): number => ms(p.start);
export const endMs = (p: Promotion): number => (p.end ? ms(p.end) : 0);

export const isFinished = (p: Promotion, now = Date.now()): boolean => (p.end ? now >= ms(p.end) : false);
export const isUpcoming = (p: Promotion, now = Date.now()): boolean => p.enabled && now < ms(p.start);
export const isLive = (p: Promotion, now = Date.now()): boolean => p.enabled && now >= ms(p.start) && (p.end ? now < ms(p.end) : true);

export function allPromotions(): Promotion[] {
  return list('promotion').map((d) => promoOf(d.data as Partial<Promotion>));
}

export function sortedPromotions(): Promotion[] {
  return allPromotions().sort((a, b) => {
    const fa = isFinished(a);
    const fb = isFinished(b);
    if (fa !== fb) return fa ? 1 : -1;
    return b.start.localeCompare(a.start);
  });
}

// -- Precios con oferta --------------------------------------------------------------------------------

export function appliesTo(promo: Promotion, p: Product): boolean {
  if (promo.excludedIDs.includes(p.id)) return false;
  if (promo.priceOverrides[p.id] !== undefined) return true;
  if (promo.scope === 'all') return true;
  if (promo.scope === 'categories') return promo.categories.includes(p.category.trim());
  return promo.productIDs.includes(p.id);
}

/** Precio por unidad con la oferta (con IVA), o null si no tiene. */
export function promoUnitPrice(promo: Promotion, p: Product, quantity: number): number | null {
  if (!appliesTo(promo, p)) return null;
  const base = unitPriceFor(p, quantity);
  let price = base * (1 - Math.min(Math.max(promo.percent, 0), 95) / 100);
  const fixed = promo.priceOverrides[p.id];
  if (fixed !== undefined && fixed > 0) price = Math.min(fixed, base);
  const rounded = Math.round(price * 100) / 100;
  return rounded < base - 0.001 ? rounded : null;
}

/** La mejor oferta activa para un producto. */
export function bestOffer(p: Product, quantity = 1, now = Date.now()): { promo: Promotion; price: number } | null {
  let best: { promo: Promotion; price: number } | null = null;
  for (const promo of allPromotions()) {
    if (!isLive(promo, now)) continue;
    const price = promoUnitPrice(promo, p, quantity);
    if (price !== null && (!best || price < best.price)) best = { promo, price };
  }
  return best;
}

/** Precio por unidad (con IVA) teniendo en cuenta volumen y ofertas. */
export const effectiveUnitPrice = (p: Product, quantity: number, now = Date.now()): number => bestOffer(p, quantity, now)?.price ?? unitPriceFor(p, quantity);

export function productsIn(promo: Promotion): Product[] {
  return list('product')
    .map((d) => productOf(d.data as Partial<Product>))
    .filter((p) => !p.archived && appliesTo(promo, p));
}

/** Mete o quita un producto de una oferta (como en la ficha del producto de la app de iPhone). */
export function setProduct(promo: Promotion, p: Product, included: boolean): void {
  if (included) {
    promo.excludedIDs = promo.excludedIDs.filter((x) => x !== p.id);
    if (!appliesTo(promo, p)) {
      if (promo.scope === 'products') promo.productIDs.push(p.id);
      else promo.priceOverrides[p.id] = Math.round(p.salePrice * (1 - promo.percent / 100) * 100) / 100;
    }
  } else {
    promo.productIDs = promo.productIDs.filter((x) => x !== p.id);
    delete promo.priceOverrides[p.id];
    if (appliesTo(promo, p)) promo.excludedIDs.push(p.id);
  }
}

export function datesText(p: Promotion): string {
  const f = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' });
  const fmt = (s: string) => f.format(new Date(s)).replace('.', '');
  if (isUpcoming(p)) return `del ${fmt(p.start)}` + (p.end ? ` al ${fmt(p.end)}` : '');
  return p.end ? `hasta el ${fmt(p.end)}` : 'sin fecha de fin';
}
