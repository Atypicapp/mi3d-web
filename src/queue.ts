import { catalogue } from './data';
import { resolvedPart, type Catalogue } from './engine';
import { clientName, clientOf, filamentName, newPrinter, printerOf, type JobComponent, type Printer, type PrintJob } from './models';
import { allParts, documentNumber, orderOf, productOf, PRIORITIES, type Order } from './sales';
import { get, list, save } from './store';

// Cola de impresión: reparte las impresiones de los pedidos aceptados entre las impresoras,
// respetando su horario. Port de PrintQueue.swift.

export interface PlanColor { key: string; name: string; hex: string }

export interface QueueEntry {
  id: string;
  orderID: string;
  itemID: string;
  jobID: string;
  progressKey: string;
  title: string;
  orderLabel: string;
  clientName: string;
  printNumber: number;
  printsInLine: number;
  minutes: number;
  colors: PlanColor[];
  priority: string;
  due: Date | null;
  printerID: string | null;
  printerName: string;
  start: Date;
  end: Date;
}

export interface QueueOrder {
  id: string;
  order: Order;
  label: string;
  clientName: string;
  prints: number;
  done: number;
  finish: Date | null;
}

export interface QueueResult {
  entries: QueueEntry[];
  orders: QueueOrder[];
  unlinked: string[];
  minutes: number;
  finish: Date | null;
  usesVirtualPrinter: boolean;
}

export const endOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
export const isLate = (due: Date | null, end: Date | null): boolean => !!due && !!end && end > endOfDay(due);

/** Primer momento a partir de `t` en que se puede empezar una impresión de `minutes` en `p`. */
export function nextStart(t: Date, p: Printer, minutes: number): Date {
  const startH = Math.min(Math.max(p.workStartHour, 0), 23);
  const endH = Math.min(Math.max(p.workEndHour, startH + 1), 24);
  const days = p.workDays.length ? p.workDays : [1, 2, 3, 4, 5, 6, 7];
  let cursor = t;
  for (let i = 0; i < 60; i++) {
    const dayStart = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
    const open = new Date(dayStart.getTime() + startH * 3600_000);
    const close = new Date(dayStart.getTime() + endH * 3600_000);
    const weekday = dayStart.getDay() + 1; // 1 = domingo, como en la app de iPhone
    if (days.includes(weekday) && cursor < close) {
      const candidate = cursor > open ? cursor : open;
      const windowMinutes = (close.getTime() - open.getTime()) / 60000;
      const fits = candidate.getTime() + minutes * 60000 <= close.getTime();
      if (p.runsOvernight || fits || (minutes > windowMinutes && candidate.getTime() === open.getTime())) return candidate;
    }
    cursor = new Date(dayStart.getFullYear(), dayStart.getMonth(), dayStart.getDate() + 1);
  }
  return t > new Date() ? t : new Date();
}

export interface Need { job: PrintJob; prints: number; isOwn: boolean; path: string }

/** Todas las impresiones necesarias para `units` unidades de un cálculo (sus piezas incluidas). */
function printNeeds(job: PrintJob, units: number, cat: Catalogue, depth = 0, path = ''): Need[] {
  const out: Need[] = [];
  if (job.printMinutes > 0 || job.materials.length > 0) {
    const prints = Math.ceil(units / Math.max(job.pieces, 1) - 1e-9);
    if (prints > 0) out.push({ job, prints, isOwn: depth === 0, path });
  }
  if (depth >= 5) return out;
  for (const c of job.components ?? []) {
    if (!(c.quantity > 0) || c.jobID === job.id) continue;
    const part = cat.jobs.find((j) => j.id === c.jobID);
    if (!part) continue;
    const childPath = path ? `${path}.${c.id}` : c.id;
    for (const n of printNeeds(resolvedPart(part, c.filamentOverrides, cat), units * c.quantity, cat, depth + 1, childPath)) out.push({ ...n, isOwn: false });
  }
  return out;
}

