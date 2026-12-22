// CRM de clientes: estadísticas y etapas (port de CRM.swift de I3D).
import { isPurchase, purchaseDate } from './finance';
import { clientName, clientOf, type Client, type Opt } from './models';
import { totals, type Order } from './sales';
import { list } from './store';

export const NOTE_KINDS: Opt[] = [
  { value: 'note', label: 'Nota' },
  { value: 'message', label: 'Mensaje' },
  { value: 'call', label: 'Llamada' },
  { value: 'email', label: 'Email' },
  { value: 'meeting', label: 'En persona' }
];

export interface ClientNote { id: string; date: string; kind: string; text: string }

export type Stage = 'lead' | 'prospect' | 'customer' | 'recurring' | 'inactive';

export const STAGES: Record<Stage, { label: string; hint: string }> = {
  lead: { label: 'Contacto', hint: 'Aún no ha pedido nada.' },
  prospect: { label: 'Con presupuesto', hint: 'Tiene presupuestos, pero todavía no ha comprado.' },
  customer: { label: 'Cliente', hint: 'Ha comprado una vez.' },
  recurring: { label: 'Recurrente', hint: 'Ha comprado dos veces o más.' },
  inactive: { label: 'Inactivo', hint: 'Compró, pero hace más de 4 meses.' }
};

export interface ClientStats {
  orders: number; // no cancelados
  purchases: number; // aceptados, impresos o entregados
  openQuotes: number;
  spent: number;
  pending: number;
  last: Date | null;
  favorite: string | null;
  stage: Stage;
}

export function statsFor(clientID: string, orders: Order[], now = new Date()): ClientStats {
  const s: ClientStats = { orders: 0, purchases: 0, openQuotes: 0, spent: 0, pending: 0, last: null, favorite: null, stage: 'lead' };
  const units = new Map<string, number>();
  for (const o of orders) {
    if (o.clientID !== clientID || o.status === 'cancelled') continue;
    s.orders++;
    if (o.status === 'quote') s.openQuotes++;
    if (!isPurchase(o)) continue;
    const t = totals(o);
    s.purchases++;
    s.spent += t.total;
    s.pending += t.pending;
    const d = purchaseDate(o);
    if (!s.last || d > s.last) s.last = d;
    for (const i of o.items) units.set(i.title, (units.get(i.title) ?? 0) + i.quantity);
  }
  s.favorite = [...units].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  if (s.purchases === 0) s.stage = s.orders > 0 ? 'prospect' : 'lead';
  else if (s.last && now.getTime() - s.last.getTime() > 120 * 86400000) s.stage = 'inactive';
  else s.stage = s.purchases >= 2 ? 'recurring' : 'customer';
  return s;
}

export const allClients = (): Client[] => list('client').map((d) => clientOf(d.data as Partial<Client>));

/** «@ana», «instagram.com/ana/» → «ana». */
export const instagramHandle = (s: string): string =>
  s.trim().replace(/^https?:\/\/(www\.)?(instagram|tiktok)\.com\//, '').replace(/^@/, '').replace(/[/?].*$/, '');

/** Fecha de seguimiento que ya toca (hoy o antes). */
export function followUpDue(c: Client, now = new Date()): boolean {
  if (!c.nextFollowUp || c.archived) return false;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return new Date(c.nextFollowUp) < tomorrow;
}

export const needingFollowUp = (clients: Client[]): Client[] =>
  clients.filter((c) => followUpDue(c)).sort((a, b) => Date.parse(a.nextFollowUp as string) - Date.parse(b.nextFollowUp as string));

/** Aviso en el calendario del móvil (la web no puede mandar notificaciones como la app). */
export function followUpCalendar(c: Client): string {
  const day = (c.nextFollowUp as string).slice(0, 10).replace(/-/g, '');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const name = clientName(c).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mi3D//ES', 'BEGIN:VEVENT',
    `UID:cliente-${c.id}-${day}@mi3d`, `DTSTAMP:${stamp}`, `DTSTART:${day}T100000`, `DTEND:${day}T101500`,
    `SUMMARY:Contactar con ${name}`,
    'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Seguimiento de cliente', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR'
  ].join('\r\n');
}
