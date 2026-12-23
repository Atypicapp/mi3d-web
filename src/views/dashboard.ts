import { catalogue } from '../data';
import { compute } from '../engine';
import { expenseOf, intervalOf, ordersFrom, periodTitle, summarize, isPurchase } from '../finance';
import { iconEl } from '../icons';
import { needingFollowUp } from '../crm';
import { clientName, clientOf, costPerGram, filamentName, isLowStock, label, supplyName, totalGrams } from '../models';
import { printQueue } from '../queue';
import { allPosts, isPublished } from '../social';
import { ORDER_STATUSES, documentNumber, fmtDate, isOpenStatus, totals, type Order } from '../sales';
import { list } from '../store';
import { hasSeveralStudios } from '../studios';
import { duration, eur, h, num } from '../ui';

const stateLabel = (s: string): string => label(ORDER_STATUSES, s);

/** Fecha más reciente de un pedido (para «actividad reciente»). */
const lastActivity = (o: Order): number =>
  Math.max(...[o.quoteDate, o.acceptedDate, o.printedDate, o.deliveredDate, o.cancelledDate].filter(Boolean).map((d) => Date.parse(d as string)).filter((n) => !Number.isNaN(n)), 0);

export function dashboardView(): HTMLElement {
  const cat = catalogue();
  const s = cat.settings;
  const filaments = cat.filaments.filter((f) => !f.archived);
  const supplies = cat.supplies.filter((x) => !x.archived);
  const clients = list('client').map((d) => clientOf(d.data));
  const orders = ordersFrom(list('order').map((d) => d.data), s);
  const expenses = list('expense').map((d) => expenseOf(d.data));

  const now = new Date();
  const followUps = needingFollowUp(clients);
  const iv = intervalOf('month', now);
  const month = summarize(orders, expenses, iv);
  const open = orders.filter((o) => isOpenStatus(o.status));
  const receivable = orders.filter((o) => isPurchase(o)).reduce((a, o) => a + totals(o).pending, 0);
  const cname = (o: Order): string => {
    const c = clients.find((x) => x.id === o.clientID);
    return c ? clientName(c) : '';
  };
  const orderTitle = (o: Order): string => `${documentNumber('quote', o, s)} · ${o.title || cname(o) || 'Pedido'}`;

  const dueSoon = open
    .filter((o) => o.dueDate)
    .sort((a, b) => Date.parse(a.dueDate as string) - Date.parse(b.dueDate as string))
    .slice(0, 5);
  const recent = [...orders].sort((a, b) => lastActivity(b) - lastActivity(a)).slice(0, 6);
  const queue = printQueue();
  const low = filaments.filter(isLowStock);
  const lowSupplies = supplies.filter((x) => x.lowStockThreshold > 0 && x.stock <= x.lowStockThreshold);
  const stockValue = filaments.reduce((a, f) => a + totalGrams(f) * costPerGram(f), 0);
  const stockG = filaments.reduce((a, f) => a + totalGrams(f), 0);
  const avgMargin = cat.jobs.length ? cat.jobs.reduce((a, j) => a + compute(j, cat).marginPercent, 0) / cat.jobs.length : 0;

  const planned = allPosts()
    .filter((p) => p.scheduledDate && !isPublished(p))
    .sort((a, b) => Date.parse(a.scheduledDate as string) - Date.parse(b.scheduledDate as string));

  const stat = (text: string, value: string, sub = '', href = '', cls = '') =>
    h(href ? 'a' : 'div', { class: `stat ${cls}`.trim(), ...(href ? { href } : {}) }, h('small', {}, text), h('strong', {}, value), sub ? h('small', { class: 'muted' }, sub) : null);

  const quick = (href: string, icon: string, text: string, primary = false) =>
    h('a', { class: primary ? 'quick primary' : 'quick', href }, iconEl(icon, 20), h('span', {}, text));

  const panel = (title: string, link: [string, string] | null, ...children: (HTMLElement | null)[]) =>
    h('section', { class: 'panel' }, h('header', { class: 'panel-head' }, h('h2', {}, title), link ? h('a', { href: link[0] }, link[1]) : null), ...children);

  const empty = (text: string) => h('p', { class: 'empty small' }, text);

  const orderRow = (o: Order, side: string, warn = false) =>
    h('a', { class: 'row compact', href: `#/pedidos/${o.id}` },
      h('span', { class: 'row-main' }, h('strong', {}, orderTitle(o)), h('small', {}, [cname(o), stateLabel(o.status)].filter(Boolean).join(' · '))),
      h('span', { class: warn ? 'row-side warn' : 'row-side' }, side));

  const noData = cat.jobs.length === 0 && filaments.length === 0 && orders.length === 0;

  return h(
    'section',
    { class: 'dash' },
    h('header', { class: 'page-head' },
      h('div', {}, h('h1', {}, s.studioName || 'Mi3D'), h('p', { class: 'muted dash-date' }, now.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }), hasSeveralStudios() ? h('a', { href: '#/mas/estudios', style: 'margin-left:10px' }, 'Cambiar de estudio') : null)),
      h('div', { class: 'quick-row' }, quick('#/pedidos/nuevo', 'plus', 'Nuevo pedido', true), quick('#/calcular/nuevo', 'calcular', 'Nuevo cálculo'), quick('#/mas/cola', 'cola', 'Cola'))),
    noData
      ? h('div', { class: 'card' }, h('h3', {}, 'Primeros pasos'),
          h('p', { class: 'muted' }, 'Importa tus datos de la app de iPhone desde Más › Importar, o empieza añadiendo filamentos e impresoras.'),
          h('a', { class: 'btn primary block', href: '#/mas/importar' }, 'Importar datos de I3D'))
      : null,
    h('div', { class: 'stats' },
      stat('Pedidos abiertos', String(open.length), `${orders.filter((o) => o.status === 'quote').length} presupuestos`, '#/pedidos'),
      stat('Por cobrar', eur(receivable), 'Pedidos aceptados o entregados', '#/pedidos', receivable > 0.004 ? 'attn' : ''),
      stat(`Ventas · ${periodTitle('month', now)}`, eur(month.sales), `Beneficio neto ${eur(month.netProfit)}`, '#/mas/resumen'),
      stat('En cola de impresión', queue.entries.length ? duration(queue.minutes) : '—', queue.finish ? `Termina ${queue.finish.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}` : 'Nada pendiente', '#/mas/cola'),
      stat('Filamento en stock', `${num(stockG / 1000, 2)} kg`, `Valor ${eur(stockValue)}`, '#/inventario'),
      stat('Margen medio', cat.jobs.length ? `${num(avgMargin, 0)} %` : '—', `${cat.jobs.length} ${cat.jobs.length === 1 ? 'cálculo' : 'cálculos'} · ${clients.length} ${clients.length === 1 ? 'cliente' : 'clientes'}`, '#/calcular')
    ),
    h('div', { class: 'dash-grid' },
      panel('Próximas entregas', ['#/pedidos', 'Ver pedidos'],
        ...(dueSoon.length
          ? dueSoon.map((o) => orderRow(o, fmtDate(o.dueDate), Date.parse(o.dueDate as string) < now.getTime()))
          : [empty('Sin entregas con fecha. Añade «Entrega prevista» a tus pedidos.')])),
      panel('Actividad reciente', ['#/pedidos', 'Todos'],
        ...(recent.length ? recent.map((o) => orderRow(o, eur(totals(o).total))) : [empty('Aún no hay pedidos.')])),
      panel('Siguiente en la cola', ['#/mas/cola', 'Abrir cola'],
        ...(queue.entries.length
          ? queue.entries.slice(0, 4).map((e) =>
              h('a', { class: 'row compact', href: '#/mas/cola' },
                h('span', { class: 'row-main' }, h('strong', {}, e.title), h('small', {}, `${e.orderLabel} · placa ${e.printNumber} de ${e.printsInLine}`)),
                h('span', { class: 'row-side' }, duration(e.minutes))))
          : [empty('No hay impresiones pendientes.')])),
      followUps.length
        ? panel('Contactar con', ['#/mas/clientes', 'Clientes'],
            ...followUps.slice(0, 5).map((c) =>
              h('a', { class: 'row compact', href: `#/mas/clientes/${c.id}` },
                h('span', { class: 'row-main' }, h('strong', {}, clientName(c)), h('small', {}, c.phone || c.email)),
                h('span', { class: 'row-side warn' }, fmtDate(c.nextFollowUp)))))
        : null,
      planned.length
        ? panel('Publicaciones programadas', ['#/mas/publicaciones', 'Publicaciones'],
            ...planned.slice(0, 4).map((p) =>
              h('a', { class: 'row compact', href: `#/mas/publicaciones/${p.id}` },
                h('span', { class: 'row-main' }, h('strong', {}, p.title || 'Publicación sin título'), h('small', {}, p.platform === 'tiktok' ? 'TikTok' : 'Instagram')),
                h('span', { class: Date.parse(p.scheduledDate as string) < now.getTime() ? 'row-side warn' : 'row-side' }, fmtDate(p.scheduledDate)))))
        : null,
      panel('Reponer pronto', ['#/inventario', 'Inventario'],
        ...(low.length || lowSupplies.length
          ? [
              ...low.map((f) => h('div', { class: 'line' }, h('span', {}, `${f.brand} ${filamentName(f)}`.trim()), h('span', { class: 'warn' }, totalGrams(f) <= 0 ? 'Agotado' : `${num(totalGrams(f), 0)} g`))),
              ...lowSupplies.map((x) => h('div', { class: 'line' }, h('span', {}, supplyName(x)), h('span', { class: 'warn' }, `${num(x.stock, 1)} ${x.unit}`)))
            ]
          : [empty('Todo el material está por encima del mínimo ✓')]))
    )
  );
}
