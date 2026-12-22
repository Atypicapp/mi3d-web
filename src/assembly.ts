// Montaje 3D del producto (port de Assembly.swift): se lee el .3mf con la pieza montada, se separa la
// malla por filamento y se guarda en el formato compacto «.i3dm», el mismo que usan la app del iPhone
// y la web de los catálogos.
import { unzipSync, type Unzipped } from 'fflate';
import { catalogue } from './data';
import { filamentName, nowIso } from './models';
import { allParts, type Product } from './sales';
import { cleanPartName, normalizeHex, splitList } from './slicer';

export interface AssemblyGroup {
  id: string;
  extruder: number;
  name: string;
  fileHex: string;
  triangles: number;
  materialKey: string; // material del cálculo al que se enlaza
}

export interface ProductAssembly {
  meshFile: string; // en la web, referencia «@file:»
  sourceName: string;
  triangleCount: number;
  groups: AssemblyGroup[];
  importedAt: string;
}

export const groupName = (g: AssemblyGroup): string => g.name.trim() || `Filamento ${g.extruder}`;

// -- Lectura del .3mf ------------------------------------------------------------------------

type Matrix = number[] | null; // m00 m01 m02 m10 … m32 (vectores fila)
interface Ref { id: string; path?: string; transform: Matrix }
interface MeshObject { vertices: number[]; triangles: number[]; paint: number[]; components: Ref[] }
interface Model { objects: Map<string, MeshObject>; build: Ref[] }

const matrix = (s?: string): Matrix => {
  const v = (s ?? '').trim().split(/\s+/).map(Number);
  return v.length === 12 && v.every(Number.isFinite) ? v : null;
};

/** Estado de un triángulo pintado (Bambu, Orca, Prusa): el color que ocupa más superficie. */
export function paintState(code: string): number {
  const nibbles = [...code].reverse().map((c) => parseInt(c, 16)).filter((n) => !Number.isNaN(n));
  let i = 0;
  const weights = new Map<number, number>();
  const node = (w: number, depth: number): void => {
    if (depth >= 16 || i >= nibbles.length) return;
    const c = nibbles[i++];
    const splits = c & 3;
    if (splits === 0) {
      let state = c >> 2;
      if (state === 3) state = (i < nibbles.length ? nibbles[i++] : 0) + 3;
      weights.set(state, (weights.get(state) ?? 0) + w);
    } else {
      for (let k = 0; k <= splits; k++) node(w / (splits + 1), depth + 1);
    }
  };
  node(1, 0);
  return [...weights].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
}

// Los .model pueden ocupar decenas de MB: se recorren etiqueta a etiqueta, sin montar el árbol XML.
function readModel(text: string): Model {
  const model: Model = { objects: new Map(), build: [] };
  let current: MeshObject | null = null;
  const tags = /<(\/?)([\w.-]+:)?(object|vertex|triangle|component|item)\b([^>]*)>/g;
  const attrs = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m: RegExpExecArray | null;
  while ((m = tags.exec(text))) {
    const [, closing, , name, rest] = m;
    if (closing) {
      if (name === 'object') current = null;
      continue;
    }
    const a: Record<string, string> = {};
    attrs.lastIndex = 0;
    let x: RegExpExecArray | null;
    while ((x = attrs.exec(rest))) a[x[1]] = x[2] ?? x[3];
    if (name === 'object') {
      current = { vertices: [], triangles: [], paint: [], components: [] };
      model.objects.set(a.id ?? '', current);
    } else if (name === 'vertex') {
      current?.vertices.push(Number(a.x) || 0, Number(a.y) || 0, Number(a.z) || 0);
    } else if (name === 'triangle') {
      if (!current || a.v1 === undefined || a.v2 === undefined || a.v3 === undefined) continue;
      current.triangles.push(Number(a.v1), Number(a.v2), Number(a.v3));
      const code = a.paint_color ?? a['slic3rpe:mmu_segmentation'] ?? a.mmu_segmentation;
      current.paint.push(code ? paintState(code) : 0);
    } else if (name === 'component') {
      if (current && a.objectid) current.components.push({ id: a.objectid, path: a['p:path'] ?? a.path, transform: matrix(a.transform) });
    } else if (a.objectid && (a.printable ?? '1') !== '0') {
      model.build.push({ id: a.objectid, path: a['p:path'] ?? a.path, transform: matrix(a.transform) });
    }
  }
  return model;
}

