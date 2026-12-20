import { unzipSync } from 'fflate';
import { filamentName, label, newJob, uuid, FILAMENT_TYPES, type Filament, type MaterialUse, type PrintJob, type StudioSettings } from './models';

// Lector de archivos de laminador: .3mf (Bambu Studio, OrcaSlicer, PrusaSlicer) laminados o sin laminar,
// y .gcode (Bambu, Orca, Prusa, Cura…). Port de SlicerImport.swift.

export interface ImportedFilament {
  slot: number;
  type: string;
  colorHex: string;
  vendor: string;
  name: string;
  grams: number;
  meters: number;
  density: number;
  costPerKg: number | null;
  parts: string[];
}

export interface ImportedPlate {
  index: number;
  name: string;
  objects: string[];
  minutes: number | null;
  filaments: ImportedFilament[];
  thumbnail: string | null; // PNG en base64
}

export interface ImportResult {
  fileName: string;
  slicer: string;
  printerModel: string;
  isSliced: boolean;
  plates: ImportedPlate[];
  layerHeight: number;
  infillPercent: number;
  wallLoops: number;
  nozzle: number;
  supports: boolean;
}

export const plateTitle = (p: ImportedPlate): string => (p.name ? `Placa ${p.index}: ${p.name}` : `Placa ${p.index}`);
export const plateGrams = (p: ImportedPlate): number => p.filaments.reduce((a, f) => a + f.grams, 0);

export function baseName(fileName: string): string {
  let n = fileName;
  for (const ext of ['.gcode.3mf', '.3mf', '.gcode', '.bgcode', '.gco']) {
    if (n.toLowerCase().endsWith(ext)) {
      n = n.slice(0, -ext.length);
      break;
    }
  }
  return n.replace(/_/g, ' ');
}

// -- Utilidades --------------------------------------------------------------------------------

const newFilament = (slot: number): ImportedFilament => ({ slot, type: '', colorHex: '#CCCCCC', vendor: '', name: '', grams: 0, meters: 0, density: 0, costPerKg: null, parts: [] });

export function normalizeHex(s: string): string {
  let h = s.trim().toUpperCase();
  if (!h.startsWith('#')) h = '#' + h;
  if (h.length > 7) h = h.slice(0, 7);
  return /^#[0-9A-F]{6}$/.test(h) ? h : '#CCCCCC';
}

/** «Bambu PLA Basic @BBL A1M» → «Bambu PLA Basic» */
export function cleanProfile(s: string): string {
  const t = s.replace(/^[ "]+|[ "]+$/g, '');
  const at = t.indexOf(' @');
  return at >= 0 ? t.slice(0, at) : t;
}

export function cleanPartName(raw: string): string {
  let n = raw.trim();
  for (const ext of ['.stl', '.obj', '.step', '.stp', '.3mf', '.svg']) {
    if (n.toLowerCase().endsWith(ext)) {
      n = n.slice(0, -ext.length);
      break;
    }
  }
  return n.replace(/_/g, ' ').trim();
}

export function splitList(s: string): string[] {
  const sep = s.includes(';') ? ';' : ',';
  return s
    .split(sep)
    .map((x) => x.replace(/^[ "]+|[ "]+$/g, ''))
    .filter(Boolean);
}

const num = (s: string | undefined | null): number => {
  const v = parseFloat(String(s ?? ''));
  return Number.isFinite(v) ? v : 0;
};
const percent = (s?: string | null): number => num(String(s ?? '').replace('%', ''));

/** «1d 2h 3m 4s» → minutos */
export function parseDuration(s: string): number | null {
  let total = 0;
  let found = false;
  for (const m of s.matchAll(/(\d+(?:\.\d+)?)\s*([dhms])/g)) {
    const v = parseFloat(m[1]);
    total += m[2] === 'd' ? v * 1440 : m[2] === 'h' ? v * 60 : m[2] === 'm' ? v : v / 60;
    found = true;
  }
  return found ? total : null;
}

/** Líneas «; clave = valor» o «; clave: valor» → diccionario (la primera aparición manda). */
export function parseCommentConfig(text: string): Record<string, string> {
  const dict: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line.startsWith(';')) continue;
    line = line.replace(/^[; ]+/, '');
    const tk = 'total estimated time:';
    const ti = line.indexOf(tk);
    if (ti >= 0) {
      if (dict['total estimated time'] === undefined) dict['total estimated time'] = line.slice(ti + tk.length).trim();
      continue;
    }
    const eq = line.indexOf('=');
    const sep = eq >= 0 ? eq : line.indexOf(':');
    if (sep < 0) continue;
    const key = line.slice(0, sep).trim().toLowerCase();
    const value = line.slice(sep + 1).trim();
    if (!key || !value || key.length >= 60) continue;
    if (dict[key] === undefined) dict[key] = value;
  }
  return dict;
}

