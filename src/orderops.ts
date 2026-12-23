import { catalogue, settings } from './data';
import { itemNeeds } from './queue';
import { filamentOf, nowIso, SETTINGS_ID, supplyOf, type PrintJob } from './models';
import { productOf, STATUS_DATE, type DocKind, type Order } from './sales';
import { get, list, pull, save } from './store';

const sameYear = (a: unknown, b: unknown): boolean => String(a ?? '').slice(0, 4) === String(b ?? '').slice(0, 4);

/** Presupuestos del mismo año con el número repetido (dos creados a la vez sin conexión). */
export function repeatedNumbers(orders: Order[]): Order[][] {
  const groups = new Map<string, Order[]>();
  for (const o of orders) {
    if (!(o.number > 0)) continue;
    const k = `${String(o.quoteDate ?? '').slice(0, 4)}-${o.number}`;
    groups.set(k, [...(groups.get(k) ?? []), o]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}

/** Guarda el pedido. Si es nuevo le da el siguiente número de presupuesto. */
export async function saveOrder(o: Order): Promise<void> {
  // Un número nuevo: antes se mira si el otro dispositivo ya ha usado el siguiente.
  if (!(o.number > 0)) await Promise.race([pull(), new Promise((ok) => setTimeout(ok, 4000))]);
  const s = settings();
  if (!(o.number > 0)) {
    o.number = Math.max(s.nextQuoteNumber, ...list('order').filter((d) => d.id !== o.id && sameYear(d.data.quoteDate, o.quoteDate)).map((d) => Number(d.data.number ?? 0) + 1));
    await save('settings', { ...s, nextQuoteNumber: o.number + 1 }, SETTINGS_ID, true);
  } else if (o.number >= s.nextQuoteNumber) {
    await save('settings', { ...s, nextQuoteNumber: o.number + 1 }, SETTINGS_ID, true);
  }
  await save('order', o, o.id);
}

/** Albarán y proforma toman número la primera vez que se generan. El presupuesto ya lo tiene. */
export async function ensureDocNumber(o: Order, kind: DocKind): Promise<void> {
  const s = settings();
  if (kind === 'deliveryNote' && !o.deliveryNoteNumber) {
    o.deliveryNoteNumber = s.nextDeliveryNoteNumber;
    await save('settings', { ...s, nextDeliveryNoteNumber: o.deliveryNoteNumber + 1 }, SETTINGS_ID, true);
    await save('order', o, o.id);
  } else if (kind === 'proforma' && !o.proformaNumber) {
    o.proformaNumber = s.nextProformaNumber;
    await save('settings', { ...s, nextProformaNumber: o.proformaNumber + 1 }, SETTINGS_ID, true);
    await save('order', o, o.id);
  }
}

// ---------------------------------------------------------------------------------------------
// Inventario: material al imprimir y stock de productos al entregar
// ---------------------------------------------------------------------------------------------

/** Resta (o devuelve, con sign = -1) el material y la ferretería de `times` impresiones de un cálculo. */
function moveInventory(job: PrintJob, times: number, sign: 1 | -1): void {
  for (const m of job.materials) {
    const d = m.filamentID ? get(m.filamentID) : undefined;
    if (!d) continue;
    const f = filamentOf(d.data);
    let remaining = f.remainingWeight - sign * m.grams * times;
    let spools = f.spoolsInStock;
    if (sign === 1) {
      while (remaining < 0 && spools > 0) {
        spools -= 1;
        remaining += f.spoolWeight;
      }
      remaining = Math.max(0, remaining);
    } else {
      while (f.spoolWeight > 0 && remaining > f.spoolWeight) {
        remaining -= f.spoolWeight;
        spools += 1;
      }
    }
    void save('filament', { ...d.data, remainingWeight: remaining, spoolsInStock: spools }, d.id, true);
  }
  const pieces = Math.max(job.pieces, 1);
  for (const u of job.supplies) {
    const d = u.supplyID ? get(u.supplyID) : undefined;
    if (!d) continue;
    const sp = supplyOf(d.data);
    const qty = u.quantity * (u.perPiece ? pieces : 1) * times;
    void save('supply', { ...d.data, stock: Math.max(0, sp.stock - sign * qty) }, d.id, true);
  }
  const jd = get(job.id);
  if (jd) void save('job', { ...jd.data, timesPrinted: Math.max(0, Number(jd.data.timesPrinted ?? 0) + sign * times) }, jd.id, true);
}

function moveMaterial(o: Order, sign: 1 | -1): void {
  const cat = catalogue();
  for (const item of o.items) {
    for (const n of itemNeeds(item, cat) ?? []) moveInventory(n.job, n.prints, sign);
  }
}

function moveProductStock(o: Order, sign: 1 | -1): void {
  for (const item of o.items) {
    if (item.kind !== 'product' || !item.fromStock || !item.productID) continue;
    const d = get(item.productID);
    if (!d) continue;
    const p = productOf(d.data);
    const qty = Math.round(item.quantity);
    void save('product', { ...d.data, stock: Math.max(0, p.stock - sign * qty), soldCount: Math.max(0, p.soldCount + sign * qty) }, d.id, true);
  }
}

export interface InvOps { material?: 'deduct' | 'restore'; stock?: 'deduct' | 'restore' }

const RANK: Record<string, number> = { quote: 0, accepted: 1, printed: 2, delivered: 3, cancelled: 0 };

const hasLinkedMaterial = (o: Order): boolean => {
  const cat = catalogue();
  return o.items.some((i) => (itemNeeds(i, cat) ?? []).length > 0);
};
const hasStockItems = (o: Order): boolean => o.items.some((i) => i.kind === 'product' && i.fromStock);

/**
 * Cambia el estado del pedido (en el borrador) y, si hace falta, pregunta si hay que descontar
 * o devolver material o stock. Lo que se decida se anota en `ops` y se aplica al guardar.
 */
export function changeStatus(o: Order, to: string, ops: InvOps): void {
  const from = RANK[o.status] ?? 0;
  const target = RANK[to] ?? 0;

  if (target >= 2 && !o.materialDeducted && hasLinkedMaterial(o) && from < 2) {
    if (confirm('¿Descontar del inventario el material usado en este pedido (filamento y ferretería)?')) {
      o.materialDeducted = true;
      ops.material = ops.material === 'restore' ? undefined : 'deduct';
    }
  }
  if (target >= 3 && !o.stockDeducted && hasStockItems(o) && from < 3) {
    if (confirm('¿Descontar del stock de productos lo que sale del almacén?')) {
      o.stockDeducted = true;
      ops.stock = ops.stock === 'restore' ? undefined : 'deduct';
    }
  }
  if (target < 3 && from >= 3) {
    if (o.stockDeducted && confirm('¿Devolver los productos al stock?')) {
      o.stockDeducted = false;
      ops.stock = ops.stock === 'deduct' ? undefined : 'restore';
    }
    o.deliveredDate = null;
  }
  if (target < 2 && from >= 2) {
    if (o.materialDeducted && confirm('¿Devolver el material al inventario?')) {
      o.materialDeducted = false;
      ops.material = ops.material === 'deduct' ? undefined : 'restore';
    }
    o.printedDate = null;
  }
  if (target < 1 && from >= 1 && to !== 'cancelled') o.acceptedDate = null;

  o.status = to;
  const key = STATUS_DATE[to];
  if (key && !o[key]) o[key] = nowIso();
  if (to === 'printed' && !o.acceptedDate) o.acceptedDate = nowIso();
}

/** Aplica al inventario lo anotado por `changeStatus` (se llama tras guardar el pedido). */
export async function applyInvOps(o: Order, ops: InvOps): Promise<void> {
  if (ops.material) moveMaterial(o, ops.material === 'deduct' ? 1 : -1);
  if (ops.stock) moveProductStock(o, ops.stock === 'deduct' ? 1 : -1);
  ops.material = undefined;
  ops.stock = undefined;
}
