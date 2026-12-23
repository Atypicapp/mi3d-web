import { removeWithUndo } from '../undo';
import { catalogue, settings } from '../data';
import { sendButtons, sendToClientCard } from './messages';
import { mediaGallery } from './gallery';
import { fileBlob } from '../files';
import { logMessage } from '../messages';
import { CARRIERS, finishedMessage, paymentCalendar, paymentRequestText, shippingMessage, trackingLink } from '../payments';
import { newPost, savePost } from '../social';
import { toast } from '../toast';
import { compute, productCost } from '../engine';
import { clientName, clientOf, label, nowIso, uuid } from '../models';
import { applyInvOps, changeStatus, saveOrder, type InvOps } from '../orderops';
import { estimatedPrintDate } from '../queue';
import { DISCOUNT_KINDS, DOC_TITLES, NEXT_STATUS, ORDER_STATUSES, PAYMENT_KINDS, PAYMENT_METHODS, PRIORITIES, documentNumber, fmtDate, isOpenStatus, itemTotal, newItem, newOrder, orderOf, productName, productOf, totals, volumeGroupOf, allParts, type DocKind, type Order, type OrderCharge, type OrderItem, type Payment, isExpiredQuote, validUntil } from '../sales';
import { sortableTable, viewSwitch, type TableSort } from './table';
import { expiredBadge, priorityBadge, statusBadge } from './status';
import { effectiveUnitPrice } from '../promos';
import { isLoaded, list } from '../store';
import { eur, h, norm, num, toNum } from '../ui';
import { codesIn, generatorBase, generatorUrl, projectOf } from '../generator';
import { filesOf, openOrderFile, removeOrderFile, type OrderFile } from '../orderfiles';
import { size } from '../uso';

const statusLabel = (s: string) => label(ORDER_STATUSES, s);

// ---------------------------------------------------------------------------------------------
// Lista
// ---------------------------------------------------------------------------------------------

