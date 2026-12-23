import { catalogue } from './data';
import { filamentName, type Filament } from './models';
import { list } from './store';
import { decodeMesh, assemblyColors } from './assembly';
import { fileBlob, uploadBlob } from './files';
import { uuid } from './models';
import { allParts } from './sales';
import { normalizeHex } from './slicer';
import type { Product } from './sales';
import type { WebAssets } from './catalogweb';

// Personalización de productos (puerto de Customization.swift). Los datos viven dentro del
// producto (`product.customization`) con los mismos nombres que en la app de iPhone.

export interface ColorSlot {
  id: string;
  materialKey: string;
  name: string;
  mode: 'fixed' | 'choice';
  fixedFilamentID?: string | null;
  filamentIDs: string[];
  paletteIDs: string[];
  defaultFilamentID?: string | null;
  previewHex: string;
  image?: string | null;
  scadVar: string;
}
export interface ColorCombo { id: string; name: string; colors: Record<string, string> }
export interface CustomText { id: string; label: string; placeholder: string; kind: 'text' | 'number'; maxLength: number; required: boolean; scadVar: string }
export interface OptionChoice { id: string; name: string; value: string; image?: string | null; colors: Record<string, string>; zone: number[] }
export interface CustomOption { id: string; label: string; scadVar: string; choices: OptionChoice[]; defaultChoiceID?: string | null }
export interface ProductCustomization {
  enabled: boolean;
  slots: ColorSlot[];
  combos: ColorCombo[];
  comboMode: 'free' | 'combosOnly' | 'both';
  texts: CustomText[];
  livePreview: boolean;
  previewImage?: string | null;
  askNotes: boolean;
  options: CustomOption[];
  scadProject: string;
  scadFixed: string;
  overlayTextVar: string;
  overlayFontVar: string;
  overlaySlot: number;
}

export const emptyCustomization = (): ProductCustomization => ({
  enabled: false, slots: [], combos: [], comboMode: 'free', texts: [], livePreview: true, previewImage: null,
  askNotes: true, options: [], scadProject: '', scadFixed: '', overlayTextVar: '', overlayFontVar: '', overlaySlot: -1
});

const str = (v: unknown, d = ''): string => (typeof v === 'string' ? v : d);
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const trim = (s: string): string => s.trim();

/** Lee `product.customization` tolerando campos que falten (igual que el decodificador de Swift). */
export function customizationOf(p: Product): ProductCustomization {
  const r = ((p as Record<string, unknown>).customization ?? {}) as Record<string, any>;
  const d = emptyCustomization();
  return {
    enabled: r.enabled === true,
    slots: arr<any>(r.slots).map((s) => ({
      id: str(s.id), materialKey: str(s.materialKey), name: str(s.name), mode: s.mode === 'choice' ? 'choice' : 'fixed',
      fixedFilamentID: s.fixedFilamentID ?? null, filamentIDs: arr<string>(s.filamentIDs), paletteIDs: arr<string>(s.paletteIDs),
      defaultFilamentID: s.defaultFilamentID ?? null, previewHex: str(s.previewHex), image: s.image ?? null, scadVar: str(s.scadVar)
    })),
    combos: arr<any>(r.combos).map((c) => ({ id: str(c.id), name: str(c.name), colors: (c.colors ?? {}) as Record<string, string> })),
    comboMode: r.comboMode === 'combosOnly' || r.comboMode === 'both' ? r.comboMode : 'free',
    texts: arr<any>(r.texts).map((t) => ({
      id: str(t.id), label: str(t.label, 'Nombre'), placeholder: str(t.placeholder), kind: t.kind === 'number' ? 'number' : 'text',
      maxLength: typeof t.maxLength === 'number' ? t.maxLength : 12, required: t.required !== false, scadVar: str(t.scadVar)
    })),
    livePreview: r.livePreview !== false,
    previewImage: r.previewImage ?? null,
    askNotes: r.askNotes !== false,
    options: arr<any>(r.options).map((o) => ({
      id: str(o.id), label: str(o.label, 'Dibujo'), scadVar: str(o.scadVar), defaultChoiceID: o.defaultChoiceID ?? null,
      choices: arr<any>(o.choices).map((c) => ({
        id: str(c.id), name: str(c.name), value: str(c.value), image: c.image ?? null,
        colors: (c.colors ?? {}) as Record<string, string>, zone: arr<number>(c.zone)
      }))
    })),
    scadProject: str(r.scadProject, d.scadProject),
    scadFixed: str(r.scadFixed),
    overlayTextVar: str(r.overlayTextVar),
    overlayFontVar: str(r.overlayFontVar),
    overlaySlot: typeof r.overlaySlot === 'number' ? r.overlaySlot : -1
  };
}

