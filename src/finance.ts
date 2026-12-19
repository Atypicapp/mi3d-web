import { nowIso, uuid, type Opt } from './models';
import { totals, orderOf, type Order } from './sales';
import type { StudioSettings } from './models';

export const EXPENSE_CATEGORIES: Opt[] = [
  { value: 'selfEmployed', label: 'Cuota de autónomos' },
  { value: 'rent', label: 'Alquiler y local' },
  { value: 'software', label: 'Programas y licencias' },
  { value: 'subscriptions', label: 'Suscripciones (MakerWorld, Patreon…)' },
  { value: 'equipment', label: 'Herramientas y equipo' },
  { value: 'materials', label: 'Compras de material' },
  { value: 'packaging', label: 'Embalaje y etiquetas' },
  { value: 'marketing', label: 'Publicidad y redes' },
  { value: 'fees', label: 'Comisiones y bancos' },
  { value: 'shipping', label: 'Envíos' },
  { value: 'training', label: 'Formación' },
  { value: 'other', label: 'Otros' }
];

export const EXPENSE_PERIODS: Opt[] = [
  { value: 'monthly', label: 'Cada mes' },
  { value: 'quarterly', label: 'Cada trimestre' },
  { value: 'yearly', label: 'Cada año' },
  { value: 'once', label: 'Una vez' }
];
export const PERIOD_SHORT: Record<string, string> = { monthly: '/mes', quarterly: '/trim.', yearly: '/año', once: '' };

export interface Expense {
  id: string;
  name: string;
  amount: number; // con IVA
  vatPercent: number; // IVA soportado incluido en el importe
  category: string;
  period: string;
  startDate: string; // en los puntuales, la fecha del gasto
  endDate?: string | null;
  notes: string;
  createdAt: string;
  [extra: string]: unknown;
}

export const newExpense = (): Expense => ({
  id: uuid(),
  name: '',
  amount: 0,
  vatPercent: 21,
  category: 'other',
  period: 'monthly',
  startDate: nowIso(),
  endDate: null,
  notes: '',
  createdAt: nowIso()
});
export const expenseOf = (d: Partial<Expense>): Expense => ({ ...newExpense(), ...d });
export const expenseName = (e: Expense): string => e.name.trim() || EXPENSE_CATEGORIES.find((c) => c.value === e.category)?.label || 'Gasto';
export const isRecurring = (e: Expense): boolean => e.period !== 'once';
export const monthlyAmount = (e: Expense): number => (e.period === 'monthly' ? e.amount : e.period === 'quarterly' ? e.amount / 3 : e.period === 'yearly' ? e.amount / 12 : 0);
const vatDiv = (e: Expense) => 1 + Math.max(e.vatPercent, 0) / 100;

// -- Periodos ----------------------------------------------------------------------------------

export type SummaryKind = 'month' | 'quarter' | 'year';
export interface Interval { start: Date; end: Date } // end exclusivo

export function intervalOf(kind: SummaryKind, date: Date): Interval {
  const y = date.getFullYear();
  const m = date.getMonth();
  if (kind === 'month') return { start: new Date(y, m, 1), end: new Date(y, m + 1, 1) };
  if (kind === 'quarter') {
    const q = Math.floor(m / 3) * 3;
    return { start: new Date(y, q, 1), end: new Date(y, q + 3, 1) };
  }
  return { start: new Date(y, 0, 1), end: new Date(y + 1, 0, 1) };
}

export function shiftDate(kind: SummaryKind, date: Date, n: number): Date {
  return new Date(date.getFullYear() + (kind === 'year' ? n : 0), date.getMonth() + (kind === 'month' ? n : kind === 'quarter' ? 3 * n : 0), 1);
}

