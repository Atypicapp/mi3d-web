import { PRIORITIES } from '../sales';
import { isLate, printQueue, registerPrint, undoPrint, freePrinter, type QueueEntry } from '../queue';
import { list } from '../store';
import { duration, h } from '../ui';
import { label, printerOf } from '../models';
import { needsDeposit } from '../payments';

const dayKey = (d: Date) => d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const hm = (d: Date) => d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function queueView(): HTMLElement {
  const q = printQueue();
  const printers = list('printer').map((d) => printerOf(d.data)).filter((p) => p.inQueue);
  const now = Date.now();

  const summary = h(
    'div',
    { class: 'card' },
    h('div', { class: 'line' }, h('span', {}, 'Impresiones pendientes'), h('strong', {}, String(q.entries.length))),
    h('div', { class: 'line' }, h('span', {}, 'Tiempo total'), h('span', {}, duration(q.minutes))),
    h('div', { class: 'line' }, h('span', {}, 'Termina'), h('strong', {}, q.finish ? `${cap(dayKey(q.finish))} ${hm(q.finish)}` : '—')),
    q.orders.some((o) => o.finish && isLate(o.order.dueDate ? new Date(o.order.dueDate) : null, o.finish))
      ? h('div', { class: 'line' }, h('span', {}, 'Pedidos que llegan tarde'), h('strong', { class: 'warn' }, String(q.orders.filter((o) => o.finish && isLate(o.order.dueDate ? new Date(o.order.dueDate) : null, o.finish)).length)))
      : null
  );

  const busy = printers.filter((p) => p.busyUntil && new Date(p.busyUntil).getTime() > now);
  const busyBox = busy.length
    ? h(
        'div',
        { class: 'stack' },
        ...busy.map((p) =>
          h('div', { class: 'subcard' }, h('div', { class: 'subcard-head' }, h('strong', {}, `${p.name || p.model} imprimiendo`), h('span', { class: 'muted' }, `hasta ${hm(new Date(p.busyUntil!))}`), h('button', { class: 'btn small', type: 'button', onclick: () => void freePrinter(p.id) }, 'Liberar')))
        )
      )
    : null;

  const body = h('div', { class: 'stack' });
  if (!q.entries.length) {
    body.append(h('p', { class: 'empty' }, 'No hay nada por imprimir. Los pedidos en estado «Aceptado» con cálculos vinculados aparecen aquí.'));
  }
  let lastDay = '';
  for (const e of q.entries) {
    const day = cap(dayKey(e.start));
    if (day !== lastDay) {
      body.append(h('h3', {}, day));
      lastDay = day;
    }
    body.append(entryCard(e));
  }

  const orderProgress = q.orders.length
    ? [
        h('h3', {}, 'Pedidos'),
        ...q.orders.map((o) =>
          h(
            'a',
            { class: 'row', href: `#/pedidos/${o.id}` },
            h('span', { class: 'row-main' }, h('strong', {}, `${o.label}${o.clientName ? ' · ' + o.clientName : ''}`), h('small', {}, `${needsDeposit(o.order) ? 'Falta la señal · ' : ''}${o.done} hechas · ${o.prints} por imprimir${o.order.priority !== 'normal' ? ' · ' + label(PRIORITIES, o.order.priority) : ''}`)),
            h('span', { class: o.finish && isLate(o.order.dueDate ? new Date(o.order.dueDate) : null, o.finish) ? 'row-side warn' : 'row-side' }, o.finish ? `${cap(dayKey(o.finish))}` : 'Listo')
          )
        )
      ]
    : [];

  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas' }, '‹ Más'), h('h1', {}, 'Cola')),
    q.usesVirtualPrinter ? h('p', { class: 'muted' }, 'No hay impresoras marcadas «Usar en la cola»: se calcula con una impresora genérica (9–22 h).') : null,
    summary,
    busyBox,
    body,
    q.unlinked.length ? h('p', { class: 'muted' }, `Sin cálculo vinculado (no entran en la cola): ${[...new Set(q.unlinked)].join(', ')}.`) : null,
    ...orderProgress
  );
}

function entryCard(e: QueueEntry): HTMLElement {
  const late = isLate(e.due, e.end);
  return h(
    'div',
    { class: 'subcard' },
    h(
      'div',
      { class: 'subcard-head' },
      ...e.colors.slice(0, 4).map((c) => h('span', { class: 'swatch small', style: `background:${c.hex}`, title: c.name })),
      h('strong', {}, e.title)
    ),
    h('small', { class: 'muted' }, `${e.orderLabel}${e.clientName ? ' · ' + e.clientName : ''} · placa ${e.printNumber}/${e.printsInLine}`),
    h('div', { class: 'line' }, h('span', {}, `${hm(e.start)} – ${hm(e.end)} · ${duration(e.minutes)}`), h('span', {}, e.printerName)),
    late ? h('small', { class: 'warn' }, 'Llega después de la fecha de entrega') : null,
    h(
      'div',
      { class: 'two' },
      h('button', { class: 'btn small', type: 'button', onclick: () => void registerPrint(e, true) }, 'Empezar ahora'),
      h('button', { class: 'btn small', type: 'button', onclick: () => void registerPrint(e, false) }, 'Ya está hecha')
    ),
    e.printNumber > 1 ? h('button', { class: 'btn small', type: 'button', onclick: () => void undoPrint(e.orderID, e.progressKey) }, 'Deshacer la anterior') : null
  );
}
