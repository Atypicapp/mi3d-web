import { catalogue, settings } from './data';
import { productCost } from './engine';
import { compute } from './engine';
import { cleanHandle, orderHashtag } from './catalogs';
import { clientOf, type Client } from './models';
import { effectiveUnitPrice } from './promos';
import { allParts, newItem, newOrder, productName, productOf, volumeGroupOf, type Order, type OrderItem, type Product } from './sales';
import { list } from './store';
import { norm } from './ui';

// Pedido desde un mensaje (puerto de QuickOrder.swift, sin Apple Intelligence ni lectura de capturas):
// 1) el mensaje de la hoja de pedido de un catálogo se lee exacto; 2) cualquier otro texto se interpreta
// buscando productos del catálogo, cantidades y datos de contacto.

export interface OrderDraft {
  clientName: string;
  phone: string;
  email: string;
  instagram: string;
  lines: OrderItem[];
  notes: string;
  exact: boolean; // true si venía de la hoja de pedido de un catálogo
}

const emptyDraft = (): OrderDraft => ({ clientName: '', phone: '', email: '', instagram: '', lines: [], notes: '', exact: false });
const products = (): Product[] => list('product').map((d) => productOf(d.data as Partial<Product>)).filter((p) => !p.archived);
const words = (s: string, min = 3): Set<string> => new Set(norm(s).split(/[^a-z0-9ñ]+/).filter((w) => w.length >= min));

/** Precio por tramos y ofertas, sumando cantidades por grupo (igual que al añadir líneas a mano). */
export function repriceItems(items: OrderItem[], applyVAT: boolean, vatPercent: number): void {
  const prods = products();
  const div = 1 + (applyVAT ? vatPercent : 0) / 100;
  const keyOf = (i: OrderItem) => {
    const p = prods.find((x) => x.id === i.productID);
    return p ? volumeGroupOf(p) || p.id : '';
  };
  const qty = new Map<string, number>();
  for (const i of items) if (i.kind === 'product' && i.productID) qty.set(keyOf(i), (qty.get(keyOf(i)) ?? 0) + i.quantity);
  for (const i of items) {
    if (i.kind !== 'product' || !i.productID) continue;
    const p = prods.find((x) => x.id === i.productID);
    if (p) i.unitPrice = Math.round((effectiveUnitPrice(p, qty.get(keyOf(i)) ?? i.quantity) / div) * 10000) / 10000;
  }
}

function itemFromProduct(p: Product): OrderItem {
  const cat = catalogue();
  const it = newItem('product');
  it.productID = p.id;
  it.title = [productName(p), p.variant].filter(Boolean).join(' · ');
  it.unitCost = productCost(allParts(p), cat);
  it.fromStock = p.stock > 0;
  return it;
}

/** El producto (o cálculo) del catálogo que mejor encaja con un nombre. */
export function matchCatalog(name: string): OrderItem | null {
  const target = words(name);
  if (!target.size) return null;
  const score = (candidate: string): number => {
    const w = words(candidate);
    if (!w.size) return 0;
    let common = 0;
    for (const x of w) if (target.has(x)) common++;
    return common / Math.min(w.size, target.size);
  };
  let best: { item: OrderItem; score: number } | null = null;
  for (const p of products()) {
    const sc = score(p.name);
    if (sc >= 0.5 && sc > (best?.score ?? 0)) best = { item: itemFromProduct(p), score: sc };
  }
  const cat = catalogue();
  for (const j of cat.jobs) {
    const sc = score(j.name) * 0.95;
    if (sc >= 0.5 && sc > (best?.score ?? 0)) {
      const b = compute(j, cat);
      const it = newItem('job');
      it.jobID = j.id;
      it.title = j.name || 'Cálculo';
      it.unitCost = b.totalCost;
      it.unitPrice = b.netPerPiece;
      best = { item: it, score: sc };
    }
  }
  return best?.item ?? null;
}