/** Primero a y después b. */
function multiply(a: Matrix, b: Matrix): Matrix {
  if (!a) return b;
  if (!b) return a;
  const at = (x: number[], r: number, c: number) => (r === 3 ? (c < 3 ? x[9 + c] : 1) : c < 3 ? x[r * 3 + c] : 0);
  const out = new Array<number>(12).fill(0);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += at(a, r, k) * at(b, k, c);
      out[r < 3 ? r * 3 + c : 9 + c] = sum;
    }
  }
  return out;
}

export interface Parsed {
  positions: number[];
  indices: number[]; // ordenados por grupo
  groups: { extruder: number; start: number; count: number; names: string[] }[];
  colors: string[];
}

const clean = (p: string): string => p.replace(/^\//, '');
const kids = (el: Element, tag: string): Element[] => Array.from(el.children).filter((c) => c.localName === tag);
const meta = (el: Element, key: string): string | undefined => kids(el, 'metadata').find((m) => m.getAttribute('key') === key)?.getAttribute('value') ?? undefined;

function fileColors(zip: Unzipped, text: (p: string) => string | null): string[] {
  const raw = text('Metadata/project_settings.config');
  if (raw) {
    try {
      const list = (JSON.parse(raw) as Record<string, unknown>).filament_colour;
      if (Array.isArray(list)) return list.map((c) => normalizeHex(String(c)));
      if (typeof list === 'string') return splitList(list).map(normalizeHex);
    } catch { /* sin colores de Bambu */ }
  }
  const prusa = zip['Metadata/Slic3r_PE.config'] ? text('Metadata/Slic3r_PE.config') : null;
  const line = prusa?.match(/^;\s*(?:extruder_colour|filament_colour)\s*=\s*(.+)$/m)?.[1];
  return line ? splitList(line).filter((c) => c.length >= 7).map(normalizeHex) : [];
}

export function parse3mf(buf: Uint8Array): Parsed {
  let zip: Unzipped;
  try {
    zip = unzipSync(buf, { filter: (f) => /\.(model|config)$/i.test(f.name) });
  } catch {
    throw new Error('El archivo no es un proyecto .3mf válido.');
  }
  zip = Object.fromEntries(Object.entries(zip).map(([k, v]) => [clean(k), v]));
  const text = (p: string): string | null => (zip[p] ? new TextDecoder().decode(zip[p]) : null);
  const xml = (p: string): Element | null => {
    const t = text(p);
    return t ? new DOMParser().parseFromString(t, 'application/xml').documentElement : null;
  };
  const MAIN = '3D/3dmodel.model';
  if (!zip[MAIN]) throw new Error('El archivo no es un proyecto .3mf válido (no tiene 3D/3dmodel.model).');
  const files = new Map<string, Model>();
  const reader = (p: string): Model | null => {
    const hit = files.get(p);
    if (hit) return hit;
    const t = text(p);
    if (t === null) return null;
    const m = readModel(t);
    files.set(p, m);
    return m;
  };

  // Partes y extrusores (Bambu / Orca)
  const objectExtruder = new Map<string, number>();
  const partExtruder = new Map<string, number>(); // «objeto/parte»
  const partName = new Map<string, string>();
  const skip = new Set<string>(); // modificadores, bloqueadores…
  let plate: string[] = [];
  const config = xml('Metadata/model_settings.config');
  if (config) {
    for (const obj of kids(config, 'object')) {
      const oid = obj.getAttribute('id');
      if (!oid) continue;
      const e = Number(meta(obj, 'extruder'));
      if (e > 0) objectExtruder.set(oid, e);
      let named = false;
      for (const part of kids(obj, 'part')) {
        const key = `${oid}/${part.getAttribute('id')}`;
        if ((part.getAttribute('subtype') ?? 'normal_part') !== 'normal_part') {
          skip.add(key);
          continue;
        }
        const pe = Number(meta(part, 'extruder'));
        if (pe > 0) partExtruder.set(key, pe);
        const n = cleanPartName(meta(part, 'name') ?? '');
        if (n) {
          partName.set(key, n);
          named = true;
        }
      }
      const n = meta(obj, 'name');
      if (!named && n) partName.set(`${oid}/`, cleanPartName(n));
    }
    // Solo la primera placa que tenga piezas.
    for (const p of kids(config, 'plate')) {
      const ids = kids(p, 'model_instance').map((i) => meta(i, 'object_id')).filter((x): x is string => !!x);
      if (ids.length) {
        plate = ids;
        break;
      }
    }
  }

  // Volúmenes de PrusaSlicer (rangos de triángulos con su extrusor)
  const volumes = new Map<string, { first: number; last: number; extruder: number; name: string }[]>();
  const prusa = xml('Metadata/Slic3r_PE_model.config');
  if (prusa) {
    for (const obj of kids(prusa, 'object')) {
      const oid = obj.getAttribute('id');
      if (!oid) continue;
      const objE = Number(meta(obj, 'extruder')) || 1;
      if (!objectExtruder.has(oid)) objectExtruder.set(oid, objE);
      volumes.set(oid, kids(obj, 'volume').map((v) => ({
        first: Number(v.getAttribute('firstid')) || 0,
        last: Number(v.getAttribute('lastid') ?? -1),
        extruder: (meta(v, 'volume_type') ?? 'ModelPart') === 'ModelPart' ? Number(meta(v, 'extruder')) || objE : -1,
        name: cleanPartName(meta(v, 'name') ?? '')
      })));
    }
  }

  const positions: number[] = [];
  const byExtruder = new Map<number, number[]>();
  const names = new Map<number, string[]>();

  const emit = (o: MeshObject, t: Matrix, baseE: number, name: string | undefined, top: string): void => {
    const base = positions.length / 3;
    const count = o.vertices.length / 3;
    for (let i = 0; i < count; i++) {
      const x = o.vertices[i * 3], y = o.vertices[i * 3 + 1], z = o.vertices[i * 3 + 2];
      if (t) positions.push(x * t[0] + y * t[3] + z * t[6] + t[9], x * t[1] + y * t[4] + z * t[7] + t[10], x * t[2] + y * t[5] + z * t[8] + t[11]);
      else positions.push(x, y, z);
    }
    const vols = volumes.get(top);
    for (let f = 0; f < o.triangles.length / 3; f++) {
      let e = baseE;
      let n = name;
      const v = vols?.find((w) => f >= w.first && f <= w.last);
      if (v) {
        if (v.extruder < 0) continue;
        e = v.extruder;
        n = v.name || name;
      }
      const painted = o.paint[f] ?? 0;
      if (painted > 0) e = painted;
      const a = o.triangles[f * 3], b = o.triangles[f * 3 + 1], c = o.triangles[f * 3 + 2];
      if (!(a < count && b < count && c < count)) continue;
      let list = byExtruder.get(e);
      if (!list) byExtruder.set(e, (list = []));
      list.push(base + a, base + b, base + c);
      if (n) {
        const label = painted > 0 ? `${n} (pintado)` : n;
        const known = names.get(e) ?? [];
        if (!known.includes(label)) names.set(e, [...known, label]);
      }
    }
  };

  const walk = (id: string, path: string, t: Matrix, top: string, depth: number, part: string): void => {
    const o = depth < 8 ? reader(path)?.objects.get(id) : undefined;
    if (!o) return;
    if (o.vertices.length && o.triangles.length) {
      const key = `${top}/${part}`;
      if (skip.has(key)) return;
      const e = partExtruder.get(key) ?? objectExtruder.get(top) ?? 1;
      emit(o, t, Math.max(1, e), partName.get(key) ?? partName.get(`${top}/`), top);
    }
    for (const c of o.components) {
      walk(c.id, c.path ? clean(c.path) : path, multiply(c.transform, t), top, depth + 1, depth === 0 ? c.id : part);
    }
  };

  const main = reader(MAIN)!;
  let items = main.build;
  if (plate.length) {
    const wanted = items.filter((i) => plate.includes(i.id));
    if (wanted.length) items = wanted;
  }
  if (!items.length) items = [...main.objects.keys()].sort().map((id) => ({ id, transform: null }));
  const seen = new Set<string>(); // varias copias en la placa se dibujan una sola vez
  for (const item of items) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    walk(item.id, item.path ? clean(item.path) : MAIN, item.transform, item.id, 0, '');
  }

  if (!positions.length || !byExtruder.size) {
    throw new Error('No se ha encontrado ninguna pieza con malla. Guarda el proyecto (Archivo › Guardar proyecto), no la placa laminada.');
  }
  const out: Parsed = { positions, indices: [], groups: [], colors: fileColors(zip, text) };
  for (const e of [...byExtruder.keys()].sort((a, b) => a - b)) {
    const tris = byExtruder.get(e)!;
    out.groups.push({ extruder: e, start: out.indices.length / 3, count: tris.length / 3, names: names.get(e) ?? [] });
    for (const i of tris) out.indices.push(i);
  }
  return out;
}

