type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown>;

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
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(Number.isFinite(n) ? n : 0);

export const num = (n: number, digits = 1): string =>
  new Intl.NumberFormat('es-ES', { maximumFractionDigits: digits }).format(Number.isFinite(n) ? n : 0);

export const toNum = (v: unknown): number => {
  const n = parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

export interface Field {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'color' | 'select' | 'textarea';
  options?: string[];
  step?: string;
  suffix?: string;
}

/** Formulario emergente genérico (alta y edición). */
export function openForm(opts: {
  title: string;
  fields: Field[];
  initial: Record<string, unknown>;
  onSave: (values: Record<string, unknown>) => Promise<void> | void;
  onDelete?: () => Promise<void> | void;
}): void {
  const inputs = new Map<string, HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>();

  const rows = opts.fields.map((f) => {
    const cur = opts.initial[f.key];
    let input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    if (f.type === 'select') {
      input = h(
        'select',
        {},
        ...(f.options ?? []).map((o) => h('option', { value: o, selected: o === cur ? true : undefined }, o))
      );
      (input as HTMLSelectElement).value = String(cur ?? f.options?.[0] ?? '');
    } else if (f.type === 'textarea') {
      input = h('textarea', { rows: 3 });
      input.value = String(cur ?? '');
    } else if (f.type === 'color') {
      input = h('input', { type: 'color', value: String(cur ?? '#888888') });
    } else if (f.type === 'number') {
      input = h('input', { type: 'text', inputmode: 'decimal', value: cur === undefined ? '' : String(cur) });
    } else {
      input = h('input', { type: 'text', value: String(cur ?? '') });
    }
    inputs.set(f.key, input);
    return h(
      'label',
      { class: 'field' },
      h('span', { class: 'field-label' }, f.label + (f.suffix ? ` (${f.suffix})` : '')),
      input
    );
  });

  const close = () => overlay.remove();

  const save = h('button', { class: 'btn primary', type: 'button' }, 'Guardar');
  save.addEventListener('click', async () => {
    const values: Record<string, unknown> = { ...opts.initial };
    for (const f of opts.fields) {
      const el = inputs.get(f.key)!;
      values[f.key] = f.type === 'number' ? toNum(el.value) : el.value.trim();
    }
    save.setAttribute('disabled', '');
    await opts.onSave(values);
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

  const overlay = h(
    'div',
    { class: 'overlay', onclick: (e: Event) => e.target === overlay && close() },
    h('div', { class: 'sheet' }, h('h2', {}, opts.title), ...rows, h('div', { class: 'sheet-actions' }, ...buttons))
  );
  document.body.append(overlay);
}
