import { settings } from '../data';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_PERIODS,
  PERIOD_SHORT,
  expenseOf,
  expenseName,
  financeCsv,
  intervalOf,
  isRecurring,
  monthlyAmount,
  newExpense,
  ordersFrom,
  periodTitle,
  shiftDate,
  summarize,
  expenseTotal,
  type Expense,
  type SummaryKind
} from '../finance';
import { label } from '../models';
import { documentNumber, fmtDate } from '../sales';
import { list } from '../store';
import { eur, h, num } from '../ui';
import { crudView } from './crud';

export function expensesView(): HTMLElement {
  const wrap = h('section', {});
  const exps = list('expense').map((d) => expenseOf(d.data as Partial<Expense>));
  const fixed = exps.filter((e) => isRecurring(e)).reduce((a, e) => a + monthlyAmount(e), 0);
  wrap.append(
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas' }, '‹ Más')),
    h('div', { class: 'card' }, h('div', { class: 'line' }, h('span', {}, 'Gastos fijos al mes (con IVA)'), h('strong', {}, eur(fixed)))),
    h('p', { class: 'muted' }, 'La luz y el desgaste de la impresora ya se cuentan en cada cálculo. Añade aquí lo que no depende de imprimir: cuota, programas, local, publicidad…'),
    crudView<Expense>({
      kind: 'expense',
      title: 'Gastos',
      singular: 'gasto',
      empty: 'Sin gastos. Añade la cuota de autónomos, suscripciones, compras de herramientas…',
      newItem: newExpense,
      of: expenseOf,
      sort: (a, b) => Number(isRecurring(b)) - Number(isRecurring(a)) || monthlyAmount(b) - monthlyAmount(a) || b.startDate.localeCompare(a.startDate),
      searchText: (e) => `${expenseName(e)} ${label(EXPENSE_CATEGORIES, e.category)} ${e.notes}`,
      fields: [
        { key: 'name', label: 'Concepto' },
        { key: 'category', label: 'Categoría', type: 'select', choices: EXPENSE_CATEGORIES },
        { key: 'amount', label: 'Importe con IVA', type: 'number', suffix: '€' },
        { key: 'vatPercent', label: 'IVA incluido en el importe', type: 'number', suffix: '%' },
        { key: 'period', label: 'Frecuencia', type: 'select', choices: EXPENSE_PERIODS },
        { key: 'startDate', label: 'Fecha (o inicio)', type: 'date' },
        { key: 'endDate', label: 'Fin (opcional)', type: 'date' },
        { key: 'notes', label: 'Notas', type: 'textarea' }
      ],
      row: (e) => ({
        title: expenseName(e),
        subtitle: `${label(EXPENSE_CATEGORIES, e.category)} · ${isRecurring(e) ? label(EXPENSE_PERIODS, e.period) : fmtDate(e.startDate)}`,
        side: `${eur(e.amount)}${PERIOD_SHORT[e.period] ?? ''}`
      })
    })
  );
  return wrap;
}

