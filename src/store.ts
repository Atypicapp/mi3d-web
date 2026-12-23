import { STUDIO } from './config';
import * as idb from './db';
import { merge3, mergeFields, same } from './merge';
import { nowIso, uuid } from './models';
import { supabase } from './supabase';

/** Un documento de la base de datos (filamento, impresora, pedido...). `data` es el JSON de la app de iPhone. */
export interface Doc<T = Record<string, any>> {
  id: string;
  studio: string;
  kind: string;
  data: T;
  deleted: boolean;
  updated_at: string;
}

/**
 * Un cambio por enviar. `base` es la versión de la que se partió (undefined si es un documento nuevo)
 * y `rev` la fecha del servidor sobre la que se guarda: si allí ya hay otra, se mezclan los cambios.
 */
interface Pending {
  id: string;
  doc: Doc;
  base?: { data: Record<string, any>; deleted: boolean };
  rev: string | null;
  mark: string; // identifica este guardado (viaja en data._w) para reconocerlo si se corta la red
  past: string[]; // guardados anteriores de este mismo cambio, por si llegaron
  error?: string;
}

const docs = new Map<string, Doc>();
let queue = new Map<string, Pending>();
/** Los documentos como estaban al abrir la pantalla: de ahí parte lo que se edita en ella. */
let opened = new Map<string, Doc>();
export const markOpened = (): void => {
  opened = new Map(docs);
};
let lastSync = '';
let started = false;
let loaded = false;
/** true cuando ya se ha leído la caché local (antes de eso las listas están vacías). */
export const isLoaded = (): boolean => loaded;
const listeners = new Set<() => void>();

export type SyncState = 'ok' | 'sincronizando' | 'sin conexión' | 'error';
let syncState: SyncState = 'sincronizando';
export const getSyncState = (): SyncState => syncState;
export const pendingCount = (): number => queue.size;
/** Cambios que la base de datos no ha aceptado (no es un problema de conexión). */
export const rejected = (): { id: string; kind: string; error: string; data: Record<string, any> }[] =>
  [...queue.values()].filter((p) => p.error).map((p) => ({ id: p.id, kind: p.doc.kind, error: p.error!, data: p.doc.data }));

function setState(s: SyncState) {
  syncState = s;
  notify();
}

let notifyTimer: number | undefined;
function notify() {
  // Agrupa avisos seguidos (una importación o una descarga larga cambia miles de filas).
  if (notifyTimer !== undefined) return;
  notifyTimer = window.setTimeout(() => {
    notifyTimer = undefined;
    listeners.forEach((fn) => fn());
  }, 30);
}

export function onChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Llega una versión del servidor (al ponerse al día o en tiempo real). */
function apply(row: Doc): void {
  const p = queue.get(row.id);
  if (!p) {
    const current = docs.get(row.id);
    if (!current || current.updated_at <= row.updated_at) docs.set(row.id, row);
    return;
  }
  // Hay un cambio de aquí sin enviar: se mezcla con lo que llega.
  if (p.rev !== null && row.updated_at <= p.rev) return;
  if (row.data?._w && (row.data._w === p.mark || p.past.includes(row.data._w))) {
    // Es nuestro propio guardado, que sí llegó.
    p.rev = row.updated_at;
    p.base = { data: row.data, deleted: row.deleted };
    return;
  }
  const data = merge3(p.doc.kind, p.base?.data ?? {}, p.doc.data, row.data);
  // Borrar aquí gana, salvo que el otro lo haya cambiado; y editar aquí recupera lo que borró el otro.
  const deleted = p.doc.deleted && (row.deleted || same(strip(p.base?.data), strip(row.data)));
  p.base = { data: row.data, deleted: row.deleted };
  p.rev = row.updated_at;
  p.doc = { ...p.doc, data: { ...data, _w: p.mark }, deleted };
  docs.set(row.id, p.doc);
  void idb.putMany('queue', [p]);
}

const strip = (d: Record<string, any> | undefined): Record<string, any> => {
  const { _w, updatedAt, ...rest } = d ?? {};
  return rest;
};

const SYNC_FIELDS = ['id', 'studio', 'kind', 'data', 'deleted', 'updated_at'] as const;
const clean = (d: Doc): Doc => {
  const o: Partial<Doc> = {};
  for (const k of SYNC_FIELDS) (o as Record<string, unknown>)[k] = d[k];
  return o as Doc;
};

/** Arranca la sincronización: caché local + descarga + tiempo real. */
export async function start(): Promise<void> {
  if (started) return;
  started = true;

  for (const d of await idb.all<Doc>('docs')) docs.set(d.id, d);
  for (const p of await idb.all<Pending & Doc>('queue')) {
    // Las versiones anteriores a la 0.25 guardaban el documento tal cual.
    queue.set(p.id, p.doc ? p : { id: p.id, doc: clean(p), rev: null, mark: uuid(), past: [] });
  }
  markOpened();
  lastSync = (await idb.getMeta<string>('lastSync')) ?? '';
  loaded = true;
  notify();

  await pull();
  await flush();

  supabase
    .channel('docs-cambios')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: `studio=eq.${STUDIO}` }, (payload) => {
      const row = payload.new as Doc | undefined;
      if (row && row.id) {
        apply(row);
        void idb.putMany('docs', [clean(docs.get(row.id) ?? row)]);
        notify();
      }
    })
    // Al (re)conectar se pide lo que haya cambiado mientras no había tiempo real.
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') void pull().then(flush);
    });

  // Al volver a abrir la app o recuperar la conexión, se pone al día.
  const refresh = () => {
    void pull().then(flush);
  };
  window.addEventListener('online', refresh);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refresh();
  });
}