// -- XML ---------------------------------------------------------------------------------------

const parseXml = (bytes: Uint8Array): Element | null => {
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'application/xml');
  if (doc.querySelector('parsererror')) return null;
  return doc.documentElement;
};
const kids = (n: Element, tag: string): Element[] => Array.from(n.children).filter((c) => c.tagName === tag);
const metadata = (n: Element, key: string): string | undefined =>
  kids(n, 'metadata').find((c) => c.getAttribute('key') === key)?.getAttribute('value') ?? undefined;
const intOf = (s: string | undefined): number | null => {
  const v = parseInt(s ?? '', 10);
  return Number.isFinite(v) ? v : null;
};

// -- Miniaturas --------------------------------------------------------------------------------

async function resizedPng(bytes: Uint8Array, mime: string, maxSide = 360): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(new Blob([bytes as BlobPart], { type: mime }));
    const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/png').split(',')[1] ?? null;
  } catch {
    return null;
  }
}

async function gcodeThumbnail(text: string): Promise<string | null> {
  let best: string | null = null;
  let bestSize = 0;
  let collecting = false;
  let b64 = '';
  let size = 0;
  for (const raw of text.split(/\r?\n/)) {
    const t = raw.trim();
    if (t.startsWith('; thumbnail begin')) {
      collecting = true;
      b64 = '';
      const parts = t.split(/\s+/);
      size = parts.length > 3 ? parseInt(parts[3].split('x')[0], 10) || 0 : 0;
      continue;
    }
    if (t.startsWith('; thumbnail end')) {
      collecting = false;
      if (size >= bestSize && b64) {
        best = b64;
        bestSize = size;
      }
      continue;
    }
    if (collecting) b64 += t.replace(/^[; ]+/, '');
  }
  if (!best) return null;
  try {
    const bin = atob(best);
    const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
    return await resizedPng(bytes, 'image/png');
  } catch {
    return null;
  }
}

// -- Importador --------------------------------------------------------------------------------

export class ImportError extends Error {}

export async function importFile(file: File): Promise<ImportResult> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.3mf')) return import3MF(file);
  if (lower.endsWith('.gcode') || lower.endsWith('.gco') || lower.endsWith('.g')) return importGCode(file);
  throw new ImportError('Formato no compatible. Usa un .3mf o un .gcode.');
}

