import { removeWithUndo } from '../undo';
import { quickBar } from '../quick';
import { catalogue } from '../data';
import { compute, productCost } from '../engine';
import { uuid } from '../models';
import { allParts, newProduct, productName, productOf, unitPriceFor, volumeUnit, type Product, type VolumePrice } from '../sales';
import { isLoaded, list, save } from '../store';
import { eur, h, norm, num, toNum } from '../ui';
import { imageEl } from '../files';
import { assemblySection } from './assembly';
import { mediaGallery } from './gallery';
import { customizationOf, customizationSummary } from '../custom';

export function productsView(): HTMLElement {
  const all = list('product').map((d) => productOf(d.data as Partial<Product>));
  const state = { q: '', archived: false };
  const body = h('div', { class: 'list' });

  const paint = () => {
    const q = norm(state.q);
    let items = all.filter((p) => p.archived === state.archived);
    if (q) items = items.filter((p) => norm(`${p.name} ${p.sku} ${p.category} ${p.variant}`).includes(q));
    items.sort((a, b) => productName(a).localeCompare(productName(b), 'es'));
    body.replaceChildren();
    if (!items.length) {
      body.append(h('p', { class: 'empty' }, all.length ? 'Sin resultados.' : 'Aún no hay productos. Pulsa «Añadir» o importa tus datos desde Más › Importar.'));
      return;
    }
    for (const p of items) {
      const low = p.lowStockThreshold > 0 && p.stock <= p.lowStockThreshold;
      const row =
        h(
          'a',
          { class: 'row', href: `#/inventario/productos/${p.id}` },
          p.photo ? imageEl(p.photo, 'thumb') : h('span', { class: 'thumb empty' }, '📦'),
          h('span', { class: 'row-main' }, h('strong', {}, productName(p)), h('small', {}, [p.sku, p.variant, p.category].filter(Boolean).join(' · ') || 'Sin referencia')),
          h('span', { class: low ? 'row-side warn' : 'row-side' }, h('strong', {}, eur(p.salePrice)), h('small', {}, `Stock ${num(p.stock, 0)}`))
        );
      body.append(h('div', { class: 'row-group' }, row, quickBar('product', p, productOf, [
        { text: '1 vendido', change: (c) => ({ stock: Math.max(0, c.stock - 1), soldCount: c.soldCount + 1 }), done: `Vendido 1: ${productName(p)}` },
        { text: 'Stock −1', change: (c) => ({ stock: Math.max(0, c.stock - 1) }), done: `${productName(p)}: 1 menos` },
        { text: 'Stock +1', change: (c) => ({ stock: c.stock + 1 }), done: `${productName(p)}: 1 más` }
      ], paint)));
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
  const archived = h('input', {
    type: 'checkbox',
    onchange: (e: Event) => {
      state.archived = (e.target as HTMLInputElement).checked;
      paint();
    }
  });
  paint();
  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('h1', {}, 'Productos'), h('a', { class: 'btn primary', href: '#/inventario/productos/nuevo' }, 'Añadir')),
    h('div', { class: 'toolbar' }, search, h('label', { class: 'toggle' }, archived, 'Archivados')),
    body
  );
}

