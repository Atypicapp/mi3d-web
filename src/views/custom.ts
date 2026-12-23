import { catalogue } from '../data';
import { filamentName, isLowStock, uuid, type Filament } from '../models';
import { isLoaded, list, save } from '../store';
import { h, toNum } from '../ui';
import { imageEl, uploadBlob } from '../files';
import { jpegFlat } from '../catalogweb';
import {
  applyFicha, customizationOf, newSlot, optionName, parseFicha, slotName, slotOptions, suggestedSlots,
  type ColorSlot, type CustomOption, type CustomText, type OptionChoice, type ProductCustomization
} from '../custom';

const back = '#/inventario/productos';

/** Editor de personalización de un producto (colores por pieza, textos, listas de opciones, generador). */
export function customEditorView(id: string): HTMLElement {
  if (!isLoaded()) return h('section', {}, h('p', { class: 'empty' }, 'Cargando…'));
  const stored = list('product').find((d) => d.id === id);
  if (!stored) return h('section', {}, h('p', { class: 'empty' }, 'No encuentro ese producto.'), h('a', { class: 'btn', href: back }, 'Volver'));
  const p = structuredClone(stored.data) as Record<string, any>;
  const cz: ProductCustomization = customizationOf(p as never);
  const filaments = catalogue().filaments.filter((f) => !f.archived).sort((a, b) => filamentName(a).localeCompare(filamentName(b), 'es'));
  const palettes = list('palette');
  const low = (f: Filament): string => (isLowStock(f) ? ' · Queda poco' : '');
  const msg = h('p', { class: 'muted' });
  const body = h('div', { class: 'stack' });

  const text = (label: string, get: () => string, set: (v: string) => void, hint = ''): HTMLElement =>
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, label),
      h('input', { type: 'text', value: get(), oninput: (e: Event) => set((e.target as HTMLInputElement).value) }),
      hint ? h('small', { class: 'muted' }, hint) : null);
  const check = (label: string, get: () => boolean, set: (v: boolean) => void): HTMLElement =>
    h('label', { class: 'field check' }, h('input', { type: 'checkbox', checked: get(), onchange: (e: Event) => set((e.target as HTMLInputElement).checked) }), h('span', {}, label));
  const select = (label: string, options: [string, string][], get: () => string, set: (v: string) => void): HTMLElement => {
    const s = h('select', { onchange: (e: Event) => set((e.target as HTMLSelectElement).value) }, ...options.map(([v, l]) => h('option', { value: v }, l)));
    s.value = get();
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), s);
  };
  const slotChoices = (sl: ColorSlot): [string, string][] => slotOptions(sl).map((f): [string, string] => [f.id, filamentName(f) + low(f)]);
  const filamentOptions = (): [string, string][] => [['', '— Ninguno —'], ...filaments.map((f): [string, string] => [f.id, filamentName(f) + low(f)])];

  // -- Piezas de color --------------------------------------------------------------------------
  const slotCard = (s: ColorSlot, i: number): HTMLElement => {
    const card = h('div', { class: 'subcard' });
    const paint = () => {
      const rows: (HTMLElement | null)[] = [
        h('div', { class: 'two' },
          text('Nombre de la pieza', () => s.name, (v) => (s.name = v)),
          select('Quién elige el color', [['fixed', 'Color fijo'], ['choice', 'El cliente elige']], () => s.mode, (v) => { s.mode = v as ColorSlot['mode']; paint(); })),
        s.mode === 'fixed'
          ? select('Filamento', filamentOptions(), () => s.fixedFilamentID ?? '', (v) => { s.fixedFilamentID = v || null; s.defaultFilamentID = v || null; s.filamentIDs = v ? [v] : []; })
          : h('details', {},
              h('summary', {}, `Colores que se ofrecen (${s.filamentIDs.length + s.paletteIDs.length})`),
              h('div', { class: 'checks' }, ...filaments.map((f) =>
                h('label', { class: 'field check' },
                  h('input', { type: 'checkbox', checked: s.filamentIDs.includes(f.id), onchange: (e: Event) => {
                    const on = (e.target as HTMLInputElement).checked;
                    s.filamentIDs = on ? [...s.filamentIDs, f.id] : s.filamentIDs.filter((x) => x !== f.id);
                  } }),
                  h('span', {}, filamentName(f), isLowStock(f) ? h('small', { class: 'warn' }, ' · Queda poco') : null))),
                ...(palettes.length ? [h('h4', {}, 'Paletas')] : []),
                ...palettes.map((d) => h('label', { class: 'field check' },
                  h('input', { type: 'checkbox', checked: s.paletteIDs.includes(d.id), onchange: (e: Event) => {
                    const on = (e.target as HTMLInputElement).checked;
                    s.paletteIDs = on ? [...s.paletteIDs, d.id] : s.paletteIDs.filter((x) => x !== d.id);
                  } }),
                  h('span', {}, String((d.data as Record<string, unknown>).name ?? 'Paleta')))))),
        s.mode === 'choice' ? select('Color por defecto', filamentOptions(), () => s.defaultFilamentID ?? '', (v) => (s.defaultFilamentID = v || null)) : null,
        h('div', { class: 'two' },
          h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Color en la foto'),
            h('input', { type: 'color', value: (s.previewHex || '#cccccc').slice(0, 7), oninput: (e: Event) => (s.previewHex = (e.target as HTMLInputElement).value.toUpperCase()) })),
          text('Variable del .scad', () => s.scadVar, (v) => (s.scadVar = v), 'Opcional: si el generador la usa para este color.')),
        h('p', { class: 'muted' }, 'Foto de la pieza (opcional): el cliente la ve junto a sus colores.'),
        s.image ? imageEl(s.image, 'cover-prev') : null,
        h('div', { class: 'toolbar' },
          h('label', { class: 'btn small' }, s.image ? 'Cambiar foto' : 'Añadir foto', h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e: Event) => {
            const f = (e.target as HTMLInputElement).files?.[0];
            if (!f) return;
            msg.textContent = 'Subiendo foto…';
            try {
              s.image = await uploadBlob(`img/${p.id}/piezas/${s.id}.jpg`, await jpegFlat(f, 900, 0.82));
              msg.textContent = '';
              paint();
            } catch (err) { msg.textContent = `No se pudo subir la foto: ${(err as Error).message}`; }
          } })),
          s.image ? h('button', { class: 'btn small', type: 'button', onclick: () => { s.image = null; paint(); } }, 'Quitar foto') : null),
        h('button', { class: 'btn small danger', type: 'button', onclick: () => { cz.slots.splice(i, 1); paintAll(); } }, 'Quitar pieza')
      ];
      card.replaceChildren(...(rows.filter(Boolean) as HTMLElement[]));
    };
    paint();
    return card;
  };

  // -- Textos -----------------------------------------------------------------------------------
  const textCard = (t: CustomText, i: number): HTMLElement =>
    h('div', { class: 'subcard' },
      h('div', { class: 'two' }, text('Pregunta al cliente', () => t.label, (v) => (t.label = v)), text('Ejemplo', () => t.placeholder, (v) => (t.placeholder = v))),
      h('div', { class: 'two' },
        text('Máximo de caracteres', () => String(t.maxLength), (v) => (t.maxLength = Math.max(1, Math.round(toNum(v) || 1)))),
        text('Variable del .scad', () => t.scadVar, (v) => (t.scadVar = v))),
      check('Obligatorio', () => t.required, (v) => (t.required = v)),
      h('button', { class: 'btn small danger', type: 'button', onclick: () => { cz.texts.splice(i, 1); paintAll(); } }, 'Quitar'));

  // -- Listas de opciones ------------------------------------------------------------------------
  const choiceRow = (o: CustomOption, c: OptionChoice, j: number): HTMLElement => {
    const row = h('div', { class: 'subcard' });
    const paint = () => row.replaceChildren(
      h('div', { class: 'two' }, text('Nombre', () => c.name, (v) => (c.name = v)), text('Valor para el generador', () => c.value, (v) => (c.value = v), 'Vacío = el nombre.')),
      c.image ? imageEl(c.image, 'cover-prev') : h('p', { class: 'muted' }, 'Sin foto.'),
      h('div', { class: 'toolbar' },
        h('label', { class: 'btn small' }, 'Foto', h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e: Event) => {
          const f = (e.target as HTMLInputElement).files?.[0];
          if (!f) return;
          msg.textContent = 'Subiendo foto…';
          try {
            c.image = await uploadBlob(`img/${p.id}/opciones/${c.id}.jpg`, await jpegFlat(f, 900, 0.82));
            msg.textContent = '';
            paint();
          } catch (err) { msg.textContent = `No se pudo subir la foto: ${(err as Error).message}`; }
        } })),
        c.image ? h('button', { class: 'btn small', type: 'button', onclick: () => { c.image = null; paint(); } }, 'Quitar foto') : null,
        h('button', { class: 'btn small', type: 'button', onclick: () => { o.defaultChoiceID = c.id; paintAll(); } }, o.defaultChoiceID === c.id || (!o.defaultChoiceID && j === 0) ? '★ Por defecto' : 'Poner por defecto'),
        h('button', { class: 'btn small danger', type: 'button', onclick: () => { o.choices.splice(j, 1); paintAll(); } }, 'Quitar')));
    paint();
    return row;
  };
  const optionCard = (o: CustomOption, i: number): HTMLElement =>
    h('div', { class: 'card' },
      h('div', { class: 'two' }, text('Título de la lista', () => o.label, (v) => (o.label = v)), text('Variable del .scad', () => o.scadVar, (v) => (o.scadVar = v))),
      ...o.choices.map((c, j) => choiceRow(o, c, j)),
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn small', type: 'button', onclick: () => { o.choices.push({ id: uuid().toUpperCase(), name: '', value: '', image: null, colors: {}, zone: [] }); paintAll(); } }, 'Añadir opción'),
        h('button', { class: 'btn small danger', type: 'button', onclick: () => { if (confirm(`¿Quitar la lista «${optionName(o)}»?`)) { cz.options.splice(i, 1); paintAll(); } } }, 'Quitar lista')));

  const paintAll = () => {
    const scadVars = (arr: { scadVar: string }[]): [string, string][] => [['', '— Ninguno —'], ...arr.filter((x) => x.scadVar.trim()).map((x): [string, string] => [x.scadVar.trim(), x.scadVar.trim()])];
    body.replaceChildren(
      h('div', { class: 'card form' },
        check('Este producto es personalizable', () => cz.enabled, (v) => (cz.enabled = v)),
        check('Mostrar vista previa con los colores elegidos', () => cz.livePreview, (v) => (cz.livePreview = v)),
        check('Pedir notas para el estudio', () => cz.askNotes, (v) => (cz.askNotes = v))),
      h('div', { class: 'card' },
        h('h3', {}, 'Ficha del generador'),
        h('p', { class: 'muted' }, 'Elige el archivo «proyecto.i3d.json» que crea el generador: rellena listas, fotos, textos y valores fijos. Conserva los nombres que ya hayas puesto.'),
        h('label', { class: 'btn' }, 'Importar ficha', h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async (e: Event) => {
          const f = (e.target as HTMLInputElement).files?.[0];
          if (!f) return;
          msg.textContent = 'Leyendo ficha…';
          try {
            const ficha = parseFicha(await f.text());
            msg.textContent = 'Importando fotos…';
            msg.textContent = 'Ficha importada: ' + (await applyFicha(ficha, cz, String(p.id))) + ' Pulsa Guardar.';
            paintAll();
          } catch (err) { msg.textContent = `No se pudo importar: ${(err as Error).message}`; }
        } }))),
      h('h2', {}, 'Colores por pieza'),
      ...cz.slots.map((s, i) => slotCard(s, i)),
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn', type: 'button', onclick: () => { cz.slots.push(newSlot()); paintAll(); } }, 'Añadir pieza'),
        h('button', { class: 'btn', type: 'button', onclick: () => {
          const known = new Set(cz.slots.map((s) => s.materialKey).filter(Boolean));
          const fresh = suggestedSlots(p as never).filter((s) => !known.has(s.materialKey));
          cz.slots.push(...fresh);
          msg.textContent = fresh.length ? `Añadidas ${fresh.length} pieza(s) del cálculo.` : 'No hay piezas nuevas en el cálculo.';
          paintAll();
        } }, 'Leer del cálculo')),
      h('h2', {}, 'Combinaciones de colores'),
      ...(cz.slots.some((x) => x.mode === 'choice') ? [] : [h('p', { class: 'muted' }, 'Las combinaciones ponen un color a cada pieza que el cliente puede elegir. Primero marca alguna pieza como «El cliente elige».')]),
      ...(cz.slots.some((x) => x.mode === 'choice')
        ? [
            select('Cómo se elige el color', [['free', 'Pieza a pieza'], ['combosOnly', 'Solo combinaciones'], ['both', 'Combinaciones o pieza a pieza']], () => cz.comboMode, (v) => (cz.comboMode = v as ProductCustomization['comboMode'])),
            ...cz.combos.map((cb, i) =>
              h('div', { class: 'subcard' },
                text('Nombre de la combinación', () => cb.name, (v) => (cb.name = v)),
                ...cz.slots.filter((x) => x.mode === 'choice').map((sl) =>
                  select(slotName(sl), [['', '— Sin definir —'], ...slotChoices(sl)], () => cb.colors[sl.id] ?? '', (v) => { if (v) cb.colors[sl.id] = v; else delete cb.colors[sl.id]; })),
                h('button', { class: 'btn small danger', type: 'button', onclick: () => { cz.combos.splice(i, 1); paintAll(); } }, 'Quitar'))),
            h('button', { class: 'btn', type: 'button', onclick: () => { cz.combos.push({ id: uuid().toUpperCase(), name: '', colors: {} }); paintAll(); } }, 'Añadir combinación')
          ]
        : []),
      h('h2', {}, 'Textos'),
      ...cz.texts.map((t, i) => textCard(t, i)),
      h('button', { class: 'btn', type: 'button', onclick: () => { cz.texts.push({ id: uuid().toUpperCase(), label: 'Nombre', placeholder: '', kind: 'text', maxLength: 12, required: true, scadVar: '' }); paintAll(); } }, 'Añadir texto'),
      h('h2', {}, 'Listas de opciones'),
      ...cz.options.map((o, i) => optionCard(o, i)),
      h('button', { class: 'btn', type: 'button', onclick: () => { cz.options.push({ id: uuid().toUpperCase(), label: 'Dibujo', scadVar: '', choices: [], defaultChoiceID: null }); paintAll(); } }, 'Añadir lista'),
      h('h2', {}, 'Generador OpenSCAD'),
      h('div', { class: 'card form' },
        text('Proyecto del generador', () => cz.scadProject, (v) => (cz.scadProject = v), 'La carpeta de «proyectos» del generador, por ejemplo marcapaginas. Vacío = sin código para el generador.'),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Valores fijos (variable=valor, una por línea)'),
          h('textarea', { rows: 3, oninput: (e: Event) => (cz.scadFixed = (e.target as HTMLTextAreaElement).value) }, cz.scadFixed)),
        select('Dibujar el nombre sobre la foto', scadVars(cz.texts), () => cz.overlayTextVar, (v) => (cz.overlayTextVar = v)),
        select('Tipografía del nombre (lista)', scadVars(cz.options), () => cz.overlayFontVar, (v) => (cz.overlayFontVar = v)),
        select('Color del nombre (pieza)', [['-1', '— Sin color de pieza —'], ...cz.slots.map((s, i): [string, string] => [String(i), slotName(s)])], () => String(cz.overlaySlot), (v) => (cz.overlaySlot = Number(v))))
    );
  };
  paintAll();

  const saveBtn = h('button', { class: 'btn primary', type: 'button', onclick: async () => {
    p.customization = cz;
    await save('product', p, String(p.id));
    location.hash = `#/inventario/productos/${p.id}`;
  } }, 'Guardar');

  return h('section', { 'data-editor': '1' },
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: `#/inventario/productos/${p.id}` }, '‹ Producto'), h('div', { class: 'head-actions' }, saveBtn)),
    h('h1', { class: 'solo' }, `Personalizar: ${String(p.name || 'Producto')}`),
    msg, body);
}