export const slotName = (s: ColorSlot): string => trim(s.name) || 'Pieza';
export const comboName = (c: ColorCombo): string => trim(c.name) || 'Combinación';
export const choiceName = (c: OptionChoice): string => trim(c.name) || 'Opción';
export const choiceValue = (c: OptionChoice): string => trim(c.value) || choiceName(c);
export const optionName = (o: CustomOption): string => trim(o.label) || 'Opción';
export const defaultChoice = (o: CustomOption): OptionChoice | undefined => o.choices.find((c) => c.id === o.defaultChoiceID) ?? o.choices[0];

/** Nombre del proyecto del generador: solo letras, números, - y _. */
export function cleanScadProject(cz: ProductCustomization): string {
  const plain = cz.scadProject.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return plain.replace(/[^a-z0-9_-]/g, '');
}

/** Valores fijos como pares variable/valor. */
export function scadFixedPairs(cz: ProductCustomization): string[][] {
  const out: string[][] = [];
  for (const line of cz.scadFixed.split(/\r?\n/)) {
    const t = line.trim();
    const eq = t.indexOf('=');
    if (eq < 0) continue;
    const k = t.slice(0, eq).trim();
    let v = t.slice(eq + 1).trim();
    if (v.endsWith(';')) v = v.slice(0, -1);
    if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) v = v.slice(1, -1);
    if (k) out.push([k, v]);
  }
  return out;
}

// -- Colores por pieza ---------------------------------------------------------------------------

const filamentById = (): Map<string, Filament> => new Map(catalogue().filaments.map((f) => [f.id, f]));

export function slotOptions(s: ColorSlot): Filament[] {
  const fil = filamentById();
  if (s.mode === 'fixed') {
    const f = fil.get(s.fixedFilamentID ?? s.defaultFilamentID ?? '');
    return f ? [f] : [];
  }
  let ids = [...s.filamentIDs];
  const palettes = list('palette');
  for (const pid of s.paletteIDs) {
    const pal = palettes.find((d) => d.id === pid);
    if (pal) ids = ids.concat(arr<string>((pal.data as Record<string, unknown>).filamentIDs));
  }
  const seen = new Set<string>();
  const out: Filament[] = [];
  for (const id of ids) {
    const f = fil.get(id);
    if (!f || f.archived || seen.has(id)) continue;
    seen.add(id);
    out.push(f);
  }
  return out;
}

export function slotDefault(s: ColorSlot): Filament | undefined {
  const opts = slotOptions(s);
  return opts.find((f) => f.id === s.defaultFilamentID) ?? opts[0];
}

/** Resumen para la lista de productos («Colores: rojo, azul · Nombre a elegir»). */
export function customizationSummary(p: Product): string {
  const cz = customizationOf(p);
  if (!cz.enabled) return '';
  const parts: string[] = [];
  for (const s of cz.slots.filter((x) => x.mode === 'choice')) {
    const names = slotOptions(s).map((f) => filamentName(f).toLowerCase());
    if (names.length > 1) parts.push(`${slotName(s)}: ${names.join(', ')}`);
  }
  if (cz.combos.length && cz.comboMode !== 'free') parts.push('combinaciones: ' + cz.combos.map(comboName).join(', '));
  for (const o of cz.options.filter((x) => x.choices.length > 1)) parts.push(`${optionName(o)}: ` + o.choices.map((c) => choiceName(c).toLowerCase()).join(', '));
  for (const t of cz.texts) parts.push(t.label.toLowerCase() + ' a elegir');
  return parts.join(' · ');
}

// -- Configuración que lee la página --------------------------------------------------------------

/** Imagen de vista previa que se puede recolorear: la elegida o la miniatura del cálculo. */
function previewRef(p: Product, cz: ProductCustomization): string | null {
  if (cz.previewImage) return cz.previewImage;
  const jobs = new Map(list('job').map((d) => [d.id, d.data as Record<string, any>]));
  const ids = [p.jobID, ...arr<any>(p.parts).map((x) => x.jobID)].filter((x): x is string => !!x);
  for (const id of ids) {
    const j = jobs.get(id);
    if (j && typeof j.thumbnail === 'string' && j.thumbnail && !j.customImage) return j.thumbnail;
  }
  return null;
}