// -- Archivo .i3dm ---------------------------------------------------------------------------
// «I3DM» · versión · vértices · triángulos · grupos · caja (6 × f32) · grupos (inicio, nº, extrusor)
// · posiciones u16 normalizadas a la caja (rellenas a múltiplo de 4) · índices u32. Little endian.

export function encodeMesh(p: Parsed): Uint8Array {
  const vc = p.positions.length / 3;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.positions.length; i++) {
    const k = i % 3, v = p.positions[i];
    if (v < min[k]) min[k] = v;
    if (v > max[k]) max[k] = v;
  }
  const head = 44 + p.groups.length * 12;
  const vertexEnd = Math.ceil((head + vc * 6) / 4) * 4;
  const out = new Uint8Array(vertexEnd + p.indices.length * 4);
  const d = new DataView(out.buffer);
  out.set(new TextEncoder().encode('I3DM'));
  [1, vc, p.indices.length / 3, p.groups.length].forEach((v, i) => d.setUint32(4 + i * 4, v, true));
  [...min, ...max].forEach((v, i) => d.setFloat32(20 + i * 4, v, true));
  p.groups.forEach((g, i) => [g.start, g.count, g.extruder].forEach((v, j) => d.setUint32(44 + i * 12 + j * 4, v, true)));
  for (let i = 0; i < p.positions.length; i++) {
    const k = i % 3, span = max[k] - min[k];
    d.setUint16(head + i * 2, span > 0 ? Math.min(65535, Math.max(0, Math.round(((p.positions[i] - min[k]) / span) * 65535))) : 0, true);
  }
  for (let i = 0; i < p.indices.length; i++) d.setUint32(vertexEnd + i * 4, p.indices[i], true);
  return out;
}

