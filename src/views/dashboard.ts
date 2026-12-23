import { catalogue } from '../data';
import { compute } from '../engine';
import { expenseOf, intervalOf, ordersFrom, periodTitle, summarize, isPurchase } from '../finance';
import { iconEl } from '../icons';
import { needingFollowUp } from '../crm';
import { clientName, clientOf, costPerGram, filamentName, isLowStock, supplyName, totalGrams } from '../models';
import { printQueue } from '../queue';
import { allPosts, isPublished } from '../social';
import { documentNumber, fmtDate, isOpenStatus, totals, type Order } from '../sales';
import { list } from '../store';
import { hasSeveralStudios } from '../studios';
import { duration, eur, h, num } from '../ui';
import { statusBadge } from './status';
import { repeatedNumbers } from '../orderops';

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

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const repeated = repeatedNumbers(orders);

  const stat = (text: string, value: string, explain: string, href = '', cls = '') =>
    h(href ? 'a' : 'div', { class: `stat ${cls}`.trim(), ...(href ? { href } : {}) }, h('small', {}, text), h('strong', {}, value), h('p', { class: 'explain' }, explain));

  const quick = (href: string, icon: string, text: string, primary = false) =>
    h('a', { class: primary ? 'quick primary' : 'quick', href }, iconEl(icon, 20), h('span', {}, text));

  const panel = (title: string, explain: string, link: [string, string] | null, ...children: (HTMLElement | null)[]) =>
    h('section', { class: 'panel' }, h('header', { class: 'panel-head' }, h('div', {}, h('h2', {}, title), h('p', { class: 'explain' }, explain)), link ? h('a', { href: link[0] }, link[1]) : null), ...children);

  const empty = (text: string) => h('p', { class: 'empty small' }, text);

  const orderRow = (o: Order, side: string, warn = false) =>
    h('a', { class: 'row compact', href: `#/pedidos/${o.id}` },
      h('span', { class: 'row-main' }, h('strong', {}, orderTitle(o)), cname(o) && o.title ? h('small', {}, cname(o)) : null, h('span', { class: 'row-tags' }, statusBadge(o.status))),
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
    repeated.length
      ? h('div', { class: 'notice' }, h('strong', {}, 'Hay números de presupuesto repetidos'),
          h('p', {}, 'Se crearon a la vez en dos dispositivos. Duplica uno de los dos y borra el original para darle un número nuevo.'),
          ...repeated.flatMap((g) => g.map((o) => h('a', { class: 'btn small', href: `#/pedidos/${o.id}` }, orderTitle(o)))))
      : null,
    h('div', { class: 'stats' },
      stat('Pedidos abiertos', String(open.length), `Sin entregar todavía. ${orders.filter((o) => o.status === 'quote').length} son presupuestos.`, '#/pedidos'),
      stat('Por cobrar', eur(receivable), 'Lo que falta por pagar de los pedidos ya aceptados.', '#/mas/cobros', receivable > 0.004 ? 'attn' : ''),
      stat(`Ventas · ${periodTitle('month', now)}`, eur(month.sales), `Pedidos aceptados este mes, con IVA. Beneficio neto: ${eur(month.netProfit)}.`, '#/mas/resumen'),
      stat('En cola de impresión', queue.entries.length ? duration(queue.minutes) : '—', queue.finish ? `Horas de impresión pendientes. Acaba el ${queue.finish.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}.` : 'No hay nada pendiente de imprimir.', '#/mas/cola'),
      stat('Filamento en stock', `${num(stockG / 1000, 2)} kg`, `Lo que te queda en bobinas. Vale ${eur(stockValue)}.`, '#/inventario'),
      stat('Margen medio', cat.jobs.length ? `${num(avgMargin, 0)} %` : '—', cat.jobs.length ? `Parte del precio que es beneficio, de media en ${cat.jobs.length === 1 ? 'tu cálculo' : `tus ${cat.jobs.length} cálculos`}.` : 'Saldrá cuando tengas algún cálculo.', '#/calcular')
    ),
    h('div', { class: 'dash-grid' },
      panel('Próximas entregas', 'Pedidos abiertos con fecha, del más urgente al menos.', ['#/pedidos', 'Ver pedidos'],
        ...(dueSoon.length
          ? dueSoon.map((o) => orderRow(o, fmtDate(o.dueDate), Date.parse(o.dueDate as string) < today))
          : [empty('Sin entregas con fecha. Añade «Entrega prevista» a tus pedidos.')])),
      panel('Actividad reciente', 'Los últimos pedidos que han cambiado de estado.', ['#/pedidos', 'Todos'],
        ...(recent.length ? recent.map((o) => orderRow(o, eur(totals(o).total))) : [empty('Aún no hay pedidos.')])),
      panel('Siguiente en la cola', 'Lo próximo que toca imprimir y cuánto tarda.', ['#/mas/cola', 'Abrir cola'],
        ...(queue.entries.length
          ? queue.entries.slice(0, 4).map((e) =>
              h('a', { class: 'row compact', href: '#/mas/cola' },
                h('span', { class: 'row-main' }, h('strong', {}, e.title), h('small', {}, `${e.orderLabel} · placa ${e.printNumber} de ${e.printsInLine}`)),
                h('span', { class: 'row-side' }, duration(e.minutes))))
          : [empty('No hay impresiones pendientes.')])),
      followUps.length
        ? panel('Contactar con', 'Clientes con un seguimiento para hoy o atrasado.', ['#/mas/clientes', 'Clientes'],
            ...followUps.slice(0, 5).map((c) =>
              h('a', { class: 'row compact', href: `#/mas/clientes/${c.id}` },
                h('span', { class: 'row-main' }, h('strong', {}, clientName(c)), h('small', {}, c.phone || c.email)),
                h('span', { class: 'row-side warn' }, fmtDate(c.nextFollowUp)))))
        : null,
      planned.length
        ? panel('Publicaciones programadas', 'Lo que tienes previsto subir a Instagram y TikTok.', ['#/mas/publicaciones', 'Publicaciones'],
            ...planned.slice(0, 4).map((p) =>
              h('a', { class: 'row compact', href: `#/mas/publicaciones/${p.id}` },
                h('span', { class: 'row-main' }, h('strong', {}, p.title || 'Publicación sin título'), h('small', {}, p.platform === 'tiktok' ? 'TikTok' : 'Instagram')),
                h('span', { class: Date.parse(p.scheduledDate as string) < now.getTime() ? 'row-side warn' : 'row-side' }, fmtDate(p.scheduledDate)))))
        : null,
      panel('Reponer pronto', 'Material por debajo del mínimo que has puesto.', ['#/inventario', 'Inventario'],
        ...(low.length || lowSupplies.length
          ? [
              ...low.map((f) => h('div', { class: 'line' }, h('span', {}, `${f.brand} ${filamentName(f)}`.trim()), h('span', { class: 'warn' }, totalGrams(f) <= 0 ? 'Agotado' : `${num(totalGrams(f), 0)} g`))),
              ...lowSupplies.map((x) => h('div', { class: 'line' }, h('span', {}, supplyName(x)), h('span', { class: 'warn' }, `${num(x.stock, 1)} ${x.unit}`)))
            ]
          : [empty('Todo el material está por encima del mínimo ✓')]))
    )
  );
}
