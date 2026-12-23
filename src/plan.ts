import { catalogue } from './data';
import { filamentName, totalGrams, type PrintJob } from './models';
import { itemNeeds, ordersToPrint, type PlanColor } from './queue';
import { documentNumber } from './sales';
import { list } from './store';

// Plan de impresión: agrupa lo aceptado por colores para cambiar menos de filamento. Port de PrintPlan.swift.

export interface PlanLine { jobName: string; orders: string[]; prints: number; pieces: number; grams: number; minutes: number }
export interface PlanGroup { colors: PlanColor[]; lines: PlanLine[] }
export interface PlanBatch { load: PlanColor[]; groups: PlanGroup[] }
export interface PrintPlan {
  orders: number;
  slots: number;
  batches: PlanBatch[];
  shortages: { name: string; hex: string; missing: number }[];
  unlinked: string[];
}

export const groupGrams = (g: PlanGroup): number => g.lines.reduce((a, l) => a + l.grams, 0);
export const groupMinutes = (g: PlanGroup): number => g.lines.reduce((a, l) => a + l.minutes, 0);
export const groupPrints = (g: PlanGroup): number => g.lines.reduce((a, l) => a + l.prints, 0);

export function printPlan(): PrintPlan {
  const cat = catalogue();
  const orders = ordersToPrint(cat);
  const printers = list('printer').map((d) => d.data as Record<string, unknown>);
  const printer = printers.find((p) => p.id === cat.settings.defaultPrinterID) ?? printers[0];
  const slots = printer?.hasMultiMaterial ? 4 : 1;
  const unlinked: string[] = [];

  // Qué hay que imprimir: la misma pieza con otros colores es otra tanda.
  const needs = new Map<string, { job: PrintJob; prints: number; orders: string[] }>();
  for (const o of orders) {
    const label = documentNumber('quote', o, cat.settings);
    for (const item of o.items) {
      const found = itemNeeds(item, cat);
      if (!found) {
        if (item.kind === 'custom' || (item.kind === 'product' && !item.fromStock) || item.kind === 'job') unlinked.push(item.title || 'Pieza sin nombre');
        continue;
      }
      for (const n of found) {
        const key = n.job.id + '|' + n.job.materials.map((m) => m.filamentID ?? m.colorHex).join(',');
        const e = needs.get(key) ?? { job: n.job, prints: 0, orders: [] };
        e.prints += n.prints;
        if (!e.orders.includes(label)) e.orders.push(label);
        needs.set(key, e);
      }
    }
  }

  const groups = new Map<string, PlanGroup>();
  const needed = new Map<string, number>();
  for (const { job, prints, orders: from } of needs.values()) {
    const colors: PlanColor[] = [];
    for (const m of job.materials) {
      if (!(m.grams > 0)) continue;
      const f = cat.filaments.find((x) => x.id === m.filamentID);
      const c: PlanColor = f
        ? { key: f.id, name: filamentName(f), hex: f.colorHex }
        : { key: m.colorHex.toUpperCase() + m.type, name: m.label || m.colorHex, hex: m.colorHex };
      if (!colors.some((x) => x.key === c.key)) colors.push(c);
      if (f) needed.set(f.id, (needed.get(f.id) ?? 0) + m.grams * prints);
    }
    colors.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    const key = colors.map((c) => c.key).join('|');
    const g = groups.get(key) ?? { colors, lines: [] };
    g.lines.push({
      jobName: job.name || 'Sin nombre', orders: from, prints, pieces: prints * Math.max(job.pieces, 1),
      grams: job.materials.reduce((a, m) => a + (m.grams || 0), 0) * prints, minutes: job.printMinutes * prints
    });
    groups.set(key, g);
  }

  // Primero los de más colores; después se juntan los que caben a la vez en el AMS.
  const pending = [...groups.values()].sort((a, b) => b.colors.length - a.colors.length || groupGrams(b) - groupGrams(a));
  const batches: PlanBatch[] = [];
  while (pending.length) {
    const first = pending.shift()!;
    const batch: PlanBatch = { load: [...first.colors], groups: [first] };
    for (let i = 0; i < pending.length; ) {
      const extra = pending[i].colors.filter((c) => !batch.load.some((x) => x.key === c.key));
      if (batch.load.length + extra.length <= slots) {
        batch.load.push(...extra);
        batch.groups.push(...pending.splice(i, 1));
      } else i++;
    }
    batches.push(batch);
  }

  const shortages: PrintPlan['shortages'] = [];
  for (const [id, grams] of needed) {
    const f = cat.filaments.find((x) => x.id === id)!;
    if (totalGrams(f) < grams) shortages.push({ name: filamentName(f), hex: f.colorHex, missing: grams - totalGrams(f) });
  }
  return { orders: orders.length, slots, batches, shortages, unlinked: [...new Set(unlinked)] };
}
