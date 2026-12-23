import { newProduct } from '../sales';
import { toast } from '../toast';
import { removeWithUndo } from '../undo';
import { pickSlicerFile } from './slicer';
import { catalogue } from '../data';
import { compute } from '../engine';
import { imageEl } from '../files';
import {
  FILAMENT_TYPES,
  PRICE_TIERS,
  PROFIT_MODES,
  ROUNDINGS,
  SUPPLY_CATEGORIES,
  filamentName,
  jobOf,
  jobTotalGrams,
  label,
  newJob,
  newMaterial,
  supplyName,
  uuid,
  type ExtraCost,
  type MaterialUse,
  type PrintJob,
  type SupplyUse
} from '../models';
import { isLoaded, list, save } from '../store';
import { duration, eur, h, norm, num, toNum } from '../ui';

// ---------------------------------------------------------------------------------------------
// Lista de cálculos
// ---------------------------------------------------------------------------------------------

export function jobsView(): HTMLElement {
  const cat = catalogue();
  const all = cat.jobs.slice().sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const body = h('div', { class: 'list' });
  let q = '';

  const paint = () => {
    const needle = norm(q);
    const items = needle ? all.filter((j) => norm(`${j.name} ${j.folder} ${j.notes}`).includes(needle)) : all;
    body.replaceChildren();
    if (items.length === 0) {
      body.append(h('p', { class: 'empty' }, all.length === 0 ? 'Aún no hay cálculos. Crea el primero o importa tus datos desde Más › Importar.' : 'Sin resultados.'));
      return;
    }
    let lastFolder: string | null = null;
    for (const j of items) {
      if (j.folder !== lastFolder && all.some((x) => x.folder)) {
        body.append(h('h3', {}, j.folder || 'Sin carpeta'));
        lastFolder = j.folder;
      }
      const b = compute(j, cat);
      body.append(
        h(
          'a',
          { class: 'row', href: `#/calcular/${j.id}` },
          j.thumbnail ? imageEl(j.thumbnail, 'thumb') : h('span', { class: 'thumb empty' }, '🧊'),
          h(
            'span',
            { class: 'row-main' },
            h('strong', {}, j.name || 'Sin nombre'),
            h('small', {}, `${j.pieces} ud · ${duration(j.printMinutes)} · ${num(jobTotalGrams(j), 0)} g`)
          ),
          h('span', { class: 'row-side' }, h('strong', {}, eur(b.grossPerPiece)), h('small', {}, '/ud'))
        )
      );
    }
  };

  const search = h('input', {
    type: 'search',
    class: 'search',
    placeholder: 'Buscar…',
    oninput: (e: Event) => {
      q = (e.target as HTMLInputElement).value;
      paint();
    }
  });

  paint();
  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('h1', {}, 'Calcular'), h('div', { class: 'head-actions' }, h('button', { class: 'btn', type: 'button', onclick: pickSlicerFile }, 'Importar 3MF'), h('a', { class: 'btn primary', href: '#/calcular/nuevo' }, 'Nuevo'))),
    h('div', { class: 'toolbar' }, search),
    body
  );
}

// ---------------------------------------------------------------------------------------------
// Editor de un cálculo (con el resultado en vivo)
// ---------------------------------------------------------------------------------------------

