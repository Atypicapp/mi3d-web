import { get, list } from '../store';
import { eur, h, num, toNum } from '../ui';
import { DEFAULT_SETTINGS, SETTINGS_ID, type Filament, type Printer, type Settings } from '../types';

// Estado del formulario (se conserva al cambiar de pestaña dentro de la sesión).
const form = { filament: '', printer: '', grams: '25', hours: '1.5', laborMin: '10', qty: '1' };

export function calculatorView(): HTMLElement {
  const filaments = list<Filament>('filament');
  const printers = list<Printer>('printer');
  const settings: Settings = { ...DEFAULT_SETTINGS, ...(get<Settings>(SETTINGS_ID)?.data ?? {}) };

  if (!filaments.find((f) => f.id === form.filament)) form.filament = filaments[0]?.id ?? '';
  if (!printers.find((p) => p.id === form.printer)) form.printer = printers[0]?.id ?? '';

  const result = h('div', { class: 'result' });

  const compute = () => {
    const fil = filaments.find((f) => f.id === form.filament)?.data;
    const pr = printers.find((p) => p.id === form.printer)?.data;
    const grams = toNum(form.grams);
    const hours = toNum(form.hours);
    const laborMin = toNum(form.laborMin);
    const qty = Math.max(1, Math.round(toNum(form.qty)));

    const material = fil && fil.spoolWeightG > 0 ? (grams * fil.spoolPrice) / fil.spoolWeightG : 0;
    const energy = pr ? (pr.powerW / 1000) * hours * settings.electricityEurKwh : 0;
    const machine = pr && pr.lifetimeH > 0 ? (pr.purchasePrice / pr.lifetimeH + pr.maintenanceEurH) * hours : 0;
    const labor = (laborMin / 60) * settings.laborEurH;
    const base = material + energy + machine + labor;
    const cost = base * (1 + settings.failurePct / 100);

    const tiers = String(settings.tiers)
      .split(',')
      .map((t) => toNum(t))
      .filter((t) => t > 0);

    result.replaceChildren(
      h(
        'div',
        { class: 'card' },
        line('Material', material),
        line('Electricidad', energy),
        line('Desgaste de la máquina', machine),
        line('Mano de obra', labor),
        line(`Fallos (${num(settings.failurePct)} %)`, cost - base),
        h('div', { class: 'line total' }, h('span', {}, 'Coste por pieza'), h('strong', {}, eur(cost)))
      ),
      h('h3', {}, 'Precios sugeridos'),
      h(
        'div',
        { class: 'tiers' },
        ...tiers.map((t) =>
          h(
            'div',
            { class: 'tier' },
            h('small', {}, `+${num(t, 0)} %`),
            h('strong', {}, eur(cost * (1 + t / 100))),
            qty > 1 ? h('small', {}, `${qty} uds: ${eur(cost * (1 + t / 100) * qty)}`) : null
          )
        )
      )
    );
  };

  const input = (key: keyof typeof form, label: string, suffix: string) =>
    h(
      'label',
      { class: 'field' },
      h('span', { class: 'field-label' }, `${label} (${suffix})`),
      h('input', {
        type: 'text',
        inputmode: 'decimal',
        value: form[key],
        oninput: (e: Event) => {
          form[key] = (e.target as HTMLInputElement).value;
          compute();
        }
      })
    );

  const select = (key: 'filament' | 'printer', label: string, opts: { id: string; name: string }[]) => {
    const el = h(
      'select',
      {
        onchange: (e: Event) => {
          form[key] = (e.target as HTMLSelectElement).value;
          compute();
        }
      },
      ...opts.map((o) => h('option', { value: o.id }, o.name || 'Sin nombre'))
    );
    el.value = form[key];
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), el);
  };

  compute();

  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('h1', {}, 'Calculadora')),
    filaments.length === 0 || printers.length === 0
      ? h('p', { class: 'empty' }, 'Añade al menos un filamento y una impresora para calcular costes.')
      : null,
    h(
      'div',
      { class: 'card form' },
      select('filament', 'Filamento', filaments.map((f) => ({ id: f.id, name: f.data.name }))),
      select('printer', 'Impresora', printers.map((p) => ({ id: p.id, name: p.data.name }))),
      input('grams', 'Filamento usado', 'g'),
      input('hours', 'Tiempo de impresión', 'h'),
      input('laborMin', 'Mano de obra', 'min'),
      input('qty', 'Unidades', 'uds')
    ),
    result
  );
}

function line(label: string, value: number): HTMLElement {
  return h('div', { class: 'line' }, h('span', {}, label), h('span', {}, eur(value)));
}