export function itemNeeds(item: Order['items'][number], cat: Catalogue): Need[] | null {
  if (item.kind === 'job') {
    const j = cat.jobs.find((x) => x.id === item.jobID);
    return j ? printNeeds(j, item.quantity, cat) : null;
  }
  if (item.kind === 'product' && !item.fromStock) {
    const raw = list('product').find((d) => d.id === item.productID)?.data;
    if (!raw) return null;
    const parts: JobComponent[] = allParts(productOf(raw));
    const usable = parts.filter((c) => c.quantity > 0 && cat.jobs.some((j) => j.id === c.jobID));
    if (!usable.length) return null;
    if (usable.length === 1 && usable[0].quantity === 1 && Object.keys(usable[0].filamentOverrides ?? {}).length === 0) {
      return printNeeds(cat.jobs.find((j) => j.id === usable[0].jobID)!, item.quantity, cat);
    }
    const out: Need[] = [];
    for (const c of usable) {
      const j = resolvedPart(cat.jobs.find((x) => x.id === c.jobID)!, c.filamentOverrides ?? {}, cat);
      for (const n of printNeeds(j, item.quantity * c.quantity, cat, 1, c.id)) out.push({ ...n, isOwn: false });
    }
    return out;
  }
  return null;
}

function colorsOf(j: PrintJob, cat: Catalogue): PlanColor[] {
  const out: PlanColor[] = [];
  for (const m of j.materials) {
    if (!(m.grams > 0)) continue;
    const f = m.filamentID ? cat.filaments.find((x) => x.id === m.filamentID) : undefined;
    const c: PlanColor = f
      ? { key: f.id, name: f.colorName || filamentName(f), hex: f.colorHex }
      : { key: m.colorHex.toUpperCase() + m.type, name: m.label || m.colorHex, hex: m.colorHex };
    if (!out.some((x) => x.key === c.key)) out.push(c);
  }
  return out;
}

export const ordersToPrint = (cat: Catalogue): Order[] => list('order').map((d) => orderOf(d.data as Partial<Order>, cat.settings)).filter((o) => o.status === 'accepted');

const rankOf = (p: string): number => PRIORITIES.find((x) => x.value === p)?.rank ?? 2;

export function sortedOrders(orders: Order[]): Order[] {
  return [...orders].sort((a, b) => {
    if (rankOf(a.priority) !== rankOf(b.priority)) return rankOf(a.priority) - rankOf(b.priority);
    const da = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
    const db = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
    if (da !== db) return da < db ? -1 : 1;
    const sa = Number(a.sortIndex ?? 0), sb = Number(b.sortIndex ?? 0);
    if (sa !== sb) return sa - sb;
    return new Date(a.acceptedDate ?? a.quoteDate).getTime() - new Date(b.acceptedDate ?? b.quoteDate).getTime();
  });
}