/** PNG (conserva el fondo transparente) si no pesa mucho; si no, JPG. */
async function previewSrc(ref: string | null | undefined, assets: WebAssets): Promise<string | null> {
  try {
    const blob = await fileBlob(ref);
    if (!blob) return null;
    const bmp = await createImageBitmap(blob);
    const k = Math.min(1, 520 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    const png = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
    if (png && png.size < 450_000) return await assets.add(new Uint8Array(await png.arrayBuffer()), 'png');
    return await assets.image(ref, 520, 0.85);
  } catch {
    return null;
  }
}

export type WebCz = Record<string, any>;
// Igual que SPIN en spin.ts (que solo se carga al publicar, porque trae el motor 3D).
const SPIN_INFO = { n: 30, cols: 6, px: 400 };

/** Giro del montaje para la web: imágenes (nunca el modelo) y, por cada color, la pieza personalizable a la que va. */
async function webModel(p: Product, cz: ProductCustomization, assets: WebAssets): Promise<{ hojas: string[][]; ini: number; groups: { slot: string; hex: string }[] } | null> {
  const a = p.assembly;
  if (!a?.meshFile.startsWith('@file:')) return null;
  const blob = await fileBlob(a.meshFile);
  // Mejor no publicar que publicar la página sin el 3D que ya tenía.
  if (!blob) throw new Error(`No se ha podido descargar el montaje 3D de «${p.name}».`);
  const colors = assemblyColors(p, a);
  const buf = await blob.arrayBuffer();
  const { renderSpin, startHeight, SPIN } = await import('./spin');
  // El nombre sale del modelo, no de los píxeles: cada dispositivo los dibuja con diferencias mínimas.
  const id = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1', buf))).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
  const mesh = decodeMesh(buf);
  const sheets = await renderSpin(mesh);
  return {
    ini: startHeight(mesh),
    hojas: sheets.map((l, i) => l.map((png, j) => assets.addAs(`giro${SPIN.version}-${id}-${i}${j}.png`, png))),
    groups: a.groups.map((g, i) => ({ slot: (cz.enabled && g.materialKey && cz.slots.find((s) => s.materialKey === g.materialKey)?.id) || '', hex: colors[i] }))
  };
}

/** Equivalente a `Store.webCustomization`: null si el producto no es personalizable. */
export async function webCustomization(p: Product, assets: WebAssets): Promise<WebCz | null> {
  let cz = customizationOf(p);
  const model = await webModel(p, cz, assets);
  if (!cz.enabled && !model) return null;
  // Sin personalización pero con montaje: solo para verlo en 3D y pedir.
  if (!cz.enabled) cz = { ...cz, slots: [], texts: [], combos: [], options: [], askNotes: true };
  const slots: WebCz[] = [];
  const valid = new Set<string>();
  for (const s of cz.slots) {
    const opts = slotOptions(s);
    const def = slotDefault(s);
    if (!def) continue;
    const d: WebCz = {
      id: s.id,
      name: slotName(s),
      fixed: s.mode === 'fixed' || opts.length === 1,
      src: s.previewHex ? normalizeHex(s.previewHex) : '',
      def: def.id,
      options: opts.map((f) => ({ id: f.id, name: filamentName(f), hex: normalizeHex(f.colorHex) })),
      scad: trim(s.scadVar)
    };
    if (s.image) {
      const img = await assets.image(s.image, 200, 0.75);
      if (img) d.img = img;
    }
    slots.push(d);
    valid.add(s.id);
  }
  const combos = cz.combos
    .map((cb) => {
      const colors: Record<string, string> = {};
      for (const [k, v] of Object.entries(cb.colors)) if (valid.has(k)) colors[k] = v;
      return Object.keys(colors).length ? { id: cb.id, name: comboName(cb), colors } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  const texts = cz.texts.map((t) => ({
    id: t.id, label: trim(t.label) || 'Texto', ph: t.placeholder, kind: t.kind, max: Math.max(1, t.maxLength), req: t.required, scad: trim(t.scadVar)
  }));
  const fil = filamentById();
  const opts: WebCz[] = [];
  for (const o of cz.options) {
    const def = defaultChoice(o);
    if (!def) continue;
    const choices: WebCz[] = [];
    for (const ch of o.choices) {
      const d: WebCz = { id: ch.id, name: choiceName(ch), val: choiceValue(ch) };
      const hex: Record<string, string> = {};
      for (const [k, v] of Object.entries(ch.colors)) {
        const f = fil.get(v);
        if (valid.has(k) && f) hex[k] = normalizeHex(f.colorHex);
      }
      if (Object.keys(hex).length) d.hex = hex;
      if (ch.zone.length === 5) d.zone = ch.zone;
      if (ch.image) {
        const src = await previewSrc(ch.image, assets);
        if (src) d.img = src;
      }
      choices.push(d);
    }
    opts.push({ id: o.id, label: optionName(o), scad: trim(o.scadVar), def: def.id, choices });
  }
  if (!slots.length && !texts.length && !opts.length && !model) return null;
  const out: WebCz = { slots, combos, mode: combos.length ? cz.comboMode === 'combosOnly' ? 'combos' : cz.comboMode === 'both' ? 'both' : 'free' : 'free', texts, notes: cz.askNotes, view: !customizationOf(p).enabled, opts };
  if (model) out.model = { hojas: model.hojas, ini: model.ini, n: SPIN_INFO.n, cols: SPIN_INFO.cols, px: SPIN_INFO.px, groups: model.groups.map((g) => ({ slot: valid.has(g.slot) ? g.slot : '', hex: g.hex })) };
  const tv = trim(cz.overlayTextVar);
  const text = tv ? cz.texts.find((t) => trim(t.scadVar) === tv) : undefined;
  if (text) {
    const ov: WebCz = { t: text.id };
    const fv = trim(cz.overlayFontVar);
    const fo = fv ? cz.options.find((o) => trim(o.scadVar) === fv) : undefined;
    if (fo) ov.f = fo.id;
    if (cz.overlaySlot >= 0 && cz.overlaySlot < cz.slots.length && valid.has(cz.slots[cz.overlaySlot].id)) ov.s = cz.slots[cz.overlaySlot].id;
    out.ov = ov;
  }
  const project = cleanScadProject(cz);
  if (project) {
    out.scad = project;
    out.scadFixed = scadFixedPairs(cz);
  }
  if (cz.livePreview && slots.some((s) => !s.fixed && s.src)) {
    const src = await previewSrc(previewRef(p, cz), assets);
    if (src) out.preview = src;
  }
  return out;
}

/** Puntitos de color de la tarjeta del producto. */
export function miniSwatches(cfg: WebCz, esc: (t: string) => string): string {
  const slots = cfg.slots as WebCz[];
  const pick = slots.find((s) => !s.fixed);
  if (!pick) return (cfg.texts as unknown[]).length ? '<b>Con tu texto</b>' : '';
  const opts = pick.options as WebCz[];
  let h = '';
  for (const o of opts.slice(0, 8)) h += `<i style="--c:${esc(String(o.hex || '#CCCCCC'))}" title="${esc(String(o.name || ''))}"></i>`;
  h += opts.length > 8 ? `<b>+${opts.length - 8}</b>` : `<b>${opts.length} colores</b>`;
  return h;
}

// -- Ficha del generador (`<proyecto>.i3d.json`) -------------------------------------------------

export interface GeneratorFicha {
  formato: string;
  proyecto: string;
  opciones: { variable: string; etiqueta: string; defecto?: string; valores: { valor: string; nombre: string; foto?: string; zona?: number[]; colores?: string[] }[] }[];
  textos: { variable: string; etiqueta: string; max?: number }[];
  fijos?: string[][];
  fotoColores?: string[];
  textoColor?: number;
  textoNombre?: string;
  tipografia?: string;
}

export function parseFicha(text: string): GeneratorFicha {
  const f = JSON.parse(text) as GeneratorFicha;
  if (!f || typeof f !== 'object' || !f.proyecto || !Array.isArray(f.opciones)) throw new Error('Ese archivo no es una ficha del generador.');
  f.textos = Array.isArray(f.textos) ? f.textos : [];
  return f;
}

const rgb = (hex: string): [number, number, number] | null => {
  const m = /^#?([0-9a-f]{6})/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** El filamento del inventario con el color más parecido. */
export function nearestFilament(hex: string): Filament | undefined {
  const t = rgb(hex);
  if (!t) return undefined;
  let best: Filament | undefined;
  let bd = Infinity;
  for (const f of catalogue().filaments.filter((x) => !x.archived)) {
    const c = rgb(f.colorHex);
    if (!c) continue;
    const d = (c[0] - t[0]) ** 2 + (c[1] - t[1]) ** 2 + (c[2] - t[2]) ** 2;
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

async function dataUrlBlob(url: string): Promise<Blob | null> {
  try {
    const r = await fetch(url);
    return await r.blob();
  } catch {
    return null;
  }
}

export const newSlot = (): ColorSlot => ({
  id: uuid().toUpperCase(), materialKey: '', name: '', mode: 'fixed', fixedFilamentID: null, filamentIDs: [], paletteIDs: [],
  defaultFilamentID: null, previewHex: '', image: null, scadVar: ''
});

/** Rellena la personalización con la ficha. Conserva los nombres ya puestos. Devuelve un resumen. */
export async function applyFicha(f: GeneratorFicha, cz: ProductCustomization, productId: string): Promise<string> {
  cz.enabled = true;
  cz.scadProject = f.proyecto;
  (f.fotoColores ?? []).forEach((hex, i) => {
    if (i < cz.slots.length) cz.slots[i].previewHex = normalizeHex(hex);
    else {
      const s = newSlot();
      s.name = i === 0 ? 'Base' : `Color ${i + 1}`;
      const near = nearestFilament(hex);
      s.fixedFilamentID = near?.id ?? null;
      s.defaultFilamentID = s.fixedFilamentID;
      s.filamentIDs = near ? [near.id] : [];
      s.previewHex = normalizeHex(hex);
      cz.slots.push(s);
    }
  });
  let photos = 0;
  for (const o of f.opciones) {
    let opt = cz.options.find((x) => x.scadVar === o.variable);
    const isNew = !opt;
    if (!opt) opt = { id: uuid().toUpperCase(), label: o.etiqueta, scadVar: o.variable, choices: [], defaultChoiceID: null };
    const old = opt.choices;
    const choices: OptionChoice[] = [];
    for (const v of o.valores) {
      const prev = old.find((c) => choiceValue(c) === v.valor);
      const ch: OptionChoice = prev ?? { id: uuid().toUpperCase(), name: '', value: '', image: null, colors: {}, zone: [] };
      if (!prev || !ch.name) ch.name = v.nombre;
      ch.value = v.valor;
      if (v.foto) {
        const blob = await dataUrlBlob(v.foto);
        if (blob) {
          try {
            ch.image = await uploadBlob(`img/${productId}/opciones/${ch.id}.${blob.type.includes('png') ? 'png' : 'jpg'}`, blob);
            photos++;
          } catch { /* sin conexión: la opción se queda sin foto */ }
        }
      }
      if (v.zona && v.zona.length === 5) ch.zone = v.zona;
      if (v.colores) {
        const map: Record<string, string> = {};
        v.colores.forEach((hex, i) => {
          if (i < cz.slots.length) {
            const near = nearestFilament(hex);
            if (near) map[cz.slots[i].id] = near.id;
          }
        });
        ch.colors = map;
      }
      choices.push(ch);
    }
    opt.choices = choices;
    const def = o.defecto ? choices.find((c) => choiceValue(c) === o.defecto) : undefined;
    if (def) opt.defaultChoiceID = def.id;
    if (isNew) cz.options.push(opt);
  }
  for (const t of f.textos) {
    if (cz.texts.some((x) => x.scadVar === t.variable)) continue;
    const blank = cz.texts.find((x) => !x.scadVar && x.label.toLowerCase() === t.etiqueta.toLowerCase());
    if (blank) { blank.scadVar = t.variable; continue; }
    cz.texts.push({ id: uuid().toUpperCase(), label: t.etiqueta, placeholder: t.variable.startsWith('nombre') ? 'Ej. Lucía' : '', kind: 'text', maxLength: t.max ?? 12, required: true, scadVar: t.variable });
  }
  const fresh = (f.fijos ?? []).filter((x) => x.length === 2);
  const kept = scadFixedPairs(cz).filter((p) => !fresh.some((x) => x[0] === p[0]));
  cz.scadFixed = [...kept, ...fresh].map((p) => `${p[0]}=${p[1]}`).join('\n');
  cz.overlayTextVar = f.textoNombre ?? '';
  cz.overlayFontVar = f.tipografia ?? '';
  cz.overlaySlot = f.textoColor ?? -1;
  return `${f.opciones.length} listas, ${photos} fotos y ${f.textos.length} textos.`;
}

/** Una pieza de color por cada material del producto. */
export function suggestedSlots(p: Product): ColorSlot[] {
  const out: ColorSlot[] = [];
  const seen = new Set<string>();
  for (const part of allParts(p)) {
    const job = catalogue().jobs.find((j) => j.id === part.jobID);
    for (const m of ((job?.materials ?? []) as unknown) as Record<string, any>[]) {
      const key = String(m.id ?? '');
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const f = catalogue().filaments.find((x) => x.id === m.filamentID);
      const s = newSlot();
      s.materialKey = key;
      const label = String(m.part ?? '').trim();
      s.name = label || `Color ${out.length + 1}`;
      s.fixedFilamentID = f?.id ?? null;
      s.defaultFilamentID = f?.id ?? null;
      s.filamentIDs = f ? [f.id] : [];
      s.previewHex = normalizeHex(String(m.sourceHex || m.colorHex || f?.colorHex || '#CCCCCC'));
      out.push(s);
    }
  }
  return out;
}
