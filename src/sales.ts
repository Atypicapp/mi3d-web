import type { ProductAssembly } from './assembly';
import type { MediaItem } from './media';
import { nowIso, uuid, type JobComponent, type Opt, type StudioSettings } from './models';

// Productos, pedidos y documentos: mismos nombres de campo que la app de iPhone.

export interface VolumePrice {
  id: string;
  minQuantity: number;
  price: number; // con IVA
  isPack: boolean; // true: precio total por N unidades; false: precio por unidad
}

export const volumeUnit = (v: VolumePrice): number => (v.isPack ? v.price / Math.max(v.minQuantity, 1) : v.price);

export interface Product {
  id: string;
  name: string;
  sku: string;
  category: string;
  variant: string;
  jobID?: string | null;
  salePrice: number; // con IVA
  volumePrices: VolumePrice[];
  parts: JobComponent[];
  volumeGroup: string;
  stock: number;
  lowStockThreshold: number;
  location: string;
  photo?: string | null;
  media: MediaItem[];
  assembly?: ProductAssembly | null;
  origin: string;
  designer: string;
  sourceURL: string;
  license: string;
  notes: string;
  soldCount: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  [extra: string]: unknown;
}

export const newProduct = (): Product => ({
  id: uuid(),
  name: '',
  sku: '',
  category: '',
  variant: '',
  jobID: null,
  salePrice: 0,
  volumePrices: [],
  parts: [],
  volumeGroup: '',
  stock: 0,
  lowStockThreshold: 0,
  location: '',
  photo: null,
  media: [],
  origin: 'own',
  designer: '',
  sourceURL: '',
  license: 'unknown',
  notes: '',
  soldCount: 0,
  archived: false,
  createdAt: nowIso(),
  updatedAt: nowIso()
});

export const productOf = (d: Partial<Product>): Product => ({ ...newProduct(), ...d });
export const productName = (p: Product): string => p.name.trim() || 'Sin nombre';

export function allParts(p: Product): JobComponent[] {
  if (p.parts.length) return p.parts;
  if (p.jobID) return [{ id: uuid(), jobID: p.jobID, quantity: 1, filamentOverrides: {} }];
  return [];
}

/** «BOLA-01» → «BOLA» */
export function skuPrefix(p: Product): string {
  const t = p.sku.trim();
  const m = t.search(/[-_]/);
  return m > 0 ? t.slice(0, m).toUpperCase() : '';
}

export function volumeGroupOf(p: Product): string {
  const g = p.volumeGroup.trim().toUpperCase();
  return g || skuPrefix(p);
}

/** Precio por unidad (con IVA) para una cantidad, según los tramos. */
export function unitPriceFor(p: Product, q: number): number {
  const tiers = p.volumePrices.filter((v) => v.price > 0 && v.minQuantity <= q + 1e-9);
  if (!tiers.length) return p.salePrice;
  return volumeUnit(tiers.reduce((a, b) => (b.minQuantity > a.minQuantity ? b : a)));
}

// ---------------------------------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------------------------------

export const ORDER_STATUSES: Opt[] = [
  { value: 'quote', label: 'Presupuestado' },
  { value: 'accepted', label: 'Aceptado' },
  { value: 'printed', label: 'Impreso' },
  { value: 'delivered', label: 'Entregado' },
  { value: 'cancelled', label: 'Cancelado' }
];
export const isOpenStatus = (s: string): boolean => s === 'quote' || s === 'accepted' || s === 'printed';
export const NEXT_STATUS: Record<string, { to: string; label: string } | undefined> = {
  quote: { to: 'accepted', label: 'Marcar como aceptado' },
  accepted: { to: 'printed', label: 'Marcar como impreso' },
  printed: { to: 'delivered', label: 'Marcar como entregado' }
};
export const STATUS_DATE: Record<string, string> = {
  quote: 'quoteDate',
  accepted: 'acceptedDate',
  printed: 'printedDate',
  delivered: 'deliveredDate',
  cancelled: 'cancelledDate'
};