/** Mensaje de la hoja de pedido de un catálogo: se lee exacto. Devuelve null si no lo es. */
export function parseCatalogOrder(text: string): OrderDraft | null {
  const lower = text.toLowerCase();
  const tag = orderHashtag().toLowerCase();
  if (!(lower.includes(tag) || lower.includes('#i3d') || lower.includes('hoja de pedido') || lower.includes('pedido del catálogo'))) return null;
  const d = emptyDraft();
  d.exact = true;
  const prods = products();
  const notes: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const l = line.toLowerCase();
    if (l.startsWith('nombre:')) { d.clientName = line.slice(7).trim(); continue; }
    if (line.startsWith('↳')) {
      const detail = line.slice(1).trim();
      if (detail && d.lines.length) {
        const last = d.lines[d.lines.length - 1];
        last.details = last.details ? last.details + '\n' + detail : detail;
      }
      continue;
    }
    if (l.startsWith('notas del pedido:')) { const v = line.slice('notas del pedido:'.length).trim(); if (v) notes.push(v); continue; }
    if (l.startsWith('colores o personalización:')) { const v = line.slice('colores o personalización:'.length).trim(); if (v) notes.push(v); continue; }
    const m = /^\s*[-•*]?\s*(\d{1,4})\s*[x×]\s*(.+?)\s*$/.exec(line);
    if (!m) continue;
    const qty = Number(m[1]);
    if (!(qty > 0)) continue;
    let rest = m[2];
    let detail = '';
    const dash = rest.indexOf(' — ');
    if (dash >= 0) { detail = rest.slice(dash + 3).trim(); rest = rest.slice(0, dash); }
    const dot = rest.indexOf(' · ');
    if (dot >= 0) {
      const extra = rest.slice(dot + 3).replace(/^[^A-Za-zÁÉÍÓÚáéíóúÑñ]*/, '').trim();
      rest = rest.slice(0, dot);
      if (extra && !detail) detail = extra;
    }
    let sku = '';
    const ref = /\(\s*ref\.?\s*([^)]+)\)/i.exec(rest);
    if (ref) { sku = ref[1].trim(); rest = rest.replace(ref[0], '').trim(); }
    let item: OrderItem | null = null;
    const bySku = sku ? prods.find((p) => p.sku.toLowerCase() === sku.toLowerCase()) : undefined;
    const byName = prods.find((p) => (productName(p) + (p.variant ? ' ' + p.variant : '')).toLowerCase() === rest.toLowerCase());
    const found = bySku ?? byName;
    if (found) item = itemFromProduct(found);
    else item = matchCatalog(rest);
    if (!item) { item = newItem('custom'); item.title = rest; }
    item.quantity = qty;
    if (detail) item.details = item.details ? item.details + ' · ' + detail : detail;
    d.lines.push(item);
  }
  if (!d.lines.length) return null;
  d.notes = notes.join('\n');
  return d;
}

/** Texto libre: busca contacto, productos y cantidades. */
export function parseOrderHeuristic(text: string): OrderDraft {
  const d = emptyDraft();
  const lower = norm(text);
  d.email = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(text)?.[0] ?? '';
  d.phone = /(\+?\d[\d \-]{7,}\d)/.exec(text)?.[0] ?? '';
  const ig = /(?<![A-Za-z0-9._%+-])@[A-Za-z0-9._]{3,}/.exec(text)?.[0];
  d.instagram = ig ? ig.slice(1) : '';
  for (const p of products()) {
    const key = [...words(p.name, 4)][0];
    if (!key || !lower.includes(key)) continue;
    const esc = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const before = new RegExp(`(\\d{1,3})\\s*(x|uds?\\.?|unidades|piezas)?\\s*(de\\s+)?\\w*\\s*${esc}`).exec(lower);
    const after = new RegExp(`${esc}\\w*\\s*(x|×)\\s*(\\d{1,3})`).exec(lower);
    const it = itemFromProduct(p);
    it.quantity = Number(before?.[1] ?? after?.[2] ?? 1);
    d.lines.push(it);
  }
  if (!d.lines.length) {
    const it = newItem('custom');
    it.title = (text.split('\n')[0] ?? 'Pedido').slice(0, 80) || 'Pedido';
    d.lines.push(it);
  }
  return d;
}

export function parseOrder(text: string): OrderDraft {
  const d = parseCatalogOrder(text) ?? parseOrderHeuristic(text);
  const s = settings();
  repriceItems(d.lines, s.vatPercent > 0, s.vatPercent);
  return d;
}

/** ¿Ya existe el cliente? (teléfono, email, Instagram o nombre) */
export function findClient(d: OrderDraft): Client | undefined {
  const digits = (s: string) => s.replace(/\D/g, '');
  const phone = digits(d.phone);
  return list('client').map((x) => clientOf(x.data)).find((c) =>
    (phone && digits(c.phone).endsWith(phone.slice(-9))) ||
    (d.email && c.email.toLowerCase() === d.email.toLowerCase()) ||
    (d.instagram && cleanHandle(c.instagram).toLowerCase() === d.instagram.toLowerCase()) ||
    (d.clientName && c.name.toLowerCase() === d.clientName.toLowerCase()));
}

export function draftToOrder(d: OrderDraft, clientID: string | null): Order {
  const s = settings();
  const o = newOrder(s);
  o.items = d.lines;
  o.clientID = clientID;
  o.notes = d.notes;
  return o;
}