export function jobEditorView(id: string): HTMLElement {
  if (!isLoaded()) return h('section', {}, h('p', { class: 'empty' }, 'Cargando…'));
  const cat = catalogue();
  const stored = id === 'nuevo' ? undefined : list('job').find((d) => d.id === id);
  if (id !== 'nuevo' && !stored) {
    return h('section', {}, h('p', { class: 'empty' }, 'No encuentro ese cálculo.'), h('a', { class: 'btn', href: '#/calcular' }, 'Volver'));
  }

  const defaultPrinter = cat.settings.defaultPrinterID ?? cat.printers[0]?.id ?? null;
  const job: PrintJob = stored ? structuredClone(jobOf(stored.data, cat.settings)) : newJob(cat.settings, defaultPrinter);
  const result = h('div', { class: 'result' });
  const headPrice = h('strong', { class: 'head-price', 'aria-live': 'polite' });

  // -- Resultado -----------------------------------------------------------------------------
  const line = (text: string, value: number, strong = false) =>
    h('div', { class: strong ? 'line total' : 'line' }, h('span', {}, text), h(strong ? 'strong' : 'span', {}, eur(value)));

  const paintResult = () => {
    const c = { ...cat, jobs: cat.jobs.filter((j) => j.id !== job.id).concat(job) };
    const b = compute(job, c);
    const pieces = Math.max(job.pieces || 1, 1);
    const lines: HTMLElement[] = [
      line('Material', b.material),
      line('Electricidad', b.energy),
      line('Máquina (amortización y mantenimiento)', b.machine),
      line(`Margen por fallos (${num(job.failurePercent)} %)`, b.failure),
      line('Mano de obra', b.labor)
    ];
    if (b.extras) lines.push(line('Costes extra', b.extras));
    if (b.supplies) lines.push(line('Ferretería y embalaje', b.supplies));
    if (b.overhead) lines.push(line('Gastos fijos', b.overhead));
    if (b.components) lines.push(line('Piezas que lo forman (por ud)', b.components));
    lines.push(line(pieces > 1 ? `Coste por pieza (de ${eur(b.totalCost)})` : 'Coste', b.costPerPiece, true));

    headPrice.textContent = `${eur(b.grossPerPiece)}${pieces > 1 ? ' / pieza' : ''}`;
    result.replaceChildren(
      h('div', { class: 'card' }, ...lines),
      h(
        'div',
        { class: 'card price' },
        h('small', {}, pieces > 1 ? 'Precio por pieza' : 'Precio'),
        h('strong', { class: 'big' }, eur(b.grossPerPiece)),
        h('div', { class: 'line' }, h('span', {}, 'Sin IVA'), h('span', {}, eur(b.netPerPiece))),
        h('div', { class: 'line' }, h('span', {}, 'IVA'), h('span', {}, eur(b.vatPerPiece))),
        job.feePercent > 0 || job.feeFixed > 0 ? h('div', { class: 'line' }, h('span', {}, 'Comisiones'), h('span', {}, eur(b.feesPerPiece))) : null,
        h('div', { class: 'line' }, h('span', {}, 'Beneficio por pieza'), h('span', {}, `${eur(b.profitPerPiece)} (${num(b.marginPercent, 0)} %)`)),
        pieces > 1
          ? h('div', { class: 'line total' }, h('span', {}, `Total ${pieces} ud`), h('strong', {}, `${eur(b.totalGross)} · beneficio ${eur(b.totalProfit)}`))
          : null
      ),
      h('h3', {}, 'Precios sugeridos por pieza'),
      h(
        'div',
        { class: 'tiers' },
        ...PRICE_TIERS.map((t) => {
          const tb = compute(job, c, t.percent);
          return h('div', { class: 'tier' }, h('small', {}, `${t.name} · ${t.percent} %`), h('strong', {}, eur(tb.grossPerPiece)));
        })
      )
    );
  };

  // -- Campos --------------------------------------------------------------------------------
  const numField = (text: string, suffix: string, get: () => number, set: (n: number) => void): HTMLElement =>
    h(
      'label',
      { class: 'field' },
      h('span', { class: 'field-label' }, `${text} (${suffix})`),
      h('input', {
        type: 'text',
        inputmode: 'decimal',
        value: String(get()),
        oninput: (e: Event) => {
          set(toNum((e.target as HTMLInputElement).value));
          paintResult();
        }
      })
    );

  const selectField = (text: string, options: { value: string; label: string }[], get: () => string, set: (v: string) => void, after?: () => void): HTMLElement => {
    const el = h(
      'select',
      {
        onchange: (e: Event) => {
          set((e.target as HTMLSelectElement).value);
          paintResult();
          after?.();
        }
      },
      ...options.map((o) => h('option', { value: o.value }, o.label))
    );
    el.value = get();
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, text), el);
  };

  const checkField = (text: string, get: () => boolean, set: (v: boolean) => void): HTMLElement =>
    h(
      'label',
      { class: 'field check' },
      h('input', {
        type: 'checkbox',
        checked: get(),
        onchange: (e: Event) => {
          set((e.target as HTMLInputElement).checked);
          paintResult();
        }
      }),
      h('span', {}, text)
    );

  // -- Listas editables ----------------------------------------------------------------------
  const filamentOptions = [{ value: '', label: '— Precio manual —' }].concat(
    cat.filaments
      .filter((f) => !f.archived || job.materials.some((m) => m.filamentID === f.id))
      .sort((a, b) => (a.brand + filamentName(a)).localeCompare(b.brand + filamentName(b), 'es'))
      .map((f) => ({ value: f.id, label: `${[f.brand, filamentName(f)].filter(Boolean).join(' ')} (${label(FILAMENT_TYPES, f.type)})` }))
  );

  const materialsBox = h('div', { class: 'stack' });
  const paintMaterials = () => {
    materialsBox.replaceChildren();
    job.materials.forEach((m: MaterialUse, i: number) => {
      const f = m.filamentID ? cat.filaments.find((x) => x.id === m.filamentID) : undefined;
      materialsBox.append(
        h(
          'div',
          { class: 'subcard' },
          h('div', { class: 'subcard-head' }, h('span', { class: 'swatch small', style: `background:${f?.colorHex ?? m.colorHex}` }), h('strong', {}, m.part || m.label || `Material ${i + 1}`),
            h('button', { class: 'btn small danger', type: 'button', onclick: () => { job.materials.splice(i, 1); paintMaterials(); paintResult(); } }, 'Quitar')),
          selectField('Filamento', filamentOptions, () => m.filamentID ?? '', (v) => {
            m.filamentID = v || null;
            const nf = cat.filaments.find((x) => x.id === v);
            if (nf) {
              m.colorHex = nf.colorHex;
              m.type = label(FILAMENT_TYPES, nf.type);
              m.label = [nf.brand, filamentName(nf)].filter(Boolean).join(' ');
            }
          }, paintMaterials),
          numField('Gramos', 'g', () => m.grams, (n) => (m.grams = n)),
          m.filamentID ? null : numField('Precio', '€/kg', () => m.manualPricePerKg, (n) => (m.manualPricePerKg = n))
        )
      );
    });
    materialsBox.append(
      h('button', { class: 'btn block', type: 'button', onclick: () => { job.materials.push(newMaterial()); paintMaterials(); } }, 'Añadir material')
    );
  };

  const extrasBox = h('div', { class: 'stack' });
  const paintExtras = () => {
    extrasBox.replaceChildren();
    job.extras.forEach((e: ExtraCost, i: number) => {
      extrasBox.append(
        h(
          'div',
          { class: 'subcard' },
          h(
            'label',
            { class: 'field' },
            h('span', { class: 'field-label' }, 'Concepto'),
            h('input', { type: 'text', value: e.name, oninput: (ev: Event) => (e.name = (ev.target as HTMLInputElement).value) })
          ),
          numField('Importe', '€', () => e.amount, (n) => (e.amount = n)),
          checkField('Por cada pieza', () => e.perPiece, (v) => (e.perPiece = v)),
          h('button', { class: 'btn small danger', type: 'button', onclick: () => { job.extras.splice(i, 1); paintExtras(); paintResult(); } }, 'Quitar')
        )
      );
    });
    extrasBox.append(
      h('button', { class: 'btn block', type: 'button', onclick: () => { job.extras.push({ id: uuid(), name: '', amount: 0, perPiece: true }); paintExtras(); } }, 'Añadir coste extra')
    );
  };

  const supplyOptions = [{ value: '', label: '— Elige —' }].concat(
    cat.supplies.filter((s) => !s.archived).map((s) => ({ value: s.id, label: `${supplyName(s)} ${s.variant}`.trim() + ` · ${label(SUPPLY_CATEGORIES, s.category)}` }))
  );
  const suppliesBox = h('div', { class: 'stack' });
  const paintSupplies = () => {
    suppliesBox.replaceChildren();
    job.supplies.forEach((u: SupplyUse, i: number) => {
      suppliesBox.append(
        h(
          'div',
          { class: 'subcard' },
          selectField('Suministro', supplyOptions, () => u.supplyID ?? '', (v) => (u.supplyID = v || null)),
          numField('Cantidad', 'uds', () => u.quantity, (n) => (u.quantity = n)),
          checkField('Por cada pieza', () => u.perPiece, (v) => (u.perPiece = v)),
          h('button', { class: 'btn small danger', type: 'button', onclick: () => { job.supplies.splice(i, 1); paintSupplies(); paintResult(); } }, 'Quitar')
        )
      );
    });
    suppliesBox.append(
      h('button', { class: 'btn block', type: 'button', onclick: () => { job.supplies.push({ id: uuid(), supplyID: null, quantity: 1, perPiece: true }); paintSupplies(); } }, 'Añadir ferretería o embalaje')
    );
  };

  paintMaterials();
  paintExtras();
  paintSupplies();
  paintResult();

  // -- Acciones ------------------------------------------------------------------------------
  const actions: HTMLElement[] = [
    h('button', { class: 'btn primary', type: 'button', onclick: async () => { await save('job', job, job.id); location.hash = '#/calcular'; } }, 'Guardar')
  ];
  if (stored) {
    actions.push(
      h('button', { class: 'btn', type: 'button', onclick: async () => {
        const copy = { ...structuredClone(job), id: uuid(), name: `${job.name} (copia)`, timesPrinted: 0, materials: job.materials.map((m) => ({ ...m, id: uuid() })) };
        await save('job', copy, copy.id);
        location.hash = `#/calcular/${copy.id}`;
      } }, 'Duplicar'),
      h('button', { class: 'btn danger', type: 'button', onclick: async () => {
        if (confirm('¿Borrar este cálculo?')) { await removeWithUndo(job.id, 'Cálculo borrado'); location.hash = '#/calcular'; }
      } }, 'Borrar')
    );
  }

  const createProduct = async () => {
    if (list('product').some((d) => d.data.jobID === job.id) && !confirm('Ya hay un producto con este cálculo. ¿Crear otro?')) return;
    await save('job', job, job.id);
    const product = { ...newProduct(), name: job.name.trim() || 'Producto nuevo', jobID: job.id, photo: job.thumbnail ?? null, salePrice: Math.round(compute(job, catalogue()).grossPerPiece * 100) / 100 };
    await save('product', product, product.id);
    toast('Producto creado. Revisa la foto y el precio.');
    location.hash = `#/inventario/productos/${product.id}`;
  };

  const printerOptions = [{ value: '', label: 'Sin impresora' }].concat(cat.printers.map((p) => ({ value: p.id, label: p.name || p.model })));
  const durationNote = h('small', { class: 'muted' }, duration(job.printMinutes));

  return h(
    'section',
    { 'data-editor': '1' },
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/calcular' }, '‹ Cálculos'), headPrice, h('div', { class: 'head-actions' }, ...actions)),
    h('h1', { class: 'solo' }, stored ? job.name || 'Cálculo' : 'Nuevo cálculo'),
    h('button', { class: 'btn block', type: 'button', onclick: () => void createProduct() }, 'Crear producto con este cálculo'),
    h('div', { class: 'card form' },
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Nombre'),
        h('input', { type: 'text', value: job.name, oninput: (e: Event) => (job.name = (e.target as HTMLInputElement).value) })),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Carpeta'),
        h('input', { type: 'text', value: job.folder, oninput: (e: Event) => (job.folder = (e.target as HTMLInputElement).value) })),
      selectField('Impresora', printerOptions, () => job.printerID ?? '', (v) => (job.printerID = v || null)),
      h('div', { class: 'two' },
        numField('Tiempo de impresión', 'min', () => job.printMinutes, (n) => { job.printMinutes = n; durationNote.textContent = duration(n); }),
        numField('Piezas', 'uds', () => job.pieces, (n) => (job.pieces = Math.max(1, Math.round(n))))
      ),
      durationNote,
      h('div', { class: 'two' },
        numField('Preparación', 'min', () => job.prepMinutes, (n) => (job.prepMinutes = n)),
        numField('Acabado', 'min', () => job.postMinutes, (n) => (job.postMinutes = n))
      )
    ),
    h('h3', {}, 'Material'), materialsBox,
    h('h3', {}, 'Ferretería y embalaje'), suppliesBox,
    h('h3', {}, 'Costes extra'), extrasBox,
    h('h3', {}, 'Precio'),
    h('div', { class: 'card form' },
      numField('Margen por fallos', '%', () => job.failurePercent, (n) => (job.failurePercent = n)),
      selectField('Cálculo del beneficio', PROFIT_MODES, () => job.profitMode, (v) => (job.profitMode = v)),
      numField('Beneficio', '%', () => job.profitPercent, (n) => (job.profitPercent = n)),
      checkField('Aplicar IVA', () => job.applyVAT, (v) => (job.applyVAT = v)),
      numField('IVA', '%', () => job.vatPercent, (n) => (job.vatPercent = n)),
      h('div', { class: 'two' },
        numField('Comisión de venta', '%', () => job.feePercent, (n) => (job.feePercent = n)),
        numField('Comisión fija', '€', () => job.feeFixed, (n) => (job.feeFixed = n))
      ),
      selectField('Redondeo', ROUNDINGS, () => job.rounding, (v) => (job.rounding = v)),
      numField('Precio mínimo del pedido', '€', () => job.minimumPrice, (n) => (job.minimumPrice = n))
    ),
    (job.components ?? []).length
      ? h('p', { class: 'muted' }, `Este cálculo incluye ${job.components.length} pieza(s) de otros cálculos; se tienen en cuenta en el coste. Su edición llegará en una fase posterior.`)
      : null,
    h('h3', {}, 'Resultado'),
    result,
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Notas'),
      h('textarea', { rows: 3, value: job.notes, oninput: (e: Event) => (job.notes = (e.target as HTMLTextAreaElement).value) }))
  );
}