let pulling: Promise<void> | null = null;
/** Descarga lo que haya cambiado desde la última sincronización. */
export function pull(): Promise<void> {
  pulling ??= pullNow().finally(() => (pulling = null));
  return pulling;
}

async function pullNow(): Promise<void> {
  try {
    setState('sincronizando');
    // Un minuto de margen: dos guardados casi a la vez pueden aparecer desordenados.
    const since = lastSync ? new Date(Date.parse(lastSync) - 60000).toISOString() : '';
    const pageSize = 1000;
    let from = 0;
    const fresh: Doc[] = [];
    for (;;) {
      let q = supabase
        .from('docs')
        .select('id, studio, kind, data, deleted, updated_at')
        .eq('studio', STUDIO)
        .order('updated_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + pageSize - 1);
      if (since) q = q.gte('updated_at', since);
      const { data, error } = await q;
      if (error) throw error;
      for (const row of (data ?? []) as Doc[]) {
        fresh.push(row);
      }
      if (!data || data.length < pageSize) break;
      from += pageSize;
    }
    for (const row of fresh) {
      apply(row);
      if (row.updated_at > lastSync) lastSync = row.updated_at;
    }
    await idb.putMany('docs', fresh.map((row) => clean(docs.get(row.id) ?? row)));
    await idb.setMeta('lastSync', lastSync);
    settle();
  } catch {
    setState('sin conexión');
  }
}

const settle = (): void => setState([...queue.values()].some((p) => p.error) ? 'error' : 'ok');

const FIELDS = 'id, studio, kind, data, deleted, updated_at';
class Offline extends Error {}

/** Un fallo sin código es de red; con código, la base de datos no lo acepta. */
function check(error: { message?: string; code?: string } | null, status: number): void {
  if (!error) return;
  if (!status || status >= 500 || status === 401 || status === 408 || status === 429) throw new Offline(error.message);
  throw new Error(error.message || `Error ${status}`);
}

async function fetchRow(id: string): Promise<Doc | null> {
  const { data, error, status } = await supabase.from('docs').select(FIELDS).eq('id', id).maybeSingle();
  check(error, status);
  return data as Doc | null;
}

/** Envía un cambio. Solo escribe si en el servidor sigue la versión de la que se partió. */
async function push(p: Pending): Promise<void> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const { id, studio, kind, data, deleted } = p.doc;
    const sent = p.doc;
    let row: Doc | null = null;
    if (p.rev === null) {
      const { data: back, error, status } = await supabase.from('docs').insert({ id, studio, kind, data, deleted }).select(FIELDS);
      if (error?.code !== '23505') {
        check(error, status);
        row = (back?.[0] as Doc | undefined) ?? null;
      }
    } else {
      const { data: back, error, status } = await supabase.from('docs').update({ kind, data, deleted }).eq('id', id).eq('updated_at', p.rev).select(FIELDS);
      check(error, status);
      row = (back?.[0] as Doc | undefined) ?? null;
    }
    // No se ha escrito: allí hay otra versión. Se mezcla y se vuelve a intentar.
    if (!row) {
      const theirs = await fetchRow(id);
      if (!theirs) p.rev = null;
      else if (theirs.data?._w === p.mark && p.doc === sent) row = theirs;
      else {
        if (p.rev !== null && theirs.updated_at <= p.rev) p.rev = '';
        apply(theirs);
      }
    }
    if (row) {
      if (queue.get(id) === p && p.doc === sent) {
        queue.delete(id);
        docs.set(id, row);
        await idb.removeKeys('queue', [id]);
        await idb.putMany('docs', [clean(row)]);
      } else {
        // Mientras se enviaba se ha vuelto a guardar: lo nuevo parte de lo que acaba de llegar.
        const now = queue.get(id);
        if (now) {
          now.rev = row.updated_at;
          now.base = { data: row.data, deleted: row.deleted };
        }
      }
      return;
    }
  }
  throw new Error('El documento cambia continuamente en otro dispositivo.');
}

let flushing: Promise<void> | null = null;
/** Envía al servidor los cambios pendientes. */
export function flush(): Promise<void> {
  flushing ??= flushNow().finally(() => (flushing = null));
  return flushing;
}

async function flushNow(): Promise<void> {
  const tried = new Set<Doc>();
  for (;;) {
    const p = [...queue.values()].find((x) => !tried.has(x.doc));
    if (!p) break;
    tried.add(p.doc);
    try {
      await push(p);
    } catch (e) {
      if (e instanceof Offline) return setState('sin conexión');
      p.error = (e as Error).message;
      await idb.putMany('queue', [p]);
    }
  }
  if (tried.size) settle();
}

