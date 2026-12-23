// Cobros y envíos (port de Payments.swift y Shipping.swift).
import { settings } from './data';
import { clientName, type Client } from './models';
import { isPurchase } from './finance';
import { documentNumber, totals, type Order } from './sales';
import { eur } from './ui';

export const CARRIERS = [
  { value: 'correos', label: 'Correos' },
  { value: 'correosExpress', label: 'Correos Express' },
  { value: 'seur', label: 'SEUR' },
  { value: 'mrw', label: 'MRW' },
  { value: 'gls', label: 'GLS' },
  { value: 'nacex', label: 'Nacex' },
  { value: 'ups', label: 'UPS' },
  { value: 'dhl', label: 'DHL' },
  { value: 'inpost', label: 'InPost' },
  { value: 'ctt', label: 'CTT' },
  { value: 'hand', label: 'En mano' },
  { value: 'other', label: 'Otro' }
];

export function trackingLink(o: Order): string | null {
  const custom = o.trackingURL.trim();
  if (custom) return /^https?:/i.test(custom) ? custom : `https://${custom}`;
  const n = encodeURIComponent(o.trackingNumber.trim());
  if (!n) return null;
  if (o.carrier === 'correos') return `https://www.correos.es/es/es/herramientas/localizador/envios/detalle?tracking-number=${n}`;
  if (o.carrier === 'ups') return `https://www.ups.com/track?loc=es_ES&tracknum=${n}`;
  if (o.carrier === 'dhl') return `https://www.dhl.com/es-es/home/tracking.html?tracking-id=${n}`;
  return null;
}

export const needsDeposit = (o: Order): boolean => o.depositPercent > 0 && !totals(o).depositPaid && (o.status === 'quote' || o.status === 'accepted');
export const depositMissing = (o: Order): number => Math.max(0, totals(o).depositAmount - totals(o).paid);

const purchaseDate = (o: Order): string => o.acceptedDate ?? o.deliveredDate ?? o.printedDate ?? o.quoteDate;
export const sinceDate = (o: Order): string => o.deliveredDate ?? o.printedDate ?? purchaseDate(o);

export const waitingDeposit = (orders: Order[]): Order[] => orders.filter(needsDeposit).sort((a, b) => a.quoteDate.localeCompare(b.quoteDate));
export const pendingOrders = (orders: Order[]): Order[] =>
  orders.filter((o) => isPurchase(o) && totals(o).pending >= 0.01).sort((a, b) => sinceDate(a).localeCompare(sinceDate(b)));

const firstName = (c: Client | null): string => (c?.name.trim() ? clientName(c).split(/\s+/)[0] : '');
const greeting = (c: Client | null): string => (firstName(c) ? `¡Hola, ${firstName(c)}!` : '¡Hola!');
const orderName = (o: Order): string => (o.title ? `tu pedido «${o.title}»` : 'tu pedido');
const capital = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const studioLine = (): string => (settings().studioName.trim() ? `\n${settings().studioName.trim()}` : '');

export function paymentRequestText(o: Order, client: Client | null): string {
  const s = settings();
  const what = !o.title && o.number > 0 ? `tu pedido ${documentNumber('quote', o, s)}` : orderName(o);
  let text = greeting(client);
  if (needsDeposit(o)) text += ` Para empezar a imprimir ${what} necesitamos una señal de ${eur(depositMissing(o))}.`;
  else if (o.status === 'printed' || o.status === 'delivered') text += ` ${capital(what)} ya está listo. Queda pendiente ${eur(totals(o).pending)}.`;
  else text += ` Te escribo por ${what}: queda pendiente ${eur(totals(o).pending)}.`;
  const how = s.paymentInstructions.trim();
  if (how) text += `\n\nPuedes pagar así: ${how}`;
  return `${text}\n\n¡Muchas gracias!${studioLine()}`;
}

export function shippingMessage(o: Order, client: Client | null): string {
  let t = greeting(client);
  if (o.carrier === 'hand') t += ` ${capital(orderName(o))} ya está listo para recoger.`;
  else {
    const carrier = o.carrier === 'other' ? undefined : CARRIERS.find((c) => c.value === o.carrier);
    t += ` ${capital(orderName(o))} ya va de camino${carrier ? ` con ${carrier.label}` : ''}.`;
    const n = o.trackingNumber.trim();
    if (n) t += `\n\nNúmero de seguimiento: ${n}`;
    const url = trackingLink(o);
    if (url) t += `\nPuedes seguirlo aquí: ${url}`;
  }
  return `${t}\n\n¡Gracias por tu compra!${studioLine()}`;
}

export function finishedMessage(o: Order, client: Client | null): string {
  const studio = settings().studioName.trim();
  return `${greeting(client)} ${capital(orderName(o))} ya está terminado. Así ha quedado:${studio ? `\n\n${studio}` : ''}`;
}

/** Recordatorio para cobrar en el calendario del móvil (10:00 del día elegido). */
export function paymentCalendar(o: Order, title: string): string {
  const day = String(o.paymentReminder).slice(0, 10).replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = title.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mi3D//ES', 'BEGIN:VEVENT',
    `UID:cobro-${o.id}-${day}@mi3d`, `DTSTAMP:${stamp}`, `DTSTART:${day}T100000`, `DTEND:${day}T101500`,
    `SUMMARY:Cobrar: ${esc}`,
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Pendiente de cobro', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'
  ].join('\r\n');
}