export function summaryView(): HTMLElement {
  const s = settings();
  const state: { kind: SummaryKind; date: Date } = { kind: 'month', date: new Date() };
  const body = h('div', {});
  const head = h('div', { class: 'chips' });
  const nav = h('div', { class: 'period-nav' });

  const paint = () => {
    const orders = ordersFrom(list('order').map((d) => d.data), s);
    const exps = list('expense').map((d) => expenseOf(d.data as Partial<Expense>));
    const iv = intervalOf(state.kind, state.date);
    const f = summarize(orders, exps, iv);

    head.replaceChildren(
      ...(['month', 'quarter', 'year'] as SummaryKind[]).map((k) =>
        h('button', { class: state.kind === k ? 'chip active' : 'chip', type: 'button', onclick: () => { state.kind = k; paint(); } }, k === 'month' ? 'Mes' : k === 'quarter' ? 'Trimestre' : 'Año')
      )
    );
    nav.replaceChildren(
      h('button', { class: 'btn small', type: 'button', onclick: () => { state.date = shiftDate(state.kind, state.date, -1); paint(); } }, '‹'),
      h('strong', {}, periodTitle(state.kind, state.date)),
      h('button', { class: 'btn small', type: 'button', onclick: () => { state.date = shiftDate(state.kind, state.date, 1); paint(); } }, '›')
    );

    const line = (t: string, v: number, explain = '', cls = 'line') => h('div', { class: cls }, h('span', {}, t, explain ? h('small', {}, explain) : null), h(cls === 'line total' ? 'strong' : 'span', {}, eur(v)));
    const cifra = (t: string, v: string, explain: string, cls = '') => h('div', { class: 'cifra' }, h('span', {}, t), h('strong', { class: cls }, v), h('p', { class: 'explain' }, explain));
    const maxCat = Math.max(...f.byCategory.map((c) => c.amount), 1);

    // Barras por mes del año del periodo
    const yearIv = intervalOf('year', state.date);
    const months = Array.from({ length: 12 }, (_, i) => {
      const mi = { start: new Date(yearIv.start.getFullYear(), i, 1), end: new Date(yearIv.start.getFullYear(), i + 1, 1) };
      const m = summarize(orders, exps, mi);
      return { i, sales: m.salesBase, cost: m.productionCost + m.expensesBase, profit: m.netProfit };
    });
    const maxM = Math.max(...months.map((m) => Math.max(m.sales, m.cost)), 1);

    body.replaceChildren(
      h('div', { class: 'cifras' },
        cifra('Ventas', eur(f.salesBase), `${f.orders.length} ${f.orders.length === 1 ? 'pedido aceptado' : 'pedidos aceptados'} en el periodo, sin IVA.`),
        cifra('Beneficio neto', eur(f.netProfit), 'Lo que queda después de producir y pagar gastos.', f.netProfit < 0 ? 'down' : f.netProfit > 0 ? 'up' : ''),
        f.salesBase > 0 ? cifra('Margen bruto', `${num((f.grossProfit / f.salesBase) * 100, 0)} %`, 'De cada 100 € vendidos, lo que queda tras producir.') : null),
      h('div', { class: 'dos' },
        h('div', {},
          h('h3', {}, 'De dónde sale el beneficio'),
          h('div', { class: 'card' },
            line('Ventas', f.salesBase, 'Sin IVA'),
            line('Coste de producción', -f.productionCost, 'Material, luz, máquina y mano de obra de esos pedidos'),
            line('Beneficio bruto', f.grossProfit, 'Ventas menos producción', 'line total'),
            line('Gastos', -f.expensesBase, 'Fijos y puntuales del periodo, sin IVA'),
            line('Beneficio neto', f.netProfit, 'Beneficio bruto menos gastos', 'line total'))),
        h('div', {},
          h('h3', {}, 'IVA'),
          h('div', { class: 'card' },
            line('IVA repercutido', f.vatCharged, 'El que has cobrado en tus ventas'),
            line('IVA soportado', f.vatPaid, 'El que has pagado en tus gastos'),
            line('Saldo', f.vatBalance, f.vatBalance >= 0 ? 'A ingresar: cobrado menos pagado' : 'A tu favor: has pagado más del que has cobrado', 'line total')))),
      ...(f.byCategory.length ? [h('h3', {}, 'Gastos por categoría')] : []),
      ...f.byCategory.map((c) =>
        h('div', { class: 'row static' }, h('span', { class: 'row-main' }, h('strong', {}, label(EXPENSE_CATEGORIES, c.category)), h('span', { class: 'bar' }, h('i', { style: `width:${Math.round((c.amount / maxCat) * 100)}%` }))), h('span', { class: 'row-side' }, eur(c.amount)))
      ),
      h('h3', {}, `Año ${yearIv.start.getFullYear()} por meses`),
      h(
        'div',
        { class: 'bars' },
        ...months.map((m) =>
          h(
            'div',
            { class: 'bar-col', title: `${new Date(2000, m.i, 1).toLocaleDateString('es-ES', { month: 'long' })}: ventas ${eur(m.sales)}, gastos ${eur(m.cost)}` },
            h('div', { class: 'bar-pair' }, h('i', { class: 'b-sales', style: `height:${Math.round((m.sales / maxM) * 100)}%` }), h('i', { class: 'b-cost', style: `height:${Math.round((m.cost / maxM) * 100)}%` })),
            h('small', {}, new Date(2000, m.i, 1).toLocaleDateString('es-ES', { month: 'narrow' }))
          )
        )
      ),
      h('p', { class: 'explain' }, h('i', { class: 'key b-sales' }), 'Ventas sin IVA   ', h('i', { class: 'key b-cost' }), 'Producción y gastos sin IVA'),
      h(
        'button',
        {
          class: 'btn block',
          type: 'button',
          onclick: () => {
            const csv = financeCsv(f, exps, iv, (o) => documentNumber('quote', o, s));
            const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), download: `Mi3D-${periodTitle(state.kind, state.date).replace(/\s+/g, '-')}.csv` });
            document.body.append(a);
            a.click();
            a.remove();
          }
        },
        'Descargar CSV para la gestoría'
      )
    );
  };
  paint();
  return h('section', {}, h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas' }, '‹ Más'), h('h1', {}, 'Resumen')), head, nav, body);
}
