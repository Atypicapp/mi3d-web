import { settings } from '../data';
import { clientName, clientOf, label, nowIso, uuid, type Client } from '../models';
import { saveOrder } from '../orderops';
import { depositMissing, needsDeposit, paymentRequestText, pendingOrders, sinceDate, waitingDeposit } from '../payments';
import { logMessage } from '../messages';
import { ORDER_STATUSES, PAYMENT_KINDS, PAYMENT_METHODS, documentNumber, fmtDate, orderOf, totals, type Order } from '../sales';
import { list } from '../store';
import { toast } from '../toast';
import { eur, h, toNum } from '../ui';
import { sendButtons } from './messages';

/** Pantalla de cobros: señales, pendientes y últimos pagos. */
export function collectionsView(): HTMLElement {
  const root = h('section', { 'data-editor': '1' });
  let open: { id: string; mode: 'pay' | 'ask' } | null = null;

  const paint = () => {
    const s = settings();
    const clients = list('client').map((d) => clientOf(d.data));
    const orders = list('order').map((d) => orderOf(d.data as Partial<Order>, s));
    const clientFor = (o: Order): Client | null => clients.find((c) => c.id === o.clientID) ?? null;
    const title = (o: Order) => {
      const c = clientFor(o);
      return [documentNumber('quote', o, s), c ? clientName(c) : o.title].filter(Boolean).join(' · ');
    };
    const pending = pendingOrders(orders);
    const deposits = waitingDeposit(orders);
    const recent = orders.flatMap((o) => o.payments.map((p) => ({ o, p }))).sort((a, b) => b.p.date.localeCompare(a.p.date));
    const month = new Date().toISOString().slice(0, 7);
    const collected = recent.filter((r) => r.p.date.slice(0, 7) === month).reduce((a, r) => a + r.p.amount, 0);

    const payForm = (o: Order, amount: number): HTMLElement => {
      const money = h('input', { type: 'text', inputmode: 'decimal', value: String(Math.round(amount * 100) / 100) });
      const method = h('select', {}, ...PAYMENT_METHODS.map((m) => h('option', { value: m.value }, m.label)));
      method.value = 'bizum';
      const kind = h('select', {}, ...PAYMENT_KINDS.map((k) => h('option', { value: k.value }, k.label)));
      kind.value = needsDeposit(o) ? 'deposit' : amount >= totals(o).pending - 0.005 ? 'final' : 'partial';
      const date = h('input', { type: 'date', value: new Date().toISOString().slice(0, 10) });
      const field = (t: string, el: HTMLElement) => h('label', { class: 'field' }, h('span', { class: 'field-label' }, t), el);
      return h('div', { class: 'card form' },
        field('Importe (€)', money), field('Forma de pago', method), field('Tipo', kind), field('Fecha', date),
        h('button', { class: 'btn primary block', type: 'button', onclick: async () => {
          const value = toNum(money.value);
          if (value <= 0) return toast('Escribe un importe.', 'error');
          const when = date.value ? `${date.value}T12:00:00Z` : nowIso();
          await saveOrder({ ...o, payments: [...o.payments, { id: uuid(), date: when, amount: value, method: method.value, kind: kind.value, note: '' }] });
          open = null;
          toast('Pago registrado.');
          paint();
        } }, 'Guardar pago'));
    };

    const askForm = (o: Order): HTMLElement => {
      const area = h('textarea', { rows: 8 });
      area.value = paymentRequestText(o, clientFor(o));
      return h('div', { class: 'card form' },
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Mensaje'), area,
          s.paymentInstructions ? null : h('small', { class: 'muted' }, 'Escribe «Cómo pagar» en Ajustes del estudio y saldrá aquí solo.')),
        ...sendButtons({
          text: () => area.value,
          client: () => clientFor(o),
          subject: () => 'Pago de tu pedido',
          after: async () => {
            const c = clientFor(o);
            if (c) await logMessage(c, `Pedido el pago: ${title(o)}`);
          }
        }));
    };

    const row = (o: Order, amount: number, subtitle: string): HTMLElement => {
      const key = `${o.id}|${subtitle}`;
      const toggle = (mode: 'pay' | 'ask') => {
        open = open?.id === key && open.mode === mode ? null : { id: key, mode };
        paint();
      };
      return h('div', { class: 'subcard' },
        h('a', { class: 'line', href: `#/pedidos/${o.id}` }, h('strong', {}, title(o)), h('strong', {}, eur(amount))),
        h('small', { class: 'muted' }, subtitle),
        h('div', { class: 'two' },
          h('button', { class: 'btn small', type: 'button', onclick: () => toggle('pay') }, 'Cobrado'),
          h('button', { class: 'btn small', type: 'button', onclick: () => toggle('ask') }, needsDeposit(o) ? 'Pedir la señal' : 'Pedir el pago')),
        open?.id === key ? (open.mode === 'pay' ? payForm(o, amount) : askForm(o)) : h('span', {}));
    };

    const days = (iso: string) => Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 86400000));
    root.replaceChildren(...[
      h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas' }, '‹ Más'), h('h1', {}, 'Cobros')),
      h('div', { class: 'card' },
        h('div', { class: 'line' }, h('span', {}, 'Pendiente', h('small', {}, 'Lo que falta por pagar de pedidos aceptados, impresos o entregados')), h('strong', { class: 'warn' }, eur(pending.reduce((a, o) => a + totals(o).pending, 0)))),
        h('div', { class: 'line' }, h('span', {}, 'Cobrado este mes', h('small', {}, 'Pagos y señales registrados desde el día 1')), h('strong', { class: 'ok' }, eur(collected)))),
      deposits.length ? h('h3', {}, 'Esperando la señal') : null,
      deposits.length ? h('div', { class: 'stack' }, ...deposits.map((o) => row(o, depositMissing(o), `Señal del ${Math.round(o.depositPercent)} %`))) : null,
      h('h3', {}, 'Pendiente de cobro'),
      pending.length
        ? h('div', { class: 'stack' }, ...pending.map((o) => {
            const n = days(sinceDate(o));
            return row(o, totals(o).pending, `${label(ORDER_STATUSES, o.status)} · hace ${n} ${n === 1 ? 'día' : 'días'}`);
          }))
        : h('p', { class: 'empty' }, 'Todo cobrado.'),
      recent.length ? h('h3', {}, 'Últimos cobros') : null,
      recent.length
        ? h('div', { class: 'list' }, ...recent.slice(0, 15).map(({ o, p }) =>
            h('a', { class: 'row', href: `#/pedidos/${o.id}` },
              h('span', { class: 'row-main' }, h('strong', {}, title(o)), h('small', {}, `${label(PAYMENT_KINDS, p.kind)} · ${label(PAYMENT_METHODS, p.method)} · ${fmtDate(p.date)}`)),
              h('span', { class: 'row-side' }, h('strong', {}, eur(p.amount))))))
        : null
    ].filter((x): x is HTMLElement => x !== null));
  };
  paint();
  return root;
}