export function productEditorView(id: string): HTMLElement {
  if (!isLoaded()) return h('section', {}, h('p', { class: 'empty' }, 'Cargando…'));
  const stored = id === 'nuevo' ? undefined : list('product').find((d) => d.id === id);
  const back = '#/inventario/productos';
  if (id !== 'nuevo' && !stored) {
    return h('section', {}, h('p', { class: 'empty' }, 'No encuentro ese producto.'), h('a', { class: 'btn', href: back }, 'Volver'));
  }
  const cat = catalogue();
  const p: Product = stored ? structuredClone(productOf(stored.data as Partial<Product>)) : newProduct();

  const info = h('div', { class: 'card' });
  const paintInfo = () => {
    const parts = allParts(p);
    const cost = productCost(parts, cat);
    const job = p.jobID ? cat.jobs.find((j) => j.id === p.jobID) : undefined;
    const vat = cat.settings.vatPercent;
    const net = p.salePrice / (1 + vat / 100);
    const rows: HTMLElement[] = [
      h('div', { class: 'line' }, h('span', {}, 'Coste de producción'), h('span', {}, parts.length ? eur(cost) : '—')),
      h('div', { class: 'line' }, h('span', {}, `Precio sin IVA (${num(vat, 0)} %)`), h('span', {}, eur(net)))
    ];
    if (parts.length && net > 0) rows.push(h('div', { class: 'line' }, h('span', {}, 'Margen'), h('span', {}, `${eur(net - cost)} (${num(((net - cost) / net) * 100, 0)} %)`)));
    if (job) {
      const calc = compute(job, cat).grossPerPiece;
      rows.push(
        h(
          'div',
          { class: 'line' },
          h('span', {}, `Precio del cálculo: ${eur(calc)}`),
          h(
            'button',
            {
              class: 'btn small',
              type: 'button',
              onclick: () => {
                p.salePrice = Math.round(calc * 100) / 100;
                priceInput.value = String(p.salePrice);
                paintInfo();
              }
            },
            'Usar'
          )
        )
      );
    }
    info.replaceChildren(...rows);
  };

  const textField = (text: string, get: () => string, set: (v: string) => void, type: 'text' | 'url' = 'text'): HTMLElement =>
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, text), h('input', { type, value: get(), oninput: (e: Event) => set((e.target as HTMLInputElement).value) }));
  const numField = (text: string, suffix: string, get: () => number, set: (n: number) => void, after?: () => void): HTMLElement =>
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
          after?.();
        }
      })
    );

  const priceInput = h('input', {
    type: 'text',
    inputmode: 'decimal',
    value: String(p.salePrice),
    oninput: (e: Event) => {
      p.salePrice = toNum((e.target as HTMLInputElement).value);
      paintInfo();
      paintTiers();
    }
  });

  const jobSelect = h(
    'select',
    {
      onchange: (e: Event) => {
        p.jobID = (e.target as HTMLSelectElement).value || null;
        paintInfo();
        assembly.recolor();
      }
    },
    h('option', { value: '' }, '— Sin cálculo —'),
    ...cat.jobs.sort((a, b) => a.name.localeCompare(b.name, 'es')).map((j) => h('option', { value: j.id }, j.name || 'Sin nombre'))
  );
  jobSelect.value = p.jobID ?? '';

  // -- Precios por cantidad --------------------------------------------------------------------
  const tiersBox = h('div', { class: 'stack' });
  const preview = h('small', { class: 'muted' });
  const paintTiers = () => {
    tiersBox.replaceChildren();
    p.volumePrices.forEach((v: VolumePrice, i: number) => {
      tiersBox.append(
        h(
          'div',
          { class: 'subcard' },
          h(
            'div',
            { class: 'two' },
            numField('Desde', 'uds', () => v.minQuantity, (n) => (v.minQuantity = Math.max(1, Math.round(n))), paintPreview),
            numField(v.isPack ? 'Precio del pack' : 'Precio por ud', '€ con IVA', () => v.price, (n) => (v.price = n), paintPreview)
          ),
          h(
            'label',
            { class: 'field check' },
            h('input', {
              type: 'checkbox',
              checked: v.isPack,
              onchange: (e: Event) => {
                v.isPack = (e.target as HTMLInputElement).checked;
                paintTiers();
              }
            }),
            h('span', {}, 'Es el precio del pack completo')
          ),
          h('button', { class: 'btn small danger', type: 'button', onclick: () => { p.volumePrices.splice(i, 1); paintTiers(); } }, 'Quitar')
        )
      );
    });
    tiersBox.append(
      h(
        'button',
        {
          class: 'btn block',
          type: 'button',
          onclick: () => {
            p.volumePrices.push({ id: uuid(), minQuantity: 2, price: 0, isPack: false });
            paintTiers();
          }
        },
        'Añadir precio por cantidad'
      )
    );
    paintPreview();
  };
  const paintPreview = () => {
    const tiers = p.volumePrices.filter((v) => v.price > 0).sort((a, b) => a.minQuantity - b.minQuantity);
    preview.textContent = tiers.length
      ? `1 ud: ${eur(unitPriceFor(p, 1))} · ` + tiers.map((v) => `${v.minQuantity}+ uds: ${eur(volumeUnit(v))}/ud`).join(' · ')
      : 'Sin precios por cantidad.';
  };

  const assembly = assemblySection(p);
  paintInfo();
  paintTiers();

  // -- Piezas (cálculos que forman el producto) ------------------------------------------------
  const partsBox = h('div', { class: 'card' });
  const paintParts = () => {
    const jobs = [...cat.jobs].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    const rows = (p.parts ?? []).map((part, i) => {
      const sel = h('select', { onchange: (e: Event) => { part.jobID = (e.target as HTMLSelectElement).value || null; paintInfo(); } },
        h('option', { value: '' }, '— Elige un cálculo —'), ...jobs.map((j) => h('option', { value: j.id }, j.name || 'Sin nombre')));
      sel.value = part.jobID ?? '';
      return h('div', { class: 'subcard' },
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, `Pieza ${i + 1}`), sel),
        h('div', { class: 'two' },
          numField('Cantidad', 'uds por producto', () => part.quantity, (n) => (part.quantity = Math.max(1, Math.round(n))), paintInfo),
          h('div', { class: 'field' }, h('button', { class: 'btn small danger', type: 'button', onclick: () => { p.parts.splice(i, 1); paintParts(); paintInfo(); } }, 'Quitar'))));
    });
    partsBox.replaceChildren(
      h('p', { class: 'muted' }, (p.parts ?? []).length
        ? 'El coste del producto suma estas piezas. Si no hay ninguna, se usa el cálculo vinculado de arriba.'
        : 'Opcional: para un producto hecho de varias impresiones (por ejemplo, base + tapa), añade cada cálculo como pieza.'),
      ...rows,
      h('button', { class: 'btn block', type: 'button', onclick: () => { p.parts = [...(p.parts ?? []), { id: uuid(), jobID: null, quantity: 1, filamentOverrides: {} }]; paintParts(); } }, 'Añadir pieza'));
  };
  paintParts();

  const actions: HTMLElement[] = [
    h('button', { class: 'btn primary', type: 'button', onclick: async () => { await save('product', p, p.id); location.hash = back; } }, 'Guardar')
  ];
  if (stored) {
    actions.push(
      h('button', { class: 'btn danger', type: 'button', onclick: async () => {
        if (confirm('¿Borrar este producto?')) { await removeWithUndo(p.id, 'Producto borrado'); location.hash = back; }
      } }, 'Borrar')
    );
  }

  return h(
    'section',
    { 'data-editor': '1' },
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: back }, '‹ Productos'), h('div', { class: 'head-actions' }, ...actions)),
    h('h1', { class: 'solo' }, stored ? productName(p) : 'Nuevo producto'),
    h('h3', {}, 'Fotos y vídeos'),
    mediaGallery({
      folder: `products/${p.id}`,
      get: () => p.media ?? [],
      set: (media) => (p.media = media),
      main: () => p.photo,
      setMain: (ref) => (p.photo = ref)
    }),
    h(
      'div',
      { class: 'card form' },
      textField('Nombre', () => p.name, (v) => (p.name = v)),
      h('div', { class: 'two' }, textField('Referencia (SKU)', () => p.sku, (v) => (p.sku = v)), textField('Variante', () => p.variant, (v) => (p.variant = v))),
      textField('Categoría', () => p.category, (v) => (p.category = v)),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Cálculo de coste vinculado'), jobSelect),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Precio de venta (€ con IVA)'), priceInput)
    ),
    info,
    stored
      ? h('div', { class: 'card' },
          h('h3', {}, 'Personalización'),
          h('p', { class: 'muted' }, customizationOf(p).enabled ? customizationSummary(p) || 'Activada.' : 'Sin personalización: se vende tal cual.'),
          h('a', { class: 'btn', href: `#/inventario/personalizar/${p.id}` }, customizationOf(p).enabled ? 'Editar personalización' : 'Personalizar este producto'))
      : null,
    h('h3', {}, 'Montaje 3D'),
    assembly.el,
    h('h3', {}, 'Piezas del producto'),
    partsBox,
    h('h3', {}, 'Precios por cantidad'),
    tiersBox,
    preview,
    h('p', { class: 'muted' }, 'Los productos con la misma referencia antes del guion (por ejemplo BOLA-01 y BOLA-02) suman sus cantidades para aplicar el tramo, o usa un grupo manual.'),
    h(
      'div',
      { class: 'card form' },
      textField('Grupo de precios (opcional)', () => p.volumeGroup, (v) => (p.volumeGroup = v)),
      h(
        'div',
        { class: 'two' },
        numField('Stock', 'uds', () => p.stock, (n) => (p.stock = n)),
        numField('Avisar si queda', 'uds', () => p.lowStockThreshold, (n) => (p.lowStockThreshold = n))
      ),
      textField('Ubicación', () => p.location, (v) => (p.location = v)),
      textField('Diseñador', () => p.designer, (v) => (p.designer = v)),
      textField('Enlace del diseño', () => p.sourceURL, (v) => (p.sourceURL = v), 'url'),
      h(
        'label',
        { class: 'field check' },
        h('input', { type: 'checkbox', checked: p.fewLeft === true, onchange: (e: Event) => (p.fewLeft = (e.target as HTMLInputElement).checked) }),
        h('span', {}, 'Mostrar «Queda poco» en el catálogo', h('small', { class: 'muted' }, ' Para artículos de temporada o sin personalizar. Se ve al actualizar la web.'))
      ),
      h(
        'label',
        { class: 'field check' },
        h('input', { type: 'checkbox', checked: p.archived, onchange: (e: Event) => (p.archived = (e.target as HTMLInputElement).checked) }),
        h('span', {}, 'Archivado')
      ),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Notas'), h('textarea', { rows: 3, value: p.notes, oninput: (e: Event) => (p.notes = (e.target as HTMLTextAreaElement).value) }))
    )
  );
}