export const PRIORITIES: (Opt & { rank: number })[] = [
  { value: 'urgent', label: 'Urgente', rank: 0 },
  { value: 'high', label: 'Alta', rank: 1 },
  { value: 'normal', label: 'Normal', rank: 2 },
  { value: 'low', label: 'Baja', rank: 3 }
];

export const DISCOUNT_KINDS: Opt[] = [
  { value: 'none', label: 'Sin descuento' },
  { value: 'percent', label: 'Porcentaje' },
  { value: 'amount', label: 'Importe fijo' }
];

export const PAYMENT_METHODS: Opt[] = [
  { value: 'bizum', label: 'Bizum' },
  { value: 'cash', label: 'Efectivo' },
  { value: 'transfer', label: 'Transferencia' },
  { value: 'card', label: 'Tarjeta' },
  { value: 'paypal', label: 'PayPal' },
  { value: 'other', label: 'Otro' }
];

export const PAYMENT_KINDS: Opt[] = [
  { value: 'deposit', label: 'Señal' },
  { value: 'partial', label: 'Pago parcial' },
  { value: 'final', label: 'Pago final' }
];

export interface OrderItem {
  id: string;
  kind: 'product' | 'job' | 'custom';
  productID?: string | null;
  jobID?: string | null;
  title: string;
  details: string;
  quantity: number;
  unitPrice: number; // sin IVA si el pedido aplica IVA
  unitCost: number;
  discountPercent: number;
  fromStock: boolean;
}

export interface OrderCharge {
  id: string;
  name: string;
  amount: number;
  taxable: boolean;
}

export interface Payment {
  id: string;
  date: string;
  amount: number;
  method: string;
  kind: string;
  note: string;
}

export interface Order {
  id: string;
  number: number;
  deliveryNoteNumber?: number | null;
  proformaNumber?: number | null;
  title: string;
  clientID?: string | null;
  items: OrderItem[];
  status: string;
  quoteDate: string;
  acceptedDate?: string | null;
  printedDate?: string | null;
  deliveredDate?: string | null;
  cancelledDate?: string | null;
  dueDate?: string | null;
  validityDays: number;
  discountKind: string;
  discountValue: number;
  applyVAT: boolean;
  vatPercent: number;
  charges: OrderCharge[];
  payments: Payment[];
  depositPercent: number;
  carrier: string;
  trackingNumber: string;
  trackingURL: string;
  shippedDate?: string | null;
  paymentReminder?: string | null;
  finishedPhotos?: MediaItem[];
  notes: string;
  internalNotes: string;
  showPricesOnDeliveryNote: boolean;
  priority: string;
  folder: string;
  createdAt: string;
  updatedAt: string;
  [extra: string]: unknown;
}

export const newOrder = (s: StudioSettings): Order => ({
  id: uuid(),
  number: 0,
  deliveryNoteNumber: null,
  proformaNumber: null,
  title: '',
  clientID: null,
  items: [],
  status: 'quote',
  quoteDate: nowIso(),
  acceptedDate: null,
  printedDate: null,
  deliveredDate: null,
  cancelledDate: null,
  dueDate: null,
  validityDays: s.quoteValidityDays,
  discountKind: 'none',
  discountValue: 0,
  applyVAT: s.vatPercent > 0,
  vatPercent: s.vatPercent,
  charges: [],
  payments: [],
  depositPercent: s.defaultDepositPercent,
  carrier: '',
  trackingNumber: '',
  trackingURL: '',
  notes: '',
  internalNotes: '',
  showPricesOnDeliveryNote: false,
  priority: 'normal',
  folder: '',
  createdAt: nowIso(),
  updatedAt: nowIso()
});

export const orderOf = (d: Partial<Order>, s: StudioSettings): Order => ({ ...newOrder(s), ...d });

