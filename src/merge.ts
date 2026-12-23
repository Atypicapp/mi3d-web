// Mezcla a tres bandas: `base` es lo que había cuando se empezó a editar, `mine` lo que se guarda
// aquí y `theirs` lo que guardó mientras tanto el otro dispositivo. Cada uno conserva los campos
// que cambió; si los dos cambiaron el mismo, queda el de aquí (el último en guardar).

type Obj = Record<string, any>;

export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Obj, y = b as Obj;
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => k in y && same(x[k], y[k]));
}

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isBlank = (v: unknown): boolean =>
  v === undefined || v === null || v === '' || v === false || v === 0 || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length);
const withIds = (v: unknown): v is Obj[] => Array.isArray(v) && v.every((x) => isObj(x) && typeof x.id === 'string');

// Existencias: si los dos descuentan a la vez, se suman los dos movimientos.
const COUNTERS: Record<string, string[]> = {
  filament: ['remainingWeight', 'spoolsInStock'],
  supply: ['stock'],
  product: ['stock', 'soldCount'],
  job: ['timesPrinted']
};

function mergeLists(base: Obj[], mine: Obj[], theirs: Obj[]): Obj[] {
  const b = new Map(base.map((x) => [x.id, x]));
  const m = new Map(mine.map((x) => [x.id, x]));
  const out: Obj[] = [];
  const t = new Map(theirs.map((x) => [x.id, x]));
  for (const x of mine) {
    const other = t.get(x.id), old = b.get(x.id);
    if (other) out.push(mergeValue(old, x, other) as Obj);
    else if (!old || !same(old, x)) out.push(x); // nuevo aquí, o borrado allí pero editado aquí
  }
  for (const x of theirs) {
    if (m.has(x.id)) continue;
    const old = b.get(x.id);
    if (!old || !same(old, x)) out.push(x);
  }
  return out;
}

function mergeValue(base: unknown, mine: unknown, theirs: unknown): unknown {
  if (same(mine, theirs) || same(base, theirs)) return mine;
  if (same(base, mine)) return theirs;
  // Los formularios rellenan los campos que no existían con su valor vacío: eso no es un cambio.
  if (base === undefined && isBlank(mine)) return theirs;
  if (withIds(mine) && withIds(theirs)) return mergeLists(withIds(base) ? base : [], mine, theirs);
  if (isObj(mine) && isObj(theirs)) return mergeObjects(isObj(base) ? base : {}, mine, theirs);
  return mine;
}

function mergeObjects(base: Obj, mine: Obj, theirs: Obj): Obj {
  const out: Obj = {};
  for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const v = mergeValue(base[k], mine[k], theirs[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** Sin tratar las existencias de forma especial: si se escribe una cifra, vale esa. */
export const mergeFields = mergeObjects;

export function merge3(kind: string, base: Obj, mine: Obj, theirs: Obj): Obj {
  const out = mergeObjects(base, mine, theirs);
  for (const k of COUNTERS[kind] ?? []) {
    const [b, m, t] = [base[k], mine[k], theirs[k]];
    if (typeof b === 'number' && typeof m === 'number' && typeof t === 'number' && m !== b && t !== b) out[k] = Math.max(0, t + m - b);
  }
  return out;
}
