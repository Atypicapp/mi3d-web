import { catalogue } from '../data';
import { compute } from '../engine';
import { costPerGram, filamentName, isLowStock, supplyName, totalGrams } from '../models';
import { list } from '../store';
import { eur, h, num } from '../ui';

export function dashboardView(): HTMLElement {
  const cat = catalogue();
  const filaments = cat.filaments.filter((f) => !f.archived);
  const supplies = cat.supplies.filter((s) => !s.archived);
  const clients = list('client').filter((d) => !d.data.archived).length;

  const stockG = filaments.reduce((a, f) => a + totalGrams(f), 0);
  const stockValue = filaments.reduce((a, f) => a + totalGrams(f) * costPerGram(f), 0);
  const low = filaments.filter(isLowStock);
  const lowSupplies = supplies.filter((s) => s.lowStockThreshold > 0 && s.stock <= s.lowStockThreshold);
  const avgMargin = cat.jobs.length ? cat.jobs.reduce((a, j) => a + compute(j, cat).marginPercent, 0) / cat.jobs.length : 0;

  const stat = (text: string, value: string) => h('div', { class: 'stat' }, h('small', {}, text), h('strong', {}, value));

  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('h1', {}, cat.settings.studioName || 'Mi3D')),
    h('div', { class: 'stats' },
      stat('Cálculos', String(cat.jobs.length)),
      stat('Clientes', String(clients)),
      stat('Filamento en stock', `${num(stockG / 1000, 2)} kg`),
      stat('Valor del filamento', eur(stockValue)),
      stat('Impresoras', String(cat.printers.length)),
      stat('Margen medio', cat.jobs.length ? `${num(avgMargin, 0)} %` : '—')
    ),
    low.length || lowSupplies.length
      ? h('div', { class: 'card' },
          h('h3', {}, 'Reponer pronto'),
          ...low.map((f) => h('div', { class: 'line' }, h('span', {}, `${f.brand} ${filamentName(f)}`.trim()), h('span', { class: 'warn' }, totalGrams(f) <= 0 ? 'Agotado' : `${num(totalGrams(f), 0)} g`))),
          ...lowSupplies.map((s) => h('div', { class: 'line' }, h('span', {}, supplyName(s)), h('span', { class: 'warn' }, `${num(s.stock, 1)} ${s.unit}`)))
        )
      : null,
    cat.jobs.length === 0 && filaments.length === 0
      ? h('div', { class: 'card' },
          h('h3', {}, 'Primeros pasos'),
          h('p', { class: 'muted' }, 'Importa tus datos de la app de iPhone desde Más › Importar, o empieza añadiendo filamentos e impresoras.'),
          h('a', { class: 'btn primary block', href: '#/mas/importar' }, 'Importar datos de I3D'))
      : null,
    h('div', { class: 'card' },
      h('h3', {}, 'Próximamente'),
      h('p', { class: 'muted' }, 'Pedidos, presupuestos y proformas en PDF, catálogos, ofertas, cola de impresión, gastos y estadísticas.'))
  );
}