/** Vuelve a intentar lo que la base de datos rechazó. */
export async function retryRejected(): Promise<void> {
  for (const p of queue.values()) delete p.error;
  await flush();
}

/** Descarta un cambio rechazado y recupera lo que hay en el servidor. */
export async function discardRejected(id: string): Promise<void> {
  const row = await fetchRow(id);
  queue.delete(id);
  if (row) docs.set(id, row);
  else docs.delete(id);
  await idb.removeKeys('queue', [id]);
  if (row) await idb.putMany('docs', [clean(row)]);
  else await idb.removeKeys('docs', [id]);
  settle();
}

export function list<T = Record<string, any>>(kind: string): Doc<T>[] {
  return Array.from(docs.values())
    .filter((d) => d.kind === kind && !d.deleted)
    .sort((a, b) => a.updated_at.localeCompare(b.updated_at)) as Doc<T>[];
}

export function get<T = Record<string, any>>(id: string): Doc<T> | undefined {
  const d = docs.get(id);
  return d && !d.deleted ? (d as Doc<T>) : undefined;
}

function stage(doc: Doc, fresh = false): void {
  const current = docs.get(doc.id);
  const waiting = queue.get(doc.id);
  // Se partió de lo que se veía al abrir la pantalla; si algo llegó después, no se pisa.
  // `fresh`: se ha calculado a partir de lo último (existencias, numeración), no de la pantalla.
  const from = fresh ? current : (opened.get(doc.id) ?? current);
  const mark = uuid();
  let data = doc.data;
  if (from && current && from !== current && !same(from.data, current.data)) data = mergeFields(from.data, doc.data, current.data);
  const next: Doc = { ...doc, data: { ...data, _w: mark } };
  opened.set(doc.id, fresh ? next : doc);
  docs.set(doc.id, next);
  const p: Pending = {
    id: doc.id,
    doc: next,
    base: waiting ? waiting.base : current ? { data: current.data, deleted: current.deleted } : undefined,
    rev: waiting ? waiting.rev : (current?.updated_at ?? null),
    mark,
    past: waiting ? [...waiting.past, waiting.mark].slice(-20) : []
  };
  queue.set(doc.id, p);
  void idb.putMany('docs', [clean(next)]);
  void idb.putMany('queue', [p]);
}

/** Crea o modifica un documento. Se guarda al momento en el móvil y se envía en cuanto hay red. */
export async function save<T extends Record<string, any>>(kind: string, data: T, id?: string, fresh = false): Promise<string> {
  const docId = id ?? (typeof data.id === 'string' ? data.id : uuid());
  const payload: Record<string, any> = { ...data };
  if ('updatedAt' in payload) payload.updatedAt = nowIso();
  stage({ id: docId, studio: STUDIO, kind, data: payload, deleted: false, updated_at: new Date().toISOString() }, fresh);
  notify();
  await flushAll();
  return docId;
}

/** Borra marcando deleted = true (así el borrado también llega al otro móvil). */
export async function remove(id: string): Promise<void> {
  const current = docs.get(id);
  if (!current) return;
  stage({ ...current, deleted: true, updated_at: new Date().toISOString() }, true);
  notify();
  await flushAll();
}

/** Recupera un documento recién borrado («Deshacer»). */
export async function restore(id: string): Promise<void> {
  const current = docs.get(id);
  if (!current?.deleted) return;
  stage({ ...current, deleted: false, updated_at: new Date().toISOString() }, true);
  notify();
  await flushAll();
}

/** Si ya se estaba enviando algo, espera y envía también lo último. */
async function flushAll(): Promise<void> {
  if (flushing) await flushing;
  await flush();
}

/** Carga masiva (importación): va directa al servidor por lotes y actualiza la caché local. */
export async function saveMany(
  rows: { id: string; kind: string; data: Record<string, any> }[],
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  const chunk = 100;
  for (let i = 0; i < rows.length; i += chunk) {
    const part = rows.slice(i, i + chunk).map((r) => ({
      id: r.id,
      studio: STUDIO,
      kind: r.kind,
      data: r.data,
      deleted: false
    }));
    const { data, error } = await supabase
      .from('docs')
      .upsert(part)
      .select('id, studio, kind, data, deleted, updated_at');
    if (error) throw error;
    const back = (data ?? []) as Doc[];
    for (const row of back) {
      queue.delete(row.id);
      docs.set(row.id, row);
    }
    await idb.removeKeys('queue', back.map((x) => x.id));
    await idb.putMany('docs', back.map(clean));
    onProgress?.(Math.min(i + chunk, rows.length), rows.length);
  }
  notify();
}

/** Borra la caché local (al cerrar sesión). */
export async function clearLocal(): Promise<void> {
  docs.clear();
  queue = new Map();
  opened = new Map();
  lastSync = '';
  started = false;
  loaded = false;
  await idb.clearAll();
}