export const newItem = (kind: OrderItem['kind'] = 'custom'): OrderItem => ({
  id: uuid(),
  kind,
  productID: null,
  jobID: null,
  title: '',
  details: '',
  quantity: 1,
  unitPrice: 0,
  unitCost: 0,
  discountPercent: 0,
  fromStock: false
});

export const itemGross = (i: OrderItem): number => i.quantity * i.unitPrice;
export const itemTotal = (i: OrderItem): number => itemGross(i) - (itemGross(i) * Math.min(Math.max(i.discountPercent, 0), 100)) / 100;

export interface OrderTotals {
  subtotal: number;
  discount: number;
  taxableCharges: number;
  untaxedCharges: number;
  taxBase: number;
  vat: number;
  total: number;
  paid: number;
  pending: number;
  depositAmount: number;
  depositPaid: boolean;
  fullyPaid: boolean;
  cost: number;
  profit: number;
  units: number;
}

export function totals(o: Order): OrderTotals {
  const subtotal = o.items.reduce((a, i) => a + itemTotal(i), 0);
  const discount =
    o.discountKind === 'percent'
      ? (subtotal * Math.min(Math.max(o.discountValue, 0), 100)) / 100
      : o.discountKind === 'amount'
        ? Math.min(Math.max(o.discountValue, 0), subtotal)
        : 0;
  const taxableCharges = o.charges.filter((c) => c.taxable).reduce((a, c) => a + c.amount, 0);
  const untaxedCharges = o.charges.filter((c) => !c.taxable).reduce((a, c) => a + c.amount, 0);
  const taxBase = subtotal - discount + taxableCharges;
  const vat = o.applyVAT ? (taxBase * o.vatPercent) / 100 : 0;
  const total = taxBase + vat + untaxedCharges;
  const paid = o.payments.reduce((a, p) => a + p.amount, 0);
  const pending = Math.max(0, total - paid);
  const depositAmount = Math.round(((total * Math.max(o.depositPercent, 0)) / 100) * 100) / 100;
  const cost = o.items.reduce((a, i) => a + i.quantity * i.unitCost, 0);
  return {
    subtotal,
    discount,
    taxableCharges,
    untaxedCharges,
    taxBase,
    vat,
    total,
    paid,
    pending,
    depositAmount,
    depositPaid: o.depositPercent <= 0 || paid + 0.005 >= depositAmount,
    fullyPaid: total > 0 && pending < 0.005,
    cost,
    profit: subtotal - discount - cost,
    units: o.items.reduce((a, i) => a + i.quantity, 0)
  };
}

// ---------------------------------------------------------------------------------------------
// Documentos
// ---------------------------------------------------------------------------------------------

export type DocKind = 'quote' | 'deliveryNote' | 'proforma';
export const DOC_TITLES: Record<DocKind, string> = {
  quote: 'Presupuesto',
  deliveryNote: 'Albarán',
  proforma: 'Factura proforma'
};

export function documentNumber(kind: DocKind, o: Order, s: StudioSettings): string {
  const year = new Date(o.quoteDate).getFullYear();
  const fmt = (prefix: string, n?: number | null) => (n && n > 0 ? `${prefix}-${year}-${String(n).padStart(4, '0')}` : '—');
  if (kind === 'quote') return fmt(s.quotePrefix, o.number);
  if (kind === 'deliveryNote') return fmt(s.deliveryNotePrefix, o.deliveryNoteNumber);
  return fmt(s.proformaPrefix, o.proformaNumber);
}

export const fmtDate = (iso?: string | null): string =>
  iso ? new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';

export const isExpiredQuote = (o: Order): boolean => o.status === 'quote' && new Date(validUntil(o)).getTime() < new Date().setHours(0, 0, 0, 0);

export const validUntil = (o: Order): string => {
  const d = new Date(o.quoteDate);
  d.setDate(d.getDate() + (o.validityDays || 0));
  return d.toISOString();
};