export interface Mesh {
  positions: Float32Array;
  indices: Uint32Array;
  groups: { start: number; count: number }[];
}

export function decodeMesh(buf: ArrayBuffer): Mesh {
  const d = new DataView(buf);
  if (buf.byteLength < 44 || new TextDecoder().decode(buf.slice(0, 4)) !== 'I3DM') throw new Error('El archivo del montaje no es válido.');
  const vc = d.getUint32(8, true), tc = d.getUint32(12, true), gc = d.getUint32(16, true);
  const min = [0, 1, 2].map((k) => d.getFloat32(20 + k * 4, true)), max = [0, 1, 2].map((k) => d.getFloat32(32 + k * 4, true));
  const groups = Array.from({ length: gc }, (_, i) => ({ start: d.getUint32(44 + i * 12, true), count: d.getUint32(48 + i * 12, true) }));
  const head = 44 + gc * 12;
  const positions = new Float32Array(vc * 3);
  for (let i = 0; i < vc * 3; i++) positions[i] = min[i % 3] + (d.getUint16(head + i * 2, true) / 65535) * (max[i % 3] - min[i % 3]);
  const at = Math.ceil((head + vc * 6) / 4) * 4;
  return { positions, indices: new Uint32Array(buf.slice(at, at + tc * 12)), groups };
}