/** Calcula la cola. `extra` añade un pedido al final (para estimar la fecha de un presupuesto). */
export function printQueue(extra?: Order, now = new Date()): QueueResult {
  const cat = catalogue();
  const res: QueueResult = { entries: [], orders: [], unlinked: [], minutes: 0, finish: null, usesVirtualPrinter: false };
  let printers = cat.printers.filter((p) => p.inQueue);
  if (!printers.length) {
    printers = [{ ...newPrinter(), name: 'Impresora', hasMultiMaterial: true }];
    res.usesVirtualPrinter = true;
  }
  const changeover = Math.max(cat.settings.changeoverMinutes, 0);
  const hasMulti = printers.some((p) => p.hasMultiMaterial);
  const available = new Map<string, Date>();
  for (const p of printers) available.set(p.id, p.busyUntil && new Date(p.busyUntil) > now ? new Date(p.busyUntil) : now);

  const orders = sortedOrders(ordersToPrint(cat));
  if (extra) orders.push(extra);

  for (const o of orders) {
    const label = o.number > 0 ? documentNumber('quote', o, cat.settings) : 'Presupuesto nuevo';
    const c = o.clientID ? list('client').find((d) => d.id === o.clientID) : undefined;
    const cname = c ? clientName(clientOf(c.data)) : '';
    const summary: QueueOrder = { id: o.id, order: o, label, clientName: cname, prints: 0, done: 0, finish: null };
    const progress = (o.printProgress ?? {}) as Record<string, number>;

    for (const item of o.items) {
      const needs = itemNeeds(item, cat);
      if (!needs) {
        if (item.kind === 'custom' || (item.kind === 'product' && !item.fromStock)) res.unlinked.push(item.title || 'Pieza sin nombre');
        continue;
      }
      for (const need of needs) {
        const pj = need.job;
        if (!(pj.printMinutes > 0)) {
          res.unlinked.push(`${need.isOwn ? item.title || pj.name : pj.name} (sin tiempo)`);
          continue;
        }
        const key = need.isOwn ? item.id : `${item.id}/${need.path}`;
        const total = need.prints;
        const done = Math.min(progress[key] ?? 0, total);
        summary.done += done;
        const colors = colorsOf(pj, cat);
        const needsMulti = colors.length > 1 && hasMulti;
        for (let n = done + 1; n <= total; n++) {
          let candidates = printers;
          const own = pj.printerID ? printers.find((p) => p.id === pj.printerID) : undefined;
          if (own) candidates = [own];
          else if (needsMulti) candidates = printers.filter((p) => p.hasMultiMaterial);
          let best: { p: Printer; start: Date; end: Date } | null = null;
          for (const p of candidates) {
            const start = nextStart(available.get(p.id) ?? now, p, pj.printMinutes);
            const end = new Date(start.getTime() + pj.printMinutes * 60000);
            if (!best || end < best.end) best = { p, start, end };
          }
          if (!best) continue;
          available.set(best.p.id, new Date(best.end.getTime() + changeover * 60000));
          const lineTitle = item.title || pj.name;
          res.entries.push({
            id: `${o.id}-${key}-${n}`,
            orderID: o.id,
            itemID: item.id,
            jobID: pj.id,
            progressKey: key,
            title: need.isOwn ? lineTitle : `${pj.name} · para ${lineTitle}`,
            orderLabel: label,
            clientName: cname,
            printNumber: n,
            printsInLine: total,
            minutes: pj.printMinutes,
            colors,
            priority: o.priority,
            due: o.dueDate ? new Date(o.dueDate) : null,
            printerID: res.usesVirtualPrinter ? null : best.p.id,
            printerName: best.p.name,
            start: best.start,
            end: best.end
          });
          res.minutes += pj.printMinutes;
          summary.prints += 1;
          summary.finish = !summary.finish || best.end > summary.finish ? best.end : summary.finish;
        }
      }
    }
    res.orders.push(summary);
  }
  res.entries.sort((a, b) => a.start.getTime() - b.start.getTime());
  res.finish = res.entries.length ? new Date(Math.max(...res.entries.map((e) => e.end.getTime()))) : null;
  return res;
}

/** Cuándo estaría impreso este pedido si se aceptara ahora (se pone al final de la cola). */
export function estimatedPrintDate(order: Order): Date | null {
  const o: Order = { ...structuredClone(order), priority: 'low', printProgress: {} };
  return printQueue(o).orders.find((x) => x.id === order.id)?.finish ?? null;
}

// -- Acciones ----------------------------------------------------------------------------------

/** Marca una impresión como hecha. Con `startNow`, la impresora queda ocupada el tiempo de la impresión. */
export async function registerPrint(e: QueueEntry, startNow: boolean): Promise<void> {
  const od = get(e.orderID);
  if (!od) return;
  const progress = { ...((od.data.printProgress ?? {}) as Record<string, number>) };
  progress[e.progressKey] = (progress[e.progressKey] ?? 0) + 1;
  await save('order', { ...od.data, printProgress: progress }, od.id);
  if (startNow && e.printerID) {
    const pd = get(e.printerID);
    if (pd) await save('printer', { ...pd.data, busyUntil: new Date(Date.now() + e.minutes * 60000).toISOString().replace(/\.\d{3}Z$/, 'Z') }, pd.id);
  }
  const jd = get(e.jobID);
  if (jd) await save('job', { ...jd.data, timesPrinted: Number(jd.data.timesPrinted ?? 0) + 1 }, jd.id);
}

/** Deshace la última impresión registrada de esa línea. */
export async function undoPrint(orderID: string, key: string): Promise<void> {
  const od = get(orderID);
  if (!od) return;
  const progress = { ...((od.data.printProgress ?? {}) as Record<string, number>) };
  const n = (progress[key] ?? 0) - 1;
  if (n > 0) progress[key] = n;
  else delete progress[key];
  await save('order', { ...od.data, printProgress: progress }, od.id);
}

export async function freePrinter(id: string): Promise<void> {
  const pd = get(id);
  if (pd) await save('printer', { ...pd.data, busyUntil: null }, pd.id);
}

export const printersInQueue = (): Printer[] => list('printer').map((d) => printerOf(d.data)).filter((p) => p.inQueue);
