import { settings } from '../data';
import { imageEl } from '../files';
import { clientName, clientOf } from '../models';
import { ensureDocNumber } from '../orderops';
import { DOC_TITLES, documentNumber, fmtDate, itemTotal, orderOf, totals, validUntil, type DocKind, type Order } from '../sales';
import { isLoaded, list } from '../store';
import { eur, h, num } from '../ui';

const KINDS: DocKind[] = ['quote', 'deliveryNote', 'proforma'];

/** Presupuesto, albarán o factura proforma: se ve como un folio y se imprime o guarda como PDF desde el navegador. */
export function docView(orderId: string, kindRaw: string): HTMLElement {
  if (!isLoaded()) return h('section', {}, h('p', { class: 'empty' }, 'Cargando…'));
  const kind = KINDS.find((k) => k === kindRaw) ?? 'quote';
  const s = settings();
  const stored = list('order').find((d) => d.id === orderId);
  if (!stored) return h('section', {}, h('p', { class: 'empty' }, 'No encuentro ese pedido.'), h('a', { class: 'btn', href: '#/pedidos' }, 'Volver'));
  const o: Order = orderOf(stored.data as Partial<Order>, s);

  // Albarán y proforma toman su número la primera vez. Al guardarse, la vista se redibuja sola.
  if ((kind === 'deliveryNote' && !o.deliveryNoteNumber) || (kind === 'proforma' && !o.proformaNumber)) {
    void ensureDocNumber(o, kind);
    return h('section', {}, h('p', { class: 'empty' }, 'Preparando documento…'));
  }

  const client = o.clientID ? clientOf(list('client').find((d) => d.id === o.clientID)?.data ?? {}) : undefined;
  const t = totals(o);
  const showPrices = kind !== 'deliveryNote' || o.showPricesOnDeliveryNote;
  const title = DOC_TITLES[kind];
  const number = documentNumber(kind, o, s);

  const logo = typeof s.logoData === 'string' && s.logoData ? imageEl(s.logoData as string, 'doc-logo') : null;
  const studio = h(
    'div',
    { class: 'doc-studio' },
    h('strong', {}, s.studioName || 'Mi estudio'),
    s.ownerName ? h('span', {}, s.ownerName) : null,
    s.taxID ? h('span', {}, `NIF/CIF: ${s.taxID}`) : null,
    s.address ? h('span', { class: 'pre' }, s.address) : null,
    [s.email, s.phone].filter(Boolean).length ? h('span', {}, [s.email, s.phone].filter(Boolean).join(' · ')) : null,
    s.website ? h('span', {}, s.website) : null
  );

  const dates: HTMLElement[] = [h('span', {}, `Fecha: ${fmtDate(kind === 'quote' ? o.quoteDate : new Date().toISOString())}`)];
  if (kind === 'quote') dates.push(h('span', {}, `Válido hasta: ${fmtDate(validUntil(o))}`));
  if (o.dueDate && kind !== 'deliveryNote') dates.push(h('span', {}, `Entrega prevista: ${fmtDate(o.dueDate)}`));
  if (kind === 'deliveryNote' && o.deliveredDate) dates.push(h('span', {}, `Entrega: ${fmtDate(o.deliveredDate)}`));

  const clientBox = h(
    'div',
    { class: 'doc-client' },
    h('small', {}, 'Cliente'),
    h('strong', {}, client ? clientName(client) : 'Sin cliente'),
    client?.company && client.company !== clientName(client) ? h('span', {}, client.company) : null,
    client?.taxID ? h('span', {}, `NIF/CIF: ${client.taxID}`) : null,
    client?.address ? h('span', { class: 'pre' }, client.address) : null,
    client?.email ? h('span', {}, client.email) : null
  );

  const head = ['Uds', 'Concepto'].concat(showPrices ? ['Precio', 'Dto.', 'Importe'] : []);
  const table = h(
    'table',
    { class: 'doc-table' },
    h('thead', {}, h('tr', {}, ...head.map((c, i) => h('th', { class: i === 0 || i > 1 ? 'r' : '' }, c)))),
    h(
      'tbody',
      {},
      ...o.items.map((i) =>
        h(
          'tr',
          {},
          h('td', { class: 'r' }, num(i.quantity, 2).replace(/,00$/, '')),
          h('td', {}, h('strong', {}, i.title || 'Línea'), i.details ? h('div', { class: 'small' }, i.details) : null),
          ...(showPrices
            ? [h('td', { class: 'r' }, eur(i.unitPrice)), h('td', { class: 'r' }, i.discountPercent ? `${num(i.discountPercent, 0)} %` : ''), h('td', { class: 'r' }, eur(itemTotal(i)))]
            : [])
        )
      )
    )
  );

  const line = (text: string, value: number, strong = false) => h('div', { class: strong ? 'doc-line strong' : 'doc-line' }, h('span', {}, text), h('span', {}, eur(value)));
  const totalsBox = showPrices
    ? h(
        'div',
        { class: 'doc-totals' },
        line('Subtotal', t.subtotal),
        t.discount ? line('Descuento', -t.discount) : null,
        ...o.charges.map((c) => line(c.name || 'Cargo', c.amount)),
        o.applyVAT ? line(`Base imponible`, t.taxBase) : null,
        o.applyVAT ? line(`IVA ${num(o.vatPercent, 0)} %`, t.vat) : null,
        line('Total', t.total, true),
        kind !== 'quote' && t.paid ? line('Pagado', t.paid) : null,
        kind !== 'quote' && t.paid ? line('Pendiente', t.pending, true) : null,
        kind === 'quote' && o.depositPercent > 0 ? line(`Señal para empezar (${num(o.depositPercent, 0)} %)`, t.depositAmount) : null
      )
    : null;

  const footerBits: (HTMLElement | null)[] = [
    kind !== 'deliveryNote' && s.paymentInstructions ? h('div', { class: 'doc-block' }, h('strong', {}, 'Forma de pago'), h('span', { class: 'pre' }, s.paymentInstructions)) : null,
    o.notes ? h('div', { class: 'doc-block' }, h('strong', {}, 'Observaciones'), h('span', { class: 'pre' }, o.notes)) : null,
    kind === 'proforma' ? h('div', { class: 'doc-block small' }, 'Documento informativo sin validez como factura fiscal.') : null,
    kind === 'deliveryNote' ? h('div', { class: 'doc-sign' }, h('span', {}, 'Recibí conforme (firma)')) : null,
    s.documentFooter ? h('div', { class: 'doc-foot' }, s.documentFooter) : null
  ];

  return h(
    'section',
    { class: 'doc-page' },
    h(
      'header',
      { class: 'page-head no-print' },
      h('a', { class: 'btn', href: `#/pedidos/${o.id}` }, '‹ Pedido'),
      h('div', { class: 'head-actions' }, h('button', { class: 'btn primary', type: 'button', onclick: () => window.print() }, 'Imprimir / guardar PDF'))
    ),
    h(
      'div',
      { class: 'no-print tabs-doc' },
      ...KINDS.map((k) => h('a', { class: k === kind ? 'chip active' : 'chip', href: `#/pedidos/${o.id}/${k}` }, DOC_TITLES[k]))
    ),
    h(
      'article',
      { class: 'doc' },
      h('div', { class: 'doc-top' }, h('div', { class: 'doc-brand' }, logo, studio), h('div', { class: 'doc-meta' }, h('h2', {}, title), h('strong', {}, number), ...dates)),
      clientBox,
      o.title ? h('p', { class: 'doc-title' }, o.title) : null,
      table,
      totalsBox,
      ...footerBits
    )
  );
}