export function ordersView(): HTMLElement {
  const s = settings();
  const clients = list('client').map((d) => clientOf(d.data));
  const all = list('order').map((d) => orderOf(d.data as Partial<Order>, s));
  const state = { q: '', filter: 'open' };
  const body = h('div', { class: 'list' });
  const chips = h('div', { class: 'chips' });

  const sort: TableSort = { col: 0, desc: true };
  const mode = viewSwitch('pedidos', () => paint());

  const filters = [{ value: 'open', label: 'Abiertos' }, ...ORDER_STATUSES, { value: 'all', label: 'Todos' }];

  const paint = () => {
    chips.replaceChildren(
      ...filters.map((f) =>
        h('button', { class: state.filter === f.value ? 'chip active' : 'chip', type: 'button', onclick: () => { state.filter = f.value; paint(); } }, f.label)
      )
    );
    const q = norm(state.q);
    let items = all.filter((o) => (state.filter === 'all' ? true : state.filter === 'open' ? isOpenStatus(o.status) : o.status === state.filter));
    const cname = (o: Order): string => { const c = clients.find((x) => x.id === o.clientID); return c ? clientName(c) : ''; };
    if (q) items = items.filter((o) => norm(`${o.title} ${cname(o)} ${documentNumber('quote', o, s)} ${o.folder}`).includes(q));
    const rank = (o: Order) => PRIORITIES.find((p) => p.value === o.priority)?.rank ?? 2;
    items.sort((a, b) => {
      if (isOpenStatus(a.status) && isOpenStatus(b.status)) {
        if (rank(a) !== rank(b)) return rank(a) - rank(b);
        if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
      }
      return b.number - a.number;
    });
    body.replaceChildren();
    if (!items.length) {
      body.append(h('p', { class: 'empty' }, all.length ? 'No hay pedidos con ese filtro.' : 'Aún no hay pedidos. Pulsa «Nuevo» para crear el primero.'));
      return;
    }
    body.classList.toggle('as-table', mode.table());
    if (mode.table()) {
      body.append(sortableTable<Order>([
        { title: 'Número', cell: (o) => documentNumber('quote', o, s), value: (o) => o.number },
        { title: 'Título', cell: (o) => o.title, value: (o) => o.title },
        { title: 'Cliente', cell: (o) => cname(o), value: (o) => cname(o) },
        { title: 'Estado', cell: (o) => h('span', { class: 'row-tags' }, statusBadge(o.status), expiredBadge(o)), value: (o) => statusLabel(o.status) },
        { title: 'Entrega', cell: (o) => (o.dueDate ? fmtDate(o.dueDate) : ''), value: (o) => o.dueDate ?? '' },
        { title: 'Total', num: true, cell: (o) => eur(totals(o).total), value: (o) => totals(o).total },
        { title: 'Pendiente', num: true, cell: (o) => (o.status === 'cancelled' ? '' : eur(totals(o).pending)), value: (o) => (o.status === 'cancelled' ? 0 : totals(o).pending) }
      ], items, sort, (o) => (location.hash = `#/pedidos/${o.id}`), paint));
      return;
    }
    for (const o of items) {
      const t = totals(o);
      body.append(
        h(
          'a',
          { class: 'row', href: `#/pedidos/${o.id}` },
          h(
            'span',
            { class: 'row-main' },
            h('strong', {}, `${documentNumber('quote', o, s)} · ${o.title || cname(o)}`),
            h('small', {}, [cname(o), o.dueDate ? `entrega ${fmtDate(o.dueDate)}` : ''].filter(Boolean).join(' · ')),
            h('span', { class: 'row-tags' }, statusBadge(o.status), expiredBadge(o), priorityBadge(o))
          ),
          h('span', { class: 'row-side' }, h('strong', {}, eur(t.total)), t.pending > 0.004 && o.status !== 'cancelled' ? h('small', { class: 'warn' }, `Pendiente ${eur(t.pending)}`) : t.fullyPaid ? h('small', { class: 'ok' }, 'Pagado') : null)
        )
      );
    }
  };

  const search = h('input', {
    type: 'search',
    class: 'search',
    placeholder: 'Buscar…',
    oninput: (e: Event) => {
      state.q = (e.target as HTMLInputElement).value;
      paint();
    }
  });
  paint();
  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('h1', {}, 'Pedidos'), h('div', { class: 'head-actions' }, mode.el, h('a', { class: 'btn', href: '#/pedidos/mensaje' }, 'Desde mensaje'), h('a', { class: 'btn primary', href: '#/pedidos/nuevo' }, 'Nuevo'))),
    h('div', { class: 'toolbar' }, search),
    chips,
    body
  );
}

// ---------------------------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------------------------

const dateToIso = (v: string): string | null => (v ? new Date(`${v}T12:00:00Z`).toISOString().replace(/\.\d{3}Z$/, 'Z') : null);
const isoToDate = (iso?: string | null): string => (iso ? iso.slice(0, 10) : '');

