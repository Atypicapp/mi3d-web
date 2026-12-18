import { list, remove, save } from '../store';
import { eur, h, num, openForm, type Field } from '../ui';
import { MATERIALS, type Filament } from '../types';

const fields: Field[] = [
  { key: 'name', label: 'Nombre' },
  { key: 'brand', label: 'Marca' },
  { key: 'material', label: 'Material', type: 'select', options: MATERIALS },
  { key: 'colorHex', label: 'Color', type: 'color' },
  { key: 'spoolPrice', label: 'Precio de la bobina', type: 'number', suffix: '€' },
  { key: 'spoolWeightG', label: 'Peso de la bobina', type: 'number', suffix: 'g' },
  { key: 'remainingG', label: 'Queda', type: 'number', suffix: 'g' },
  { key: 'notes', label: 'Notas', type: 'textarea' }
];

const blank: Filament = {
  name: '',
  brand: '',
  material: 'PLA',
  colorHex: '#ff7a2f',
  spoolPrice: 20,
  spoolWeightG: 1000,
  remainingG: 1000,
  notes: ''
};

export function filamentsView(): HTMLElement {
  const items = list<Filament>('filament');
  const body = h('div', { class: 'list' });

  if (items.length === 0) {
    body.append(h('p', { class: 'empty' }, 'Aún no hay filamentos. Pulsa «Añadir» para crear el primero.'));
  }

  for (const doc of items) {
    const f = { ...blank, ...doc.data };
    const pct = f.spoolWeightG > 0 ? Math.max(0, Math.min(100, (f.remainingG / f.spoolWeightG) * 100)) : 0;
    body.append(
      h(
        'button',
        {
          class: 'row',
          type: 'button',
          onclick: () =>
            openForm({
              title: 'Editar filamento',
              fields,
              initial: f,
              onSave: async (v) => void (await save('filament', v, doc.id)),
              onDelete: () => remove(doc.id)
            })
        },
        h('span', { class: 'swatch', style: `background:${f.colorHex}` }),
        h(
          'span',
          { class: 'row-main' },
          h('strong', {}, f.name || 'Sin nombre'),
          h('small', {}, `${f.brand} · ${f.material} · ${eur(f.spoolWeightG ? f.spoolPrice / f.spoolWeightG * 1000 : 0)}/kg`),
          h('span', { class: 'bar' }, h('i', { style: `width:${pct}%` }))
        ),
        h('span', { class: 'row-side' }, `${num(f.remainingG, 0)} g`)
      )
    );
  }

  return h(
    'section',
    {},
    h(
      'header',
      { class: 'page-head' },
      h('h1', {}, 'Filamentos'),
      h(
        'button',
        {
          class: 'btn primary',
          type: 'button',
          onclick: () =>
            openForm({
              title: 'Nuevo filamento',
              fields,
              initial: blank,
              onSave: async (v) => void (await save('filament', v))
            })
        },
        'Añadir'
      )
    ),
    body
  );
}
