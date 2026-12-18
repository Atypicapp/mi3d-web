import { list } from '../store';
import { eur, h, num } from '../ui';
import type { Filament, Printer } from '../types';

export function dashboardView(): HTMLElement {
  const filaments = list<Filament>('filament');
  const printers = list<Printer>('printer');

  const stockG = filaments.reduce((a, f) => a + (f.data.remainingG || 0), 0);
  const stockValue = filaments.reduce(
    (a, f) => a + (f.data.spoolWeightG > 0 ? ((f.data.remainingG || 0) * f.data.spoolPrice) / f.data.spoolWeightG : 0),
    0
  );
  const low = filaments.filter((f) => f.data.remainingG > 0 && f.data.remainingG < 150);
  const empty = filaments.filter((f) => f.data.remainingG <= 0);

  const stat = (label: string, value: string) =>
    h('div', { class: 'stat' }, h('small', {}, label), h('strong', {}, value));

  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('h1', {}, 'Inicio')),
    h(
      'div',
      { class: 'stats' },
      stat('Filamentos', String(filaments.length)),
      stat('Impresoras', String(printers.length)),
      stat('Stock', `${num(stockG / 1000, 2)} kg`),
      stat('Valor del stock', eur(stockValue))
    ),
    low.length || empty.length
      ? h(
          'div',
          { class: 'card' },
          h('h3', {}, 'Reponer pronto'),
          ...empty.map((f) => h('div', { class: 'line' }, h('span', {}, f.data.name), h('span', {}, 'Agotado'))),
          ...low.map((f) =>
            h('div', { class: 'line' }, h('span', {}, f.data.name), h('span', {}, `${num(f.data.remainingG, 0)} g`))
          )
        )
      : null,
    h(
      'div',
      { class: 'card' },
      h('h3', {}, 'Próximamente'),
      h('p', { class: 'muted' }, 'Pedidos, clientes, presupuestos, catálogos, ofertas y estadísticas llegan en las siguientes fases.')
    )
  );
}
