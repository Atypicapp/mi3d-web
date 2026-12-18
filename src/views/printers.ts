import { list, remove, save } from '../store';
import { h, num, openForm, type Field } from '../ui';
import type { Printer } from '../types';

const fields: Field[] = [
  { key: 'name', label: 'Nombre' },
  { key: 'brand', label: 'Marca' },
  { key: 'model', label: 'Modelo' },
  { key: 'powerW', label: 'Consumo medio', type: 'number', suffix: 'W' },
  { key: 'purchasePrice', label: 'Precio de compra', type: 'number', suffix: '€' },
  { key: 'lifetimeH', label: 'Vida útil estimada', type: 'number', suffix: 'h' },
  { key: 'maintenanceEurH', label: 'Mantenimiento', type: 'number', suffix: '€/h' }
];

const blank: Printer = {
  name: 'Bambu Lab P2S',
  brand: 'Bambu Lab',
  model: 'P2S + AMS',
  powerW: 150,
  purchasePrice: 800,
  lifetimeH: 5000,
  maintenanceEurH: 0.05
};

export function printersView(): HTMLElement {
  const items = list<Printer>('printer');
  const body = h('div', { class: 'list' });

  if (items.length === 0) {
    body.append(h('p', { class: 'empty' }, 'Aún no hay impresoras. Añade la primera.'));
  }

  for (const doc of items) {
    const p = { ...blank, ...doc.data };
    body.append(
      h(
        'button',
        {
          class: 'row',
          type: 'button',
          onclick: () =>
            openForm({
              title: 'Editar impresora',
              fields,
              initial: p,
              onSave: async (v) => void (await save('printer', v, doc.id)),
              onDelete: () => remove(doc.id)
            })
        },
        h('span', { class: 'swatch printer' }, '🖨️'),
        h('span', { class: 'row-main' }, h('strong', {}, p.name), h('small', {}, `${p.brand} ${p.model}`)),
        h('span', { class: 'row-side' }, `${num(p.powerW, 0)} W`)
      )
    );
  }

  return h(
    'section',
    {},
    h(
      'header',
      { class: 'page-head' },
      h('h1', {}, 'Impresoras'),
      h(
        'button',
        {
          class: 'btn primary',
          type: 'button',
          onclick: () =>
            openForm({
              title: 'Nueva impresora',
              fields,
              initial: items.length ? { ...blank, name: '', model: '' } : blank,
              onSave: async (v) => void (await save('printer', v))
            })
        },
        'Añadir'
      )
    ),
    body
  );
}