// -- Enlace con los materiales del producto ---------------------------------------------------

export interface Material { key: string; label: string; hex: string; part: string; sourceHex: string }

export function productMaterials(p: Product): Material[] {
  const cat = catalogue();
  const parts = allParts(p);
  const out: Material[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const job = cat.jobs.find((j) => j.id === part.jobID);
    for (const m of job?.materials ?? []) {
      if (!m.id || seen.has(m.id)) continue;
      seen.add(m.id);
      const x = m as unknown as Record<string, string>;
      const f = cat.filaments.find((v) => v.id === (part.filamentOverrides?.[m.id] ?? m.filamentID));
      const hex = normalizeHex(f?.colorHex || x.colorHex || '#CCCCCC');
      const name = f ? filamentName(f) : x.label || 'Sin filamento';
      const piece = String(x.part ?? '').trim();
      out.push({ key: m.id, label: piece ? `${piece} · ${name}` : name, hex, part: piece, sourceHex: normalizeHex(x.sourceHex || x.colorHex || hex) });
    }
  }
  return out;
}

/** Enlace inicial: por nombre de pieza, después por el color más parecido y si no, por orden. */
export function autoLink(groups: AssemblyGroup[], mats: Material[]): AssemblyGroup[] {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  return groups.map((g, i) => {
    const named = mats.find((m) => m.part && g.name.toLowerCase().includes(m.part.toLowerCase()));
    if (named) return { ...g, materialKey: named.key };
    const t = rgb(g.fileHex);
    let best: Material | undefined, dist = Infinity;
    for (const m of mats) {
      const c = rgb(m.sourceHex);
      const d = t.reduce((a, v, k) => a + (v - c[k]) ** 2, 0);
      if (d < dist) [best, dist] = [m, d];
    }
    return { ...g, materialKey: best && dist < 60 * 60 * 3 ? best.key : (mats[i]?.key ?? '') };
  });
}

export function buildAssembly(parsed: Parsed, sourceName: string, meshFile: string, p: Product): ProductAssembly {
  const groups = parsed.groups.map((g): AssemblyGroup => ({
    id: `e${g.extruder}`,
    extruder: g.extruder,
    name: g.names.slice(0, 4).join(', '),
    fileHex: parsed.colors[g.extruder - 1] ?? '#CCCCCC',
    triangles: g.count,
    materialKey: ''
  }));
  return { meshFile, sourceName, triangleCount: parsed.indices.length / 3, groups: autoLink(groups, productMaterials(p)), importedAt: nowIso() };
}

/** Color de cada grupo: el del filamento enlazado o, si no hay enlace, el del archivo. */
export function assemblyColors(p: Product, a: ProductAssembly): string[] {
  const mats = productMaterials(p);
  return a.groups.map((g) => mats.find((m) => m.key === g.materialKey)?.hex ?? g.fileHex);
}