export function orderEditorView(id: string): HTMLElement {
  if (!isLoaded()) return h('section', {}, h('p', { class: 'empty' }, 'Cargando…'));
  const cat = catalogue();
  const s = cat.settings;
  const stored = id === 'nuevo' ? undefined : list('order').find((d) => d.id === id);
  if (id !== 'nuevo' && !stored) {
    return h('section', {}, h('p', { class: 'empty' }, 'No encuentro ese pedido.'), h('a', { class: 'btn', href: '#/pedidos' }, 'Volver'));
  }
  const o: Order = stored ? structuredClone(orderOf(stored.data as Partial<Order>, s)) : newOrder(s);
  const products = list('product').map((d) => productOf(d.data));
  const clients = list('client').map((d) => clientOf(d.data)).filter((c) => !c.archived || c.id === o.clientID);

  const ops: InvOps = {};
  const result = h('div', { class: 'card' });
  const paintResult = () => {
    const t = totals(o);
    const line = (text: string, value: number, cls = 'line') => h('div', { class: cls }, h('span', {}, text), h(cls === 'line total' ? 'strong' : 'span', {}, eur(value)));
    const rows: HTMLElement[] = [line('Subtotal', t.subtotal)];
    if (t.discount) rows.push(line('Descuento', -t.discount));
    for (const c of o.charges) rows.push(line(c.name || 'Cargo', c.amount));
    if (o.applyVAT) rows.push(line(`IVA (${num(o.vatPercent, 0)} %)`, t.vat));
    rows.push(line('Total', t.total, 'line total'));
    if (t.paid) rows.push(line('Pagado', t.paid));
    rows.push(line('Pendiente', t.pending));
    if (o.depositPercent > 0) rows.push(h('div', { class: 'line' }, h('span', {}, `Señal ${num(o.depositPercent, 0)} %`), h('span', { class: t.depositPaid ? 'ok' : 'warn' }, `${eur(t.depositAmount)} · ${t.depositPaid ? 'cobrada' : 'pendiente'}`)));
    if (o.status === 'quote' && o.items.length) {
      const est = estimatedPrintDate(o);
      if (est) rows.push(h('div', { class: 'line' }, h('span', {}, 'Podría estar impreso el'), h('span', {}, fmtDate(est.toISOString()))));
    }
    rows.push(h('div', { class: 'line' }, h('span', {}, 'Beneficio estimado (interno)'), h('span', {}, `${eur(t.profit)}`)));
    result.replaceChildren(...rows);
  };

  // -- Campos básicos ------------------------------------------------------------------------
  const text = (t: string, get: () => string, set: (v: string) => void, type = 'text'): HTMLElement =>
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, t), h('input', { type, value: get(), oninput: (e: Event) => set((e.target as HTMLInputElement).value) }));
  const numf = (t: string, suffix: string, get: () => number, set: (n: number) => void, after?: () => void): HTMLElement =>
    h(
      'label',
      { class: 'field' },
      h('span', { class: 'field-label' }, `${t} (${suffix})`),
      h('input', {
        type: 'text',
        inputmode: 'decimal',
        value: String(get()),
        oninput: (e: Event) => {
          set(toNum((e.target as HTMLInputElement).value));
          paintResult();
          after?.();
        }
      })
    );
  const select = (t: string, opts: { value: string; label: string }[], get: () => string, set: (v: string) => void, after?: () => void): HTMLElement => {
    const el = h(
      'select',
      { onchange: (e: Event) => { set((e.target as HTMLSelectElement).value); paintResult(); after?.(); } },
      ...opts.map((x) => h('option', { value: x.value }, x.label))
    );
    el.value = get();
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, t), el);
  };
  const check = (t: string, get: () => boolean, set: (v: boolean) => void): HTMLElement =>
    h('label', { class: 'field check' }, h('input', { type: 'checkbox', checked: get(), onchange: (e: Event) => { set((e.target as HTMLInputElement).checked); paintResult(); } }), h('span', {}, t));
  const dateField = (t: string, get: () => string | null | undefined, set: (v: string | null) => void): HTMLElement =>
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, t), h('input', { type: 'date', value: isoToDate(get()), oninput: (e: Event) => set(dateToIso((e.target as HTMLInputElement).value)) }));

  // -- Líneas --------------------------------------------------------------------------------
  const vatDivisor = () => 1 + (o.applyVAT ? o.vatPercent : s.vatPercent) / 100;

  /** Precio por tramos: las cantidades de productos del mismo grupo se suman. */
  const reprice = () => {
    const groupQty = new Map<string, number>();
    const keyOf = (i: OrderItem) => {
      const p = products.find((x) => x.id === i.productID);
      return p ? volumeGroupOf(p) || p.id : '';
    };
    for (const i of o.items) if (i.kind === 'product' && i.productID) groupQty.set(keyOf(i), (groupQty.get(keyOf(i)) ?? 0) + i.quantity);
    for (const i of o.items) {
      if (i.kind !== 'product' || !i.productID) continue;
      const p = products.find((x) => x.id === i.productID);
      if (p) i.unitPrice = Math.round((effectiveUnitPrice(p, groupQty.get(keyOf(i)) ?? i.quantity) / vatDivisor()) * 10000) / 10000;
    }
  };

  const itemsBox = h('div', { class: 'stack' });
  const paintItems = () => {
    itemsBox.replaceChildren();
    o.items.forEach((it, i) => {
      itemsBox.append(
        h(
          'div',
          { class: 'subcard' },
          h(
            'div',
            { class: 'subcard-head' },
            h('strong', {}, it.title || `Línea ${i + 1}`),
            h('span', { class: 'muted' }, eur(itemTotal(it))),
            h('button', { class: 'btn small danger', type: 'button', onclick: () => { o.items.splice(i, 1); reprice(); paintItems(); paintResult(); } }, 'Quitar')
          ),
          text('Concepto', () => it.title, (v) => (it.title = v)),
          text('Detalles', () => it.details, (v) => (it.details = v)),
          h(
            'div',
            { class: 'two' },
            numf('Cantidad', 'uds', () => it.quantity, (n) => (it.quantity = n), () => { reprice(); paintItems(); }),
            numf('Precio ud', '€ sin IVA', () => it.unitPrice, (n) => (it.unitPrice = n))
          ),
          h(
            'div',
            { class: 'two' },
            numf('Descuento', '%', () => it.discountPercent, (n) => (it.discountPercent = n)),
            numf('Coste ud (interno)', '€', () => it.unitCost, (n) => (it.unitCost = n))
          ),
          check('Sale del stock (ya está hecho)', () => it.fromStock, (v) => (it.fromStock = v))
        )
      );
    });
    const options = [{ value: '', label: 'Añadir desde…' }]
      .concat(products.filter((p) => !p.archived).sort((a, b) => productName(a).localeCompare(productName(b), 'es')).map((p) => ({ value: `p:${p.id}`, label: `📦 ${productName(p)}${p.variant ? ' · ' + p.variant : ''}` })))
      .concat(cat.jobs.sort((a, b) => a.name.localeCompare(b.name, 'es')).map((j) => ({ value: `j:${j.id}`, label: `🧮 ${j.name || 'Cálculo'}` })));
    const picker = h('select', {}, ...options.map((x) => h('option', { value: x.value }, x.label)));
    picker.addEventListener('change', () => {
      const v = picker.value;
      if (!v) return;
      const [kind, ref] = [v[0], v.slice(2)];
      if (kind === 'p') {
        const p = products.find((x) => x.id === ref)!;
        const it = newItem('product');
        it.productID = p.id;
        it.title = [productName(p), p.variant].filter(Boolean).join(' · ');
        it.unitCost = productCost(allParts(p), cat);
        it.fromStock = p.stock > 0;
        o.items.push(it);
        reprice();
      } else {
        const j = cat.jobs.find((x) => x.id === ref)!;
        const b = compute(j, cat);
        const it = newItem('job');
        it.jobID = j.id;
        it.title = j.name;
        it.unitPrice = Math.round(b.netPerPiece * 10000) / 10000;
        it.unitCost = Math.round(b.costPerPiece * 10000) / 10000;
        o.items.push(it);
      }
      paintItems();
      paintResult();
    });
    itemsBox.append(
      h('label', { class: 'field' }, picker),
      h('button', { class: 'btn block', type: 'button', onclick: () => { o.items.push(newItem('custom')); paintItems(); } }, 'Añadir línea libre')
    );
  };

  // -- Cargos y pagos ------------------------------------------------------------------------
  const chargesBox = h('div', { class: 'stack' });
  const paintCharges = () => {
    chargesBox.replaceChildren();
    o.charges.forEach((c: OrderCharge, i: number) =>
      chargesBox.append(
        h(
          'div',
          { class: 'subcard' },
          text('Concepto (envío, urgencia…)', () => c.name, (v) => (c.name = v)),
          numf('Importe', '€', () => c.amount, (n) => (c.amount = n)),
          check('Lleva IVA', () => c.taxable, (v) => (c.taxable = v)),
          h('button', { class: 'btn small danger', type: 'button', onclick: () => { o.charges.splice(i, 1); paintCharges(); paintResult(); } }, 'Quitar')
        )
      )
    );
    chargesBox.append(h('button', { class: 'btn block', type: 'button', onclick: () => { o.charges.push({ id: uuid(), name: '', amount: 0, taxable: true }); paintCharges(); } }, 'Añadir cargo'));
  };

  const paymentsBox = h('div', { class: 'stack' });
  const paintPayments = () => {
    paymentsBox.replaceChildren();
    o.payments.forEach((p: Payment, i: number) =>
      paymentsBox.append(
        h(
          'div',
          { class: 'subcard' },
          h('div', { class: 'two' }, dateField('Fecha', () => p.date, (v) => (p.date = v ?? nowIso())), numf('Importe', '€', () => p.amount, (n) => (p.amount = n))),
          h('div', { class: 'two' }, select('Método', PAYMENT_METHODS, () => p.method, (v) => (p.method = v)), select('Tipo', PAYMENT_KINDS, () => p.kind, (v) => (p.kind = v))),
          text('Nota', () => p.note, (v) => (p.note = v)),
          h('button', { class: 'btn small danger', type: 'button', onclick: () => { o.payments.splice(i, 1); paintPayments(); paintResult(); } }, 'Quitar')
        )
      )
    );
    paymentsBox.append(
      h(
        'button',
        {
          class: 'btn block',
          type: 'button',
          onclick: () => {
            const t = totals(o);
            const amount = o.payments.length === 0 && o.depositPercent > 0 ? t.depositAmount : Math.round(t.pending * 100) / 100;
            o.payments.push({ id: uuid(), date: nowIso(), amount, method: 'bizum', kind: o.payments.length === 0 && o.depositPercent > 0 ? 'deposit' : 'final', note: '' });
            paintPayments();
            paintResult();
          }
        },
        'Registrar pago'
      )
    );
  };

  paintItems();
  paintCharges();
  paintPayments();
  paintResult();

  // -- Acciones ------------------------------------------------------------------------------
  const persist = async (goBack = true) => {
    await saveOrder(o);
    await applyInvOps(o, ops);
    if (goBack) location.hash = '#/pedidos';
  };
  const actions: HTMLElement[] = [h('button', { class: 'btn primary', type: 'button', onclick: () => void persist() }, 'Guardar')];
  const next = NEXT_STATUS[o.status];
  const statusButtons: HTMLElement[] = [];
  if (next) {
    statusButtons.push(h('button', { class: 'btn block', type: 'button', onclick: async () => { changeStatus(o, next.to, ops); await persist(); } }, next.label));
  }
  if (stored && o.status !== 'cancelled' && o.status !== 'delivered') {
    statusButtons.push(h('button', { class: 'btn block danger', type: 'button', onclick: async () => { if (confirm('¿Cancelar este pedido?')) { changeStatus(o, 'cancelled', ops); await persist(); } } }, 'Cancelar pedido'));
  }

  if (stored && o.status === 'cancelled') {
    statusButtons.push(h('button', { class: 'btn block', type: 'button', onclick: async () => { changeStatus(o, 'quote', ops); o.cancelledDate = null; await persist(); } }, 'Reabrir como presupuesto'));
  }
  if (stored && isExpiredQuote(o)) statusButtons.unshift(h('p', { class: 'warn' }, `Presupuesto caducado el ${fmtDate(validUntil(o))}. Si lo aceptan igual, márcalo como aceptado.`));

  const docLinks: HTMLElement[] = [];
  if (stored) {
    for (const k of ['quote', 'deliveryNote', 'proforma'] as DocKind[]) {
      docLinks.push(h('a', { class: 'btn block', href: `#/pedidos/${o.id}/${k}` }, `${DOC_TITLES[k]} (ver e imprimir)`));
    }
    actions.push(
      h('button', { class: 'btn', type: 'button', onclick: async () => {
        const copy: Order = { ...structuredClone(o), id: uuid(), number: 0, deliveryNoteNumber: null, proformaNumber: null, status: 'quote', quoteDate: nowIso(), acceptedDate: null, printedDate: null, deliveredDate: null, cancelledDate: null, payments: [], shippedDate: null, paymentReminder: null, finishedPhotos: [], generatedFiles: [], carrier: '', trackingNumber: '', trackingURL: '', title: `${o.title} (copia)`, createdAt: nowIso() };
        await saveOrder(copy);
        location.hash = `#/pedidos/${copy.id}`;
      } }, 'Duplicar'),
      h('button', { class: 'btn danger', type: 'button', onclick: async () => { if (confirm('¿Borrar este pedido?')) { await removeWithUndo(o.id, 'Pedido borrado'); location.hash = '#/pedidos'; } } }, 'Borrar')
    );
  }

  const clientOptions = [{ value: '', label: '— Sin cliente —' }].concat(clients.sort((a, b) => clientName(a).localeCompare(clientName(b), 'es')).map((c) => ({ value: c.id, label: clientName(c) })));

  const filesBox = h('div', { class: 'card' });
  /** Se guarda antes el pedido, para no perder lo que se haya escrito, y se vuelve a él desde el generador. */
  const openGenerator = async () => {
    await persist(false);
    location.hash = `#/mas/generador/${o.id}`;
  };
  const fileRow = (f: OrderFile): HTMLElement =>
    h('div', { class: 'line' }, h('span', {}, f.name, h('small', {}, `${size(f.size)} · ${fmtDate(f.date)}`)),
      h('span', { class: 'file-acts' },
        h('button', { class: 'btn small', type: 'button', onclick: () => void openOrderFile(f).catch((e) => toast((e as Error).message, 'error')) }, 'Abrir'),
        h('button', { class: 'btn small danger', type: 'button', onclick: async () => {
          if (!confirm(`¿Borrar «${f.name}»? No se puede deshacer.`)) return;
          o.generatedFiles = await removeOrderFile(o.id, f);
          paintFiles();
        } }, 'Borrar')));
  const paintFiles = () => {
    const saved = filesOf(o).map(fileRow);
    const text = [...o.items.map((i) => i.details), o.notes, o.internalNotes].join('\n');
    const codes = codesIn(text);
    const base = generatorBase();
    if (!codes.length) {
      filesBox.replaceChildren(...saved, h('p', { class: 'muted' }, 'Este pedido no trae códigos de personalización. Los pedidos de la web con productos personalizables los incluyen en cada línea.'),
        h('button', { class: 'btn block', type: 'button', onclick: () => void openGenerator() }, 'Guardar y abrir el generador'));
      return;
    }
    const projects = [...new Set(codes.map(projectOf))];
    filesBox.replaceChildren(
      ...saved,
      h('p', {}, `${codes.length} código(s) · proyecto${projects.length > 1 ? 's' : ''}: ${projects.join(', ')}`),
      h('button', { class: 'btn primary block', type: 'button', onclick: () => void openGenerator() }, 'Guardar y generar aquí'),
      ...(base ? [h('a', { class: 'btn block', href: generatorUrl(base, codes), target: '_blank', rel: 'noopener' }, 'Abrir en la web del generador')] : []),
      h('button', { class: 'btn block', type: 'button', onclick: async () => {
        try { await navigator.clipboard.writeText(codes.join('\n')); alert('Códigos copiados.'); } catch { prompt('Copia los códigos:', codes.join('\n')); }
      } }, 'Copiar los códigos')
    );
  };
  paintFiles();

  // -- Cobros y envío ------------------------------------------------------------------------
  const clientNow = () => clients.find((c) => c.id === o.clientID) ?? null;
  const messageBox = h('div', {});
  const askBox = h('div', {});
  const compose = (box: HTMLElement, initial: string, subject: string, logText: string, extra: HTMLElement[] = []) => {
    const area = h('textarea', { rows: 8 });
    area.value = initial;
    box.replaceChildren(h('div', { class: 'card form' },
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Mensaje'), area),
      ...extra.map((b) => { b.addEventListener('click', () => void sharePhotos(area.value)); return b; }),
      ...sendButtons({ text: () => area.value, client: clientNow, subject: () => subject, after: async () => { const c = clientNow(); if (c) await logMessage(c, logText); } })));
  };

  const askButton = h('button', { class: 'btn block', type: 'button', onclick: () => {
    if (totals(o).pending < 0.005) return toast('No queda nada pendiente de cobro.');
    compose(askBox, paymentRequestText(o, clientNow()), 'Pago de tu pedido', `Pedido el pago: ${o.title}`.trim());
  } }, 'Pedir el pago o la señal al cliente');
  const calendarButton = h('button', { class: 'btn block', type: 'button', onclick: () => {
    if (!o.paymentReminder) return toast('Elige antes el día del recordatorio.', 'error');
    const url = URL.createObjectURL(new Blob([paymentCalendar(o, o.title || documentNumber('quote', o, s))], { type: 'text/calendar' }));
    h('a', { href: url, download: 'recordatorio-cobro.ics' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  } }, 'Añadir aviso al calendario');

  const trackBox = h('div', {});
  const paintTracking = () => {
    const url = trackingLink(o);
    trackBox.replaceChildren(...(url ? [h('a', { class: 'btn block', href: url, target: '_blank', rel: 'noopener' }, 'Ver seguimiento')] : []));
  };
  const carrierOptions = [{ value: '', label: 'Sin indicar' }, ...CARRIERS];
  if (o.carrier && !CARRIERS.some((c) => c.value === o.carrier)) carrierOptions.push({ value: o.carrier, label: o.carrier });
  const shippedInput = h('input', { type: 'date', value: isoToDate(o.shippedDate), oninput: (e: Event) => (o.shippedDate = dateToIso((e.target as HTMLInputElement).value)) });
  const shippingCard = h('div', { class: 'card form' },
    select('Transportista', carrierOptions, () => o.carrier, (v) => (o.carrier = v), paintTracking),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Nº de seguimiento'), h('input', { type: 'text', autocapitalize: 'characters', value: o.trackingNumber, oninput: (e: Event) => { o.trackingNumber = (e.target as HTMLInputElement).value; paintTracking(); } })),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Enlace de seguimiento (opcional)'), h('input', { type: 'url', value: o.trackingURL, oninput: (e: Event) => { o.trackingURL = (e.target as HTMLInputElement).value; paintTracking(); } })),
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Enviado el'), shippedInput),
    h('p', { class: 'muted' }, 'Con Correos, UPS y DHL el enlace se crea solo con el número.'),
    trackBox,
    h('button', { class: 'btn block', type: 'button', onclick: () => {
      if (!o.carrier) return toast('Elige antes el transportista.', 'error');
      if (!o.shippedDate) { o.shippedDate = nowIso(); shippedInput.value = isoToDate(o.shippedDate); toast('Fecha de envío puesta. Pulsa «Guardar».'); }
      compose(messageBox, shippingMessage(o, clientNow()), 'Tu pedido', `Aviso de envío: ${o.title}`.trim());
    } }, 'Avisar al cliente'));
  paintTracking();

  // -- Fotos del pedido terminado ------------------------------------------------------------
  let shareFiles: File[] = [];
  const sharePhotos = async (text: string) => {
    try {
      await navigator.share({ text, files: shareFiles });
      const c = clientNow();
      if (c) await logMessage(c, `Fotos enviadas: ${o.title}`.trim());
    } catch { /* cancelado */ }
  };
  const gallery = mediaGallery({
    folder: `orders/${o.id}`,
    get: () => o.finishedPhotos ?? [],
    set: (m) => (o.finishedPhotos = m),
    main: () => null,
    setMain: () => undefined,
    plain: true
  });
  const photosBox = h('div', {});
  const sendPhotos = h('button', { class: 'btn block', type: 'button', onclick: async () => {
    const photos = (o.finishedPhotos ?? []).filter((m) => !m.isVideo);
    if (!photos.length) return toast('Añade antes alguna foto.', 'error');
    sendPhotos.disabled = true;
    // Los archivos se preparan antes: compartir tiene que ocurrir dentro del toque.
    const blobs = await Promise.all(photos.map((m) => fileBlob(m.fileName)));
    shareFiles = blobs.flatMap((b, i) => (b ? [new File([b], `pedido-${i + 1}.jpg`, { type: 'image/jpeg' })] : []));
    sendPhotos.disabled = false;
    const canShare = typeof navigator.share === 'function' && navigator.canShare?.({ files: shareFiles });
    compose(photosBox, finishedMessage(o, clientNow()), 'Tu pedido terminado', `Fotos enviadas: ${o.title}`.trim(),
      canShare ? [h('button', { class: 'btn primary block', type: 'button' }, 'Compartir fotos y mensaje')] : []);
  } }, 'Mandar las fotos al cliente');
  const postButton = h('button', { class: 'btn block', type: 'button', onclick: async () => {
    const line = o.items.find((i) => i.productID || i.jobID);
    const photos = o.finishedPhotos ?? [];
    if (!photos.length || !line) return toast('Hacen falta fotos y una línea con producto o cálculo.', 'error');
    const post = { ...newPost(), title: o.title, productID: line.productID ?? null, jobID: line.jobID ?? null, media: structuredClone(photos) };
    await savePost(post);
    await saveOrder(o);
    location.hash = `#/mas/publicaciones/${post.id}`;
  } }, 'Crear publicación con estas fotos');

  return h(
    'section',
    { 'data-editor': '1' },
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/pedidos' }, '‹ Pedidos'), h('div', { class: 'head-actions' }, ...actions)),
    h('h1', { class: 'solo' }, stored ? `${documentNumber('quote', o, s)}${o.title ? ' · ' + o.title : ''}` : 'Nuevo pedido'),
    h(
      'div',
      { class: 'card form' },
      text('Título', () => o.title, (v) => (o.title = v)),
      select('Cliente', clientOptions, () => o.clientID ?? '', (v) => (o.clientID = v || null)),
      select('Estado', ORDER_STATUSES, () => o.status, (v) => changeStatus(o, v, ops)),
      h('div', { class: 'two' }, select('Prioridad', PRIORITIES, () => o.priority, (v) => (o.priority = v)), text('Carpeta', () => o.folder, (v) => (o.folder = v))),
      h('div', { class: 'two' }, dateField('Fecha del presupuesto', () => o.quoteDate, (v) => (o.quoteDate = v ?? nowIso())), dateField('Entrega prevista', () => o.dueDate, (v) => (o.dueDate = v))),
      numf('Validez del presupuesto', 'días', () => o.validityDays, (n) => (o.validityDays = Math.round(n)))
    ),
    ...statusButtons,
    h('h3', {}, 'Líneas'),
    itemsBox,
    h('h3', {}, 'Descuento e IVA'),
    h(
      'div',
      { class: 'card form' },
      select('Descuento', DISCOUNT_KINDS, () => o.discountKind, (v) => (o.discountKind = v)),
      numf('Valor del descuento', o.discountKind === 'amount' ? '€' : '%', () => o.discountValue, (n) => (o.discountValue = n)),
      check('Aplicar IVA', () => o.applyVAT, (v) => (o.applyVAT = v)),
      numf('IVA', '%', () => o.vatPercent, (n) => (o.vatPercent = n)),
      numf('Señal', '%', () => o.depositPercent, (n) => (o.depositPercent = n))
    ),
    h('h3', {}, 'Cargos adicionales'),
    chargesBox,
    h('h3', {}, 'Total'),
    result,
    h('h3', {}, 'Pagos'),
    paymentsBox,
    h('div', { class: 'card form' }, dateField('Recordarme cobrar el', () => o.paymentReminder, (v) => (o.paymentReminder = v)), calendarButton, askButton),
    askBox,
    h('h3', {}, 'Envío y seguimiento'),
    shippingCard,
    messageBox,
    h('h3', {}, 'Fotos del pedido terminado'),
    gallery,
    sendPhotos,
    postButton,
    photosBox,
    stored ? h('h3', {}, 'Enviar al cliente') : null,
    stored ? sendToClientCard(() => o, () => clients.find((c) => c.id === o.clientID) ?? null) : null,
    h('h3', {}, 'Archivos para imprimir'),
    filesBox,
    h('h3', {}, 'Notas'),
    h(
      'div',
      { class: 'card form' },
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Notas para el cliente (salen en los documentos)'), h('textarea', { rows: 3, value: o.notes, oninput: (e: Event) => { o.notes = (e.target as HTMLTextAreaElement).value; paintFiles(); } })),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Notas internas'), h('textarea', { rows: 3, value: o.internalNotes, oninput: (e: Event) => (o.internalNotes = (e.target as HTMLTextAreaElement).value) })),
      check('Mostrar precios en el albarán', () => o.showPricesOnDeliveryNote, (v) => (o.showPricesOnDeliveryNote = v))
    ),
    docLinks.length ? h('h3', {}, 'Documentos') : null,
    ...docLinks,
    stored ? null : h('p', { class: 'muted' }, 'Guarda el pedido para generar sus documentos.')
  );
}
