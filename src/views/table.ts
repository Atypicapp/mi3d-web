import { h } from '../ui';

export interface Column<T> {
  title: string;
  /** Lo que se ve en la celda. */
  cell: (item: T) => string | Node;
  /** Por lo que se ordena. */
  value: (item: T) => string | number;
  num?: boolean;
}

export interface TableSort { col: number; desc: boolean }

/** Tabla con columnas ordenables (para el ordenador). `sort` se conserva entre redibujados. */
export function sortableTable<T>(columns: Column<T>[], items: T[], sort: TableSort, open: (item: T) => void, repaint: () => void): HTMLElement {
  const rows = [...items];
  const col = columns[sort.col];
  if (col) {
    rows.sort((a, b) => {
      const x = col.value(a);
      const y = col.value(b);
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'es', { numeric: true });
      return sort.desc ? -r : r;
    });
  }
  return h('div', { class: 'table-wrap' },
    h('table', { class: 'table' },
      h('thead', {}, h('tr', {}, ...columns.map((c, i) =>
        h('th', { class: c.num ? 'num' : '', ...(sort.col === i ? { 'aria-sort': sort.desc ? 'descending' : 'ascending' } : {}) },
          h('button', { type: 'button', onclick: () => { sort.desc = sort.col === i ? !sort.desc : false; sort.col = i; repaint(); } },
            c.title, sort.col === i ? (sort.desc ? ' ↓' : ' ↑') : ''))))),
      h('tbody', {}, ...rows.map((item) =>
        h('tr', { tabindex: '0', onclick: () => open(item), onkeydown: (e: Event) => { if ((e as KeyboardEvent).key === 'Enter') open(item); } },
          ...columns.map((c) => h('td', { class: c.num ? 'num' : '' }, c.cell(item))))))));
}

/** Preferencia «lista o tabla» de este dispositivo. */
export function viewSwitch(key: string, onChange: (table: boolean) => void): { el: HTMLElement; table: () => boolean } {
  const storage = `mi3d-tabla-${key}`;
  let table = false;
  try { table = localStorage.getItem(storage) === '1'; } catch { /* sin almacenamiento */ }
  const el = h('button', { class: 'btn view-switch', type: 'button' });
  const label = () => (el.textContent = table ? 'Ver en lista' : 'Ver en tabla');
  el.addEventListener('click', () => {
    table = !table;
    try { localStorage.setItem(storage, table ? '1' : '0'); } catch { /* sin almacenamiento */ }
    label();
    onChange(table);
  });
  label();
  // En el móvil no hay sitio para columnas: allí siempre es lista.
  return { el, table: () => table && window.innerWidth >= 768 };
}