export async function import3MF(file: File): Promise<ImportResult> {
  const buf = new Uint8Array(await file.arrayBuffer());
  let zip: Record<string, Uint8Array>;
  try {
    // Solo se descomprimen los ajustes y las miniaturas: el G-code de dentro (pesado) no hace falta.
    zip = unzipSync(buf, { filter: (f) => /^\/?Metadata\/[^/]+\.(config|png)$/i.test(f.name) });
  } catch {
    throw new ImportError('No se puede abrir el archivo .3mf (¿está dañado?).');
  }
  const get = (name: string): Uint8Array | undefined => zip[name] ?? zip[name.replace(/^\//, '')] ?? zip['/' + name];
  const result: ImportResult = { fileName: file.name, slicer: '', printerModel: '', isSliced: false, plates: [], layerHeight: 0, infillPercent: 0, wallLoops: 0, nozzle: 0, supports: false };

  // 1. Ajustes del proyecto (Bambu / Orca): JSON con listas por filamento
  let project: Record<string, unknown> = {};
  const ps = get('Metadata/project_settings.config');
  if (ps) {
    try {
      project = JSON.parse(new TextDecoder().decode(ps));
      result.slicer = 'Bambu Studio / OrcaSlicer';
    } catch {
      project = {};
    }
  }
  let prusa: Record<string, string> = {};
  const pe = get('Metadata/Slic3r_PE.config');
  if (!Object.keys(project).length && pe) {
    prusa = parseCommentConfig(new TextDecoder().decode(pe));
    result.slicer = 'PrusaSlicer';
  }
  const pStr = (key: string): string | undefined => {
    const v = project[key];
    if (typeof v === 'string') return v;
    if (Array.isArray(v)) return v.length ? String(v[0]) : undefined;
    return prusa[key];
  };
  const pList = (key: string): string[] => {
    const v = project[key];
    if (Array.isArray(v)) return v.map(String);
    if (typeof v === 'string') return [v];
    return prusa[key] ? splitList(prusa[key]) : [];
  };
  const colors = pList('filament_colour');
  const types = pList('filament_type');
  const vendors = pList('filament_vendor');
  const profiles = pList('filament_settings_id');
  const densities = pList('filament_density');
  const costs = pList('filament_cost');

  const projectFilament = (slot: number): ImportedFilament => {
    const i = slot - 1;
    const f = newFilament(slot);
    if (i >= 0 && i < colors.length) f.colorHex = normalizeHex(colors[i]);
    if (i >= 0 && i < types.length) f.type = types[i];
    if (i >= 0 && i < vendors.length) f.vendor = vendors[i];
    if (i >= 0 && i < profiles.length) f.name = cleanProfile(profiles[i]);
    if (i >= 0 && i < densities.length) f.density = num(densities[i]);
    if (i >= 0 && i < costs.length && num(costs[i]) > 0) f.costPerKg = num(costs[i]);
    return f;
  };

  result.printerModel = pStr('printer_model') ?? pStr('printer_settings_id') ?? '';
  result.layerHeight = num(pStr('layer_height'));
  result.infillPercent = percent(pStr('sparse_infill_density') ?? pStr('fill_density'));
  result.wallLoops = Math.trunc(num(pStr('wall_loops') ?? pStr('perimeters')));
  result.nozzle = num(pStr('nozzle_diameter'));
  result.supports = (pStr('enable_support') ?? pStr('support_material')) === '1';

  // 2. Placas y objetos (model_settings.config)
  const plateNames = new Map<number, string>();
  const plateObjects = new Map<number, string[]>();
  const plateSlots = new Map<number, Set<number>>();
  const plateThumbs = new Map<number, string>();
  const plateSlotParts = new Map<number, Map<number, string[]>>();
  const ms = get('Metadata/model_settings.config');
  const msRoot = ms ? parseXml(ms) : null;
  if (msRoot) {
    const objectNames = new Map<string, string>();
    const objectSlots = new Map<string, Set<number>>();
    const objectSlotParts = new Map<string, Map<number, string[]>>();
    for (const obj of kids(msRoot, 'object')) {
      const oid = obj.getAttribute('id');
      if (!oid) continue;
      const objName = (metadata(obj, 'name') ?? '').trim();
      objectNames.set(oid, objName);
      const slots = new Set<number>();
      const objExtruder = intOf(metadata(obj, 'extruder'));
      if (objExtruder !== null) slots.add(objExtruder);
      const byExtruder = new Map<number, string[]>();
      for (const part of kids(obj, 'part').filter((p) => (p.getAttribute('subtype') ?? 'normal_part') === 'normal_part')) {
        const e = intOf(metadata(part, 'extruder')) ?? objExtruder ?? 1;
        const e1 = e === 0 ? objExtruder ?? 1 : e;
        slots.add(e1);
        const name = cleanPartName(metadata(part, 'name') ?? '');
        if (name && !(byExtruder.get(e1) ?? []).includes(name)) byExtruder.set(e1, [...(byExtruder.get(e1) ?? []), name]);
      }
      if (byExtruder.size === 0 && objExtruder !== null && objName) byExtruder.set(objExtruder, [cleanPartName(objName)]);
      objectSlots.set(oid, slots);
      objectSlotParts.set(oid, byExtruder);
    }
    for (const plate of kids(msRoot, 'plate')) {
      const idx = intOf(metadata(plate, 'plater_id'));
      if (idx === null) continue;
      plateNames.set(idx, metadata(plate, 'plater_name') ?? '');
      const th = metadata(plate, 'thumbnail_file');
      if (th) plateThumbs.set(idx, th);
      const objs: string[] = [];
      const slots = new Set<number>();
      const slotParts = new Map<number, string[]>();
      for (const inst of kids(plate, 'model_instance')) {
        const oid = metadata(inst, 'object_id');
        if (!oid) continue;
        const n = objectNames.get(oid);
        if (n && !objs.includes(n)) objs.push(n);
        for (const s of objectSlots.get(oid) ?? []) slots.add(s);
        for (const [e, names] of objectSlotParts.get(oid) ?? []) {
          for (const nm of names) if (!(slotParts.get(e) ?? []).includes(nm)) slotParts.set(e, [...(slotParts.get(e) ?? []), nm]);
        }
      }
      plateObjects.set(idx, objs);
      plateSlots.set(idx, slots);
      plateSlotParts.set(idx, slotParts);
    }
  }

  const thumbnail = async (idx: number): Promise<string | null> => {
    const candidates = [plateThumbs.get(idx), `Metadata/plate_${idx}.png`, `Metadata/plate_${idx}_small.png`].filter(Boolean) as string[];
    for (const c of candidates) {
      const raw = get(c);
      if (raw) {
        const png = await resizedPng(raw, 'image/png');
        if (png) return png;
      }
    }
    return null;
  };

  // 3. Datos de laminado (solo si el archivo se exportó laminado)
  const si = get('Metadata/slice_info.config');
  const siRoot = si ? parseXml(si) : null;
  if (siRoot) {
    for (const plate of kids(siRoot, 'plate')) {
      const idx = intOf(metadata(plate, 'index'));
      if (idx === null) continue;
      const p: ImportedPlate = { index: idx, name: plateNames.get(idx) ?? '', objects: [], minutes: null, filaments: [], thumbnail: null };
      const secs = parseFloat(metadata(plate, 'prediction') ?? '');
      if (Number.isFinite(secs)) p.minutes = secs / 60;
      const objs = kids(plate, 'object').map((o) => o.getAttribute('name')).filter(Boolean) as string[];
      p.objects = objs.length ? objs : plateObjects.get(idx) ?? [];
      for (const fNode of kids(plate, 'filament')) {
        const rawID = intOf(fNode.getAttribute('id') ?? '') ?? 1;
        const slot = rawID === 0 ? 1 : rawID;
        const f = projectFilament(slot);
        const t = fNode.getAttribute('type');
        if (t) f.type = t;
        const c = fNode.getAttribute('color');
        if (c) f.colorHex = normalizeHex(c);
        f.grams = num(fNode.getAttribute('used_g'));
        f.meters = num(fNode.getAttribute('used_m'));
        f.parts = plateSlotParts.get(idx)?.get(slot) ?? [];
        p.filaments.push(f);
      }
      const w = parseFloat(metadata(plate, 'weight') ?? '');
      if (!p.filaments.length && Number.isFinite(w) && w > 0) {
        const f = projectFilament(1);
        f.grams = w;
        p.filaments.push(f);
      }
      p.thumbnail = await thumbnail(idx);
      if (p.minutes !== null || p.filaments.length) result.plates.push(p);
    }
    result.isSliced = result.plates.length > 0;
  }

  // 4. Proyecto sin laminar: placas, objetos y filamentos asignados, sin gramos ni tiempo
  if (!result.plates.length) {
    for (const idx of [...plateObjects.keys()].sort((a, b) => a - b)) {
      const p: ImportedPlate = { index: idx, name: plateNames.get(idx) ?? '', objects: plateObjects.get(idx) ?? [], minutes: null, filaments: [], thumbnail: null };
      const slots = [...(plateSlots.get(idx) ?? [])].sort((a, b) => a - b);
      p.filaments = (slots.length ? slots : [1]).map((slot) => {
        const f = projectFilament(slot);
        f.parts = plateSlotParts.get(idx)?.get(slot) ?? [];
        return f;
      });
      p.thumbnail = await thumbnail(idx);
      result.plates.push(p);
    }
    if (!result.plates.length && (colors.length || types.length)) {
      const p: ImportedPlate = { index: 1, name: '', objects: [], minutes: null, filaments: [], thumbnail: await thumbnail(1) };
      for (let s = 1; s <= Math.max(colors.length, types.length); s++) p.filaments.push(projectFilament(s));
      result.plates.push(p);
    }
  }
  if (!result.plates.length) throw new ImportError('No se ha encontrado información de impresión en el archivo.');
  return result;
}

/** Lee el principio y el final del G-code (ahí están los datos) sin cargar todo el archivo. */
async function readHeadAndTail(file: File, chunk = 400_000): Promise<string> {
  if (file.size <= chunk * 2) return await file.text();
  const head = await file.slice(0, chunk).text();
  const tail = await file.slice(file.size - chunk).text();
  return head + '\n' + tail;
}

export async function importGCode(file: File): Promise<ImportResult> {
  const text = await readHeadAndTail(file);
  const cfg = parseCommentConfig(text);
  const result: ImportResult = { fileName: file.name, slicer: '', printerModel: '', isSliced: false, plates: [], layerHeight: 0, infillPercent: 0, wallLoops: 0, nozzle: 0, supports: false };

  const first = text.slice(0, 600).toLowerCase();
  if (first.includes('bambustudio')) result.slicer = 'Bambu Studio';
  else if (first.includes('orcaslicer')) result.slicer = 'OrcaSlicer';
  else if (first.includes('prusaslicer')) result.slicer = 'PrusaSlicer';
  else if (first.includes('cura')) result.slicer = 'Cura';
  else if (first.includes('superslicer')) result.slicer = 'SuperSlicer';

  let minutes: number | null = null;
  if (cfg['total estimated time']) minutes = parseDuration(cfg['total estimated time']);
  if (minutes === null && cfg['estimated printing time (normal mode)']) minutes = parseDuration(cfg['estimated printing time (normal mode)']);
  if (minutes === null && cfg['model printing time']) minutes = parseDuration(cfg['model printing time']);
  if (minutes === null && cfg['time'] && Number.isFinite(parseFloat(cfg['time']))) minutes = parseFloat(cfg['time']) / 60;

  const colors = splitList(cfg['filament_colour'] ?? cfg['extruder_colour'] ?? '');
  const types = splitList(cfg['filament_type'] ?? '');
  const vendors = splitList(cfg['filament_vendor'] ?? '');
  const profiles = splitList(cfg['filament_settings_id'] ?? '');
  const nums = (s: string | undefined) => splitList(s ?? '').map(parseFloat).filter(Number.isFinite);
  const densities = nums(cfg['filament_density']);
  const diameters = nums(cfg['filament_diameter']);
  const costs = nums(cfg['filament_cost']);
  let grams = nums(cfg['filament used [g]']);
  if (!grams.length) grams = nums(cfg['total filament weight [g]'] ?? cfg['total filament used [g]']);
  let mm = nums(cfg['filament used [mm]']);
  if (!mm.length) mm = nums(cfg['total filament length [mm]']);
  const curaMeters = nums((cfg['filament used'] ?? '').replace(/m/g, ''));

  const density = (i: number) => (i < densities.length ? densities[i] : densities[0] ?? 1.24);
  const diameter = (i: number) => (i < diameters.length ? diameters[i] : diameters[0] ?? 1.75);
  const gramsFrom = (length: number, i: number) => {
    const r = diameter(i) / 2;
    return (length * Math.PI * r * r) / 1000 * density(i);
  };
  const makeFilament = (slot: number): ImportedFilament => {
    const i = slot - 1;
    const f = newFilament(slot);
    if (i >= 0 && i < colors.length) f.colorHex = normalizeHex(colors[i]);
    if (i >= 0 && i < types.length) f.type = types[i];
    if (i >= 0 && i < vendors.length) f.vendor = vendors[i];
    if (i >= 0 && i < profiles.length) f.name = cleanProfile(profiles[i]);
    if (i >= 0 && i < costs.length && costs[i] > 0) f.costPerKg = costs[i];
    f.density = density(Math.max(i, 0));
    return f;
  };

  const measured = grams.length ? grams.length : mm.length ? mm.length : curaMeters.length;
  const usedSlots = splitList(cfg['filament'] ?? '').map((x) => parseInt(x, 10)).filter(Number.isFinite);
  const slots = usedSlots.length === measured && measured > 0 ? usedSlots : Array.from({ length: Math.max(measured, 1) }, (_, i) => i + 1);
  if (!grams.length && mm.length) grams = mm.map((v, k) => gramsFrom(v, slots[k] - 1));
  if (!grams.length && curaMeters.length) grams = curaMeters.map((v, k) => gramsFrom(v * 1000, slots[k] - 1));

  let filaments: ImportedFilament[] = [];
  if (!grams.length) {
    for (let i = 0; i < Math.max(colors.length, types.length, 1); i++) filaments.push(makeFilament(i + 1));
  } else {
    grams.forEach((g, k) => {
      const f = makeFilament(k < slots.length ? slots[k] : k + 1);
      f.grams = g;
      if (k < mm.length) f.meters = mm[k] / 1000;
      filaments.push(f);
    });
    if (filaments.some((f) => f.grams > 0)) filaments = filaments.filter((f) => f.grams > 0);
  }

  result.printerModel = cfg['printer_model'] ?? cfg['printer_settings_id'] ?? '';
  result.layerHeight = num(cfg['layer_height']);
  result.infillPercent = percent(cfg['sparse_infill_density'] ?? cfg['fill_density'] ?? cfg['infill_sparse_density']);
  result.wallLoops = Math.trunc(num(cfg['wall_loops'] ?? cfg['perimeters']));
  result.nozzle = num(splitList(cfg['nozzle_diameter'] ?? '')[0]);
  result.supports = (cfg['enable_support'] ?? cfg['support_material']) === '1';

  result.plates = [{ index: 1, name: '', objects: [], minutes, filaments, thumbnail: await gcodeThumbnail(text) }];
  result.isSliced = minutes !== null || filaments.some((f) => f.grams > 0);
  if (!result.isSliced) throw new ImportError('No se ha encontrado información de impresión en el archivo.');
  return result;
}

// -- Crear el cálculo --------------------------------------------------------------------------

const rgb = (hex: string): [number, number, number] => {
  const s = hex.replace('#', '').toUpperCase();
  const v = parseInt(s.slice(0, 6), 16);
  return s.length >= 6 && Number.isFinite(v) ? [(v >> 16) & 255, (v >> 8) & 255, v & 255] : [128, 128, 128];
};

/** El filamento del inventario que mejor encaja con el del archivo (tipo, color y marca). */
export function bestMatch(f: ImportedFilament, filaments: Filament[]): Filament | undefined {
  const target = rgb(f.colorHex);
  let best: [Filament, number] | undefined;
  for (const c of filaments) {
    if (c.archived) continue;
    const typeLabel = label(FILAMENT_TYPES, c.type).toLowerCase();
    const typeOK = !f.type || typeLabel === f.type.toLowerCase() || f.type.toLowerCase().startsWith(typeLabel);
    if (!typeOK) continue;
    const cc = rgb(c.colorHex);
    let distance = Math.hypot(target[0] - cc[0], target[1] - cc[1], target[2] - cc[2]);
    if (f.vendor && c.brand.toLowerCase() === f.vendor.toLowerCase()) distance -= 10;
    const finishWord = c.finish.toLowerCase();
    if (c.finish !== 'basic' && f.name.toLowerCase().includes(finishWord)) distance -= 10;
    if (distance >= 60) continue;
    if (best && best[1] <= distance) continue;
    best = [c, distance];
  }
  return best?.[0];
}

/** Crea un cálculo a partir de las placas elegidas de un archivo importado (sin miniatura: la sube la vista). */
export function makeJob(result: ImportResult, plates: ImportedPlate[], settings: StudioSettings, filaments: Filament[], printerID: string | null): PrintJob {
  const job = newJob(settings, printerID);
  job.name = baseName(result.fileName);
  job.sourceFile = result.fileName;
  job.slicer = result.slicer;
  job.sourcePrinter = result.printerModel;
  job.layerHeight = result.layerHeight;
  job.infillPercent = result.infillPercent;
  job.wallLoops = result.wallLoops;
  job.nozzle = result.nozzle;
  job.supports = result.supports;
  job.printMinutes = Math.round(plates.reduce((a, p) => a + (p.minutes ?? 0), 0) * 100) / 100;

  const objects = plates.flatMap((p) => p.objects);
  const platesText = plates.length === 1 ? `Placa ${plates[0].index}` : 'Placas ' + plates.map((p) => p.index).join(', ');
  job.plateSummary = objects.length ? `${platesText} · ${objects.join(', ')}` : platesText;

  // Juntar el mismo filamento (misma posición) de varias placas
  const bySlot = new Map<number, ImportedFilament>();
  const order: number[] = [];
  for (const p of plates) {
    for (const f of p.filaments) {
      const ex = bySlot.get(f.slot);
      if (ex) {
        ex.grams += f.grams;
        ex.meters += f.meters;
        for (const n of f.parts) if (!ex.parts.includes(n)) ex.parts.push(n);
      } else {
        bySlot.set(f.slot, structuredClone(f));
        order.push(f.slot);
      }
    }
  }
  job.materials = order.map((s) => {
    const f = bySlot.get(s)!;
    const m: MaterialUse = {
      id: uuid(),
      label: [f.name || f.vendor, f.type].filter(Boolean).join(' · '),
      type: f.type,
      colorHex: f.colorHex,
      grams: Math.round(f.grams * 100) / 100,
      manualPricePerKg: f.costPerKg ?? 20,
      filamentID: bestMatch(f, filaments)?.id ?? null,
      part: f.parts.join(', '),
      sourceHex: f.colorHex
    };
    return m;
  });
  return job;
}

export { filamentName };
