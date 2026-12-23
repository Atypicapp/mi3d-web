import { catalogue } from '../data';
import { filamentName, isLowStock, uuid } from '../models';
import { isLoaded, list, save } from '../store';
import { removeWithUndo } from '../undo';
import { h } from '../ui';

interface Palette { id: string; name: string; filamentIDs: string[] }
const back = '#/mas/paletas';
const of = (d: Record<string, any>): Palette => ({ ...d, id: String(d.id), name: String(d.name ?? ''), filamentIDs: Array.isArray(d.filamentIDs) ? d.filamentIDs : [] });
const title = (p: Palette): string => p.name.trim() || 'Paleta sin nombre';

export function palettesView(): HTMLElement {
  const filaments = catalogue().filaments;
  const all = list('palette').map((d) => of(d.data)).sort((a, b) => title(a).localeCompare(title(b), 'es'));
  return h('section', {},
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas' }, '‹ Más'), h('h1', {}, 'Paletas'), h('a', { class: 'btn primary', href: `${back}/nuevo` }, 'Añadir')),
    all.length
      ? h('div', { class: 'list' }, ...all.map((p) =>
          h('a', { class: 'row', href: `${back}/${p.id}` },
            h('span', { class: 'row-main' }, h('strong', {}, title(p)), h('small', {}, `${p.filamentIDs.length} colores`)),
            h('span', { class: 'row-side swatches' }, ...p.filamentIDs.slice(0, 8).map((id) => h('span', { class: 'swatch small', style: `background:${filaments.find((f) => f.id === id)?.colorHex ?? '#CCCCCC'}` }))))))
      : h('p', { class: 'empty' }, 'Sin paletas. Crea grupos de colores (por ejemplo «Navidad» o «Pastel») para ofrecerlos en los productos personalizables.'));
}

export function paletteEditorView(id: string): HTMLElement {
  if (!isLoaded()) return h('section', {}, h('p', { class: 'empty' }, 'Cargando…'));
  const stored = id === 'nuevo' ? undefined : list('palette').find((d) => d.id === id);
  if (id !== 'nuevo' && !stored) return h('section', {}, h('p', { class: 'empty' }, 'No encuentro esa paleta.'), h('a', { class: 'btn', href: back }, 'Volver'));
  const p = stored ? of(structuredClone(stored.data)) : { id: uuid(), name: '', filamentIDs: [] as string[] };
  const filaments = catalogue().filaments.filter((f) => !f.archived || p.filamentIDs.includes(f.id)).sort((a, b) => filamentName(a).localeCompare(filamentName(b), 'es'));
  return h('section', { 'data-editor': '1' },
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: back }, '‹ Paletas'), h('div', { class: 'head-actions' },
      h('button', { class: 'btn primary', type: 'button', onclick: async () => { await save('palette', p, p.id); location.hash = back; } }, 'Guardar'),
      stored ? h('button', { class: 'btn danger', type: 'button', onclick: async () => { if (confirm('¿Borrar esta paleta?')) { await removeWithUndo(p.id, 'Paleta borrada'); location.hash = back; } } }, 'Borrar') : null)),
    h('div', { class: 'card form' },
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Nombre'), h('input', { type: 'text', value: p.name, oninput: (e: Event) => (p.name = (e.target as HTMLInputElement).value) }))),
    h('div', { class: 'card checks' },
      ...(filaments.length ? filaments.map((f) =>
        h('label', { class: 'field check' },
          h('input', { type: 'checkbox', checked: p.filamentIDs.includes(f.id), onchange: (e: Event) => {
            const on = (e.target as HTMLInputElement).checked;
            p.filamentIDs = on ? [...p.filamentIDs, f.id] : p.filamentIDs.filter((x) => x !== f.id);
          } }),
          h('span', { class: 'swatch small', style: `background:${f.colorHex}` }),
          h('span', {}, filamentName(f), isLowStock(f) ? h('small', { class: 'warn' }, ' · Queda poco') : null)))
        : [h('p', { class: 'muted' }, 'Primero añade filamentos.')])));
}
