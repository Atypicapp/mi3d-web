import { list, save } from '../store';
import { removeWithUndo } from '../undo';
import { h, norm, openForm, type Field } from '../ui';
import { quickBar, type QuickAction } from '../quick';
import { sortableTable, viewSwitch, type Column, type TableSort } from './table';

export interface RowInfo {
  title: string;
  subtitle?: string;
  side?: string;
  leading?: HTMLElement;
  bar?: number; // 0..1
  warn?: boolean;
}

export interface CrudConfig<T extends { id: string; archived?: boolean }> {
  kind: string;
  title: string;
  singular: string;
  empty: string;
  newItem: () => T;
  of: (d: Partial<T>) => T;
  fields: Field[];
  row: (item: T) => RowInfo;
  searchText: (item: T) => string;
  sort?: (a: T, b: T) => number;
  hasArchive?: boolean;
  headerExtra?: () => HTMLElement[];
  /** Antes de abrir el formulario de alta se puede preguntar algo (p. ej. tipo de suministro). */
  create?: () => T;
  /** Columnas para verlo como tabla en tablet y ordenador. */
  columns?: Column<T>[];
  /** Botones de un toque en cada fila. */
  quick?: (item: T) => QuickAction<T>[];
}

/** Vista genérica de lista + alta + edición + borrado, con buscador. */
export function crudView<T extends { id: string; archived?: boolean }>(cfg: CrudConfig<T>): HTMLElement {
  const all = list(cfg.kind).map((d) => cfg.of(d.data as Partial<T>));
  const state = { q: '', archived: false };
  const body = h('div', { class: 'list' });
  const sort: TableSort = { col: 0, desc: false };
  const mode = cfg.columns ? viewSwitch(cfg.kind, () => paint()) : null;
  const edit = (item: T) =>
    openForm({
      title: `Editar ${cfg.singular}`,
      fields: cfg.fields,
      initial: item,
      onSave: async (v) => void (await save(cfg.kind, v, v.id)),
      onDelete: () => removeWithUndo(item.id, `Borrado: ${cfg.row(item).title}`)
    });

  const quick = (item: T): HTMLElement | null => {
    const actions = cfg.quick?.(item) ?? [];
    return actions.length ? quickBar(cfg.kind, item, cfg.of, actions, () => paint()) : null;
  };

  const paint = () => {
    const q = norm(state.q);
    let items = all.filter((i) => (cfg.hasArchive ? Boolean(i.archived) === state.archived : true));
    if (q) items = items.filter((i) => norm(cfg.searchText(i)).includes(q));
    if (cfg.sort) items.sort(cfg.sort);
    body.replaceChildren();
    if (items.length === 0) {
      body.append(h('p', { class: 'empty' }, all.length === 0 ? cfg.empty : 'Sin resultados.'));
      return;
    }
    const table = Boolean(mode?.table());
    body.classList.toggle('as-table', table);
    if (table && cfg.columns) {
      const columns = cfg.quick ? [...cfg.columns, { title: 'Rápido', cell: (i: T) => quick(i) ?? '', value: () => 0 }] : cfg.columns;
      body.append(sortableTable(columns, items, sort, edit, paint));
      return;
    }
    for (const item of items) {
      const r = cfg.row(item);
      const bar = quick(item);
      const row =
        h(
          'button',
          {
            class: 'row',
            type: 'button',
            onclick: () => edit(item)
          },
          r.leading ?? null,
          h(
            'span',
            { class: 'row-main' },
            h('strong', {}, r.title),
            r.subtitle ? h('small', {}, r.subtitle) : null,
            r.bar !== undefined ? h('span', { class: r.warn ? 'bar warn' : 'bar' }, h('i', { style: `width:${Math.round(r.bar * 100)}%` })) : null
          ),
          r.side ? h('span', { class: r.warn ? 'row-side warn' : 'row-side' }, r.side) : null
        );
      body.append(bar ? h('div', { class: 'row-group' }, row, bar) : row);
    }
  };

  const search = h('input', {
    type: 'search',
    class: 'search',
    placeholder: 'Buscar…',
    oninput: (e: Event) => {
      state.q = (e.target as HTMLInputElement).value;
      paint();
    }
  });

  const head = h(
    'header',
    { class: 'page-head' },
    h('h1', {}, cfg.title),
    mode?.el ?? null,
    h(
      'button',
      {
        class: 'btn primary',
        type: 'button',
        onclick: () =>
          openForm({
            title: `Nuevo ${cfg.singular}`,
            fields: cfg.fields,
            initial: (cfg.create ?? cfg.newItem)(),
            onSave: async (v) => void (await save(cfg.kind, v, v.id))
          })
      },
      'Añadir'
    )
  );

  const toolbar: HTMLElement[] = [search];
  if (cfg.hasArchive) {
    toolbar.push(
      h(
        'label',
        { class: 'toggle' },
        h('input', {
          type: 'checkbox',
          onchange: (e: Event) => {
            state.archived = (e.target as HTMLInputElement).checked;
            paint();
          }
        }),
        h('span', {}, 'Archivados')
      )
    );
  }

  paint();
  return h('section', {}, head, ...(cfg.headerExtra?.() ?? []), h('div', { class: 'toolbar' }, ...toolbar), body);
}