export function periodTitle(kind: SummaryKind, date: Date): string {
  if (kind === 'month') {
    const t = date.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  if (kind === 'quarter') return `${Math.floor(date.getMonth() / 3) + 1}T ${date.getFullYear()}`;
  return String(date.getFullYear());
}

const monthsIn = (iv: Interval): Date[] => {
  const out: Date[] = [];
  for (let c = new Date(iv.start.getFullYear(), iv.start.getMonth(), 1); c < iv.end && out.length < 240; c = new Date(c.getFullYear(), c.getMonth() + 1, 1)) out.push(c);
  return out;
};

function activeInMonth(e: Expense, month: Date): boolean {
  const s = new Date(e.startDate);
  const start = new Date(s.getFullYear(), s.getMonth(), 1);
  if (month < start) return false;
  if (e.endDate && month > new Date(e.endDate)) return false;
  return true;
}

/** Importe con IVA que corresponde a un periodo (los recurrentes se reparten por meses). */
export function expenseTotal(e: Expense, iv: Interval): number {
  if (e.period === 'once') {
    const d = new Date(e.startDate);
    return d >= iv.start && d < iv.end ? e.amount : 0;
  }
  return monthsIn(iv).filter((m) => activeInMonth(e, m)).length * monthlyAmount(e);
}
export const expenseBase = (e: Expense, iv: Interval): number => expenseTotal(e, iv) / vatDiv(e);

// -- Resumen -----------------------------------------------------------------------------------

export const isPurchase = (o: Order): boolean => o.status === 'accepted' || o.status === 'printed' || o.status === 'delivered';
export const purchaseDate = (o: Order): Date => new Date(o.acceptedDate ?? o.deliveredDate ?? o.printedDate ?? o.quoteDate);

export interface FinanceSummary {
  orders: Order[];
  sales: number;
  salesBase: number;
  vatCharged: number;
  productionCost: number;
  grossProfit: number;
  expenses: number;
  expensesBase: number;
  vatPaid: number;
  netProfit: number;
  vatBalance: number;
  byCategory: { category: string; amount: number }[];
}

export function summarize(orders: Order[], expenses: Expense[], iv: Interval): FinanceSummary {
  const inPeriod = orders.filter((o) => isPurchase(o) && purchaseDate(o) >= iv.start && purchaseDate(o) < iv.end);
  let sales = 0, salesBase = 0, vatCharged = 0, productionCost = 0;
  for (const o of inPeriod) {
    const t = totals(o);
    sales += t.total;
    salesBase += t.taxBase + t.untaxedCharges;
    vatCharged += t.vat;
    productionCost += t.cost;
  }
  let exp = 0, expBase = 0, vatPaid = 0;
  const cats = new Map<string, number>();
  for (const e of expenses) {
    const a = expenseTotal(e, iv);
    if (a <= 0) continue;
    const b = a / vatDiv(e);
    exp += a;
    expBase += b;
    vatPaid += a - b;
    cats.set(e.category, (cats.get(e.category) ?? 0) + a);
  }
  const grossProfit = salesBase - productionCost;
  return {
    orders: inPeriod,
    sales,
    salesBase,
    vatCharged,
    productionCost,
    grossProfit,
    expenses: exp,
    expensesBase: expBase,
    vatPaid,
    netProfit: grossProfit - expBase,
    vatBalance: vatCharged - vatPaid,
    byCategory: [...cats.entries()].map(([category, amount]) => ({ category, amount })).sort((a, b) => b.amount - a.amount)
  };
}

export const ordersFrom = (docs: Record<string, any>[], s: StudioSettings): Order[] => docs.map((d) => orderOf(d as Partial<Order>, s));

/** CSV del periodo (para la gestoría o una hoja de cálculo). */
export function financeCsv(f: FinanceSummary, expenses: Expense[], iv: Interval, docNumber: (o: Order) => string): string {
  const n = (v: number) => v.toFixed(2).replace('.', ',');
  const q = (t: string) => `"${t.replace(/"/g, '""')}"`;
  const d = (x: Date) => x.toISOString().slice(0, 10);
  const lines = ['Tipo;Fecha;Concepto;Base;IVA;Total'];
  for (const o of [...f.orders].sort((a, b) => purchaseDate(a).getTime() - purchaseDate(b).getTime())) {
    const t = totals(o);
    lines.push(`Venta;${d(purchaseDate(o))};${q([docNumber(o), o.title].filter(Boolean).join(' '))};${n(t.taxBase + t.untaxedCharges)};${n(t.vat)};${n(t.total)}`);
  }
  for (const e of expenses) {
    const a = expenseTotal(e, iv);
    if (a <= 0) continue;
    const b = a / vatDiv(e);
    lines.push(`Gasto;${d(e.period === 'once' ? new Date(e.startDate) : iv.start)};${q(expenseName(e))};${n(b)};${n(a - b)};${n(a)}`);
  }
  return '\ufeff' + lines.join('\n');
}
