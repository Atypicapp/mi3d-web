import type { Opt } from './models';

type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown>;

/** Mientras sea true, la app no se vuelve a dibujar sola (importaciones largas, edición...). */
export const lock = { busy: false };

/** Crea un elemento HTML: h('div', { class: 'x', onclick: fn }, 'texto', otroElemento) */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = String(value);
    else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value as EventListener);
    } else if (key === 'value') (el as unknown as HTMLInputElement).value = String(value);
    else if (key === 'checked') (el as unknown as HTMLInputElement).checked = Boolean(value);
    else el.setAttribute(key, value === true ? '' : String(value));
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const eur = (n: number): string =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(Number.isFinite(n) && Math.abs(n) >= 0.005 ? n : 0);

export const num = (n: number, digits = 1): string =>
  new Intl.NumberFormat('es-ES', { maximumFractionDigits: digits }).format(Number.isFinite(n) ? n : 0);

export const toNum = (v: unknown): number => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

export const duration = (minutes: number): string => {
  const total = Math.round(minutes);
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  if (hh === 0) return `${mm} min`;
  return mm === 0 ? `${hh} h` : `${hh} h ${mm} min`;
};

export const norm = (s: string): string =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// -- Acceso a campos anidados con "supplier.name" ---------------------------------------------

export function getPath(obj: any, path: string): any {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

export function setPath(obj: any, path: string, value: unknown): void {
  const keys = path.split('.');
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (o[keys[i]] == null || typeof o[keys[i]] !== 'object') o[keys[i]] = {};
    o = o[keys[i]];
  }
  o[keys[keys.length - 1]] = value;
}

// -- Formulario emergente --------------------------------------------------------------------

export interface Field {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'color' | 'select' | 'textarea' | 'checkbox' | 'tags' | 'date';
  choices?: Opt[];
  suffix?: string;
  hint?: string;
}

/** Formulario emergente genérico (alta y edición). Edita una copia: solo cambia algo al pulsar Guardar. */
export function openForm<T extends Record<string, any>>(opts: {
  title: string;
  fields: Field[];
  initial: T;
  onSave: (values: T) => Promise<void> | void;
  onDelete?: () => Promise<void> | void;
  extra?: HTMLElement[];
}): void {
  const draft = structuredClone(opts.initial) as T;
  const inputs = new Map<string, HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>();

  const rows = opts.fields.map((f) => {
    const cur = getPath(draft, f.key);
    let input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    if (f.type === 'select') {
      input = h('select', {}, ...(f.choices ?? []).map((o) => h('option', { value: o.value }, o.label)));
      (input as HTMLSelectElement).value = String(cur ?? f.choices?.[0]?.value ?? '');
    } else if (f.type === 'textarea') {
      input = h('textarea', { rows: 3 });
      input.value = String(cur ?? '');
    } else if (f.type === 'color') {
      input = h('input', { type: 'color', value: String(cur || '#888888').slice(0, 7) });
    } else if (f.type === 'checkbox') {
      input = h('input', { type: 'checkbox', checked: Boolean(cur) });
    } else if (f.type === 'tags') {
      input = h('input', { type: 'text', value: Array.isArray(cur) ? cur.join(', ') : '' });
    } else if (f.type === 'date') {
      input = h('input', { type: 'date', value: typeof cur === 'string' ? cur.slice(0, 10) : '' });
    } else if (f.type === 'number') {
      input = h('input', { type: 'text', inputmode: 'decimal', value: cur === undefined || cur === null ? '' : String(cur) });
    } else {
      input = h('input', { type: 'text', value: String(cur ?? '') });
    }
    inputs.set(f.key, input);
    const text = f.label + (f.suffix ? ` (${f.suffix})` : '');
    if (f.type === 'checkbox') {
      return h('label', { class: 'field check' }, input, h('span', {}, text));
    }
    return h(
      'label',
      { class: 'field' },
      h('span', { class: 'field-label' }, text),
      input,
      f.hint ? h('small', { class: 'muted' }, f.hint) : null
    );
  });

  const close = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    lock.busy = false;
  };

  const save = h('button', { class: 'btn primary', type: 'button' }, 'Guardar');
  save.addEventListener('click', async () => {
    for (const f of opts.fields) {
      const el = inputs.get(f.key)!;
      let v: unknown;
      if (f.type === 'number') v = toNum((el as HTMLInputElement).value);
      else if (f.type === 'checkbox') v = (el as HTMLInputElement).checked;
      else if (f.type === 'date') {
        const d = (el as HTMLInputElement).value;
        v = d ? new Date(`${d}T12:00:00Z`).toISOString().replace(/\.\d{3}Z$/, 'Z') : null;
      }
      else if (f.type === 'tags')
        v = (el as HTMLInputElement).value
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
      else v = (el as HTMLInputElement).value.trim();
      setPath(draft, f.key, v);
    }
    save.setAttribute('disabled', '');
    await opts.onSave(draft);
    close();
  });

  const buttons: HTMLElement[] = [h('button', { class: 'btn', type: 'button', onclick: close }, 'Cancelar'), save];
  if (opts.onDelete) {
    buttons.unshift(
      h(
        'button',
        {
          class: 'btn danger',
          type: 'button',
          onclick: async () => {
            if (confirm('¿Borrar? Esta acción no se puede deshacer.')) {
              await opts.onDelete!();
              close();
            }
          }
        },
        'Borrar'
      )
    );
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  const overlay = h(
    'div',
    { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title, onclick: (e: Event) => e.target === overlay && close() },
    h('div', { class: 'sheet' }, h('h2', {}, opts.title), ...rows, ...(opts.extra ?? []), h('div', { class: 'sheet-actions' }, ...buttons))
  );
  lock.busy = true;
  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
  overlay.querySelector<HTMLElement>('input:not([type=checkbox]):not([type=color]), textarea, select')?.focus();
}
