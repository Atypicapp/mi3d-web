import { groupGrams, groupMinutes, groupPrints, printPlan } from '../plan';
import { duration, h, num } from '../ui';

const color = (name: string, hex: string): HTMLElement => h('span', { class: 'chip-color' }, h('span', { class: 'swatch small', style: `background:${hex}` }), name);

export function planView(): HTMLElement {
  const p = printPlan();
  const groups = p.batches.flatMap((b) => b.groups);
  const line = (a: string, b: string) => h('div', { class: 'line' }, h('span', {}, a), h('strong', {}, b));
  const repeated = groups.filter((g) => g.colors.length > 1).reduce((a, g) => a + Math.max(0, groupPrints(g) - 1), 0);
  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas' }, '‹ Más'), h('h1', {}, 'Plan de impresión')),
    p.orders
      ? h('div', { class: 'card' },
          line('Pedidos por imprimir', String(p.orders)),
          line('Filamento total', `${num(groups.reduce((a, g) => a + groupGrams(g), 0), 0)} g`),
          line('Tiempo de impresión', duration(groups.reduce((a, g) => a + groupMinutes(g), 0))),
          line('Huecos de filamento', p.slots > 1 ? `${p.slots} (AMS)` : '1'))
      : h('p', { class: 'empty' }, 'No hay pedidos por imprimir. Los que marques como «Aceptado» aparecen aquí agrupados.'),
    p.shortages.length
      ? h('div', { class: 'card' }, h('h3', {}, 'Compra antes de empezar'),
          ...p.shortages.map((s) => h('div', { class: 'line' }, color(s.name, s.hex), h('span', { class: 'warn' }, `faltan ${num(s.missing, 0)} g`))))
      : null,
    ...p.batches.map((b, i) =>
      h('div', { class: 'card' },
        h('h3', {}, `Tanda ${i + 1}`),
        h('p', {}, p.slots > 1 ? 'Carga en el AMS: ' : 'Filamento: ', ...b.load.map((c) => color(c.name, c.hex))),
        ...b.groups.map((g) =>
          h('div', { class: 'subcard' },
            h('div', { class: 'subcard-head' }, h('strong', {}, g.colors.length > 1 ? `Piezas de ${g.colors.length} colores` : 'Piezas de un color'), h('span', { class: 'muted' }, `${num(groupGrams(g), 0)} g · ${duration(groupMinutes(g))}`)),
            ...g.lines.map((l) => h('div', { class: 'line' }, h('span', {}, l.jobName, h('small', {}, l.orders.join(', '))), h('span', {}, `${l.prints} imp. · ${l.pieces} pz`))),
            g.colors.length > 1 && groupPrints(g) > 1 ? h('small', { class: 'muted' }, 'Pon varias en la misma placa: la purga de cada cambio de color se reparte entre todas.') : null)))),
    p.unlinked.length ? h('p', { class: 'muted' }, `Sin cálculo vinculado (no se pueden planificar): ${p.unlinked.join(', ')}.`) : null,
    p.orders
      ? h('div', { class: 'card' }, h('h3', {}, 'Para gastar menos filamento'),
          h('p', {}, 'Imprime seguidas las tandas: dentro de cada una no hay que cambiar bobinas.'),
          h('p', {}, 'Las piezas de un solo color, mejor en placas aparte: así no hay purga.'),
          repeated ? h('p', {}, `Tienes ${repeated} impresión(es) multicolor repetidas que puedes juntar en menos placas.`) : null)
      : null
  );
}
