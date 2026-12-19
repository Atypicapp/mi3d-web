import { STUDIO } from './config';
import * as idb from './db';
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

const docs = new Map<string, Doc>();
let queue = new Map<string, Doc>();
let lastSync = '';
let started = false;
let loaded = false;
/** true cuando ya se ha leído la caché local (antes de eso las listas están vacías). */
export const isLoaded = (): boolean => loaded;
const listeners = new Set<() => void>();

export type SyncState = 'ok' | 'sincronizando' | 'sin conexión';
let syncState: SyncState = 'sincronizando';
export const getSyncState = (): SyncState => syncState;
export const pendingCount = (): number => queue.size;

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

function apply(row: Doc) {
  const current = docs.get(row.id);
  if (!current || current.updated_at <= row.updated_at) docs.set(row.id, row);
  if (row.updated_at > lastSync) lastSync = row.updated_at;
}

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
  for (const d of await idb.all<Doc>('queue')) queue.set(d.id, d);
  lastSync = (await idb.getMeta<string>('lastSync')) ?? '';
  loaded = true;
  notify();

  await pull();
  await flush();
  await purgeLegacy();

  supabase
    .channel('docs-cambios')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: `studio=eq.${STUDIO}` }, (payload) => {
      const row = payload.new as Doc | undefined;
      if (row && row.id) {
        apply(row);
        void idb.putMany('docs', [clean(row)]);
        void idb.setMeta('lastSync', lastSync);
        notify();
      }
    })
    .subscribe();

  // Al volver a abrir la app o recuperar la conexión, se pone al día.
  const refresh = () => {
    void pull().then(flush);
  };
  window.addEventListener('online', refresh);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refresh();
  });
}

/** Descarga lo que haya cambiado desde la última sincronización. */
export async function pull(): Promise<void> {
  try {
    setState('sincronizando');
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
      if (lastSync) q = q.gte('updated_at', lastSync);
      const { data, error } = await q;
      if (error) throw error;
      for (const row of (data ?? []) as Doc[]) {
        fresh.push(row);
      }
      if (!data || data.length < pageSize) break;
      from += pageSize;
    }
    for (const row of fresh) apply(row);
    await idb.putMany('docs', fresh.map(clean));
    await idb.setMeta('lastSync', lastSync);
    setState('ok');
  } catch {
    setState('sin conexión');
  }
}

/** Envía al servidor los cambios hechos sin conexión. */
export async function flush(): Promise<void> {
  if (queue.size === 0) return;
  const batch = Array.from(queue.values());
  const chunk = 200;
  for (let i = 0; i < batch.length; i += chunk) {
    const part = batch.slice(i, i + chunk);
    const { error } = await supabase
      .from('docs')
      .upsert(part.map(({ id, studio, kind, data, deleted }) => ({ id, studio, kind, data, deleted })));
    if (error) {
      setState('sin conexión');
      return;
    }
    const done: string[] = [];
    for (const d of part) {
      // Si mientras tanto se volvió a editar, se conserva la versión nueva en la cola.
      if (queue.get(d.id)?.updated_at === d.updated_at) {
        queue.delete(d.id);
        done.push(d.id);
      }
    }
    await idb.removeKeys('queue', done);
  }
  setState('ok');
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

function stage(doc: Doc) {
  docs.set(doc.id, doc);
  queue.set(doc.id, doc);
  void idb.putMany('docs', [clean(doc)]);
  void idb.putMany('queue', [clean(doc)]);
}

/** Crea o modifica un documento. Se guarda al momento en el móvil y se envía en cuanto hay red. */
export async function save<T extends Record<string, any>>(kind: string, data: T, id?: string): Promise<string> {
  const docId = id ?? (typeof data.id === 'string' ? data.id : uuid());
  const payload: Record<string, any> = { ...data };
  if ('updatedAt' in payload) payload.updatedAt = nowIso();
  stage({ id: docId, studio: STUDIO, kind, data: payload, deleted: false, updated_at: new Date().toISOString() });
  notify();
  await flush();
  return docId;
}

/** Borra marcando deleted = true (así el borrado también llega al otro móvil). */
export async function remove(id: string): Promise<void> {
  const current = docs.get(id);
  if (!current) return;
  stage({ ...current, deleted: true, updated_at: new Date().toISOString() });
  notify();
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
    for (const row of back) apply(row);
    await idb.putMany('docs', back.map(clean));
    onProgress?.(Math.min(i + chunk, rows.length), rows.length);
  }
  await idb.setMeta('lastSync', lastSync);
  notify();
}

/** Una sola vez: elimina las pruebas de la primera versión (con otro formato de datos). */
async function purgeLegacy(): Promise<void> {
  if (await idb.getMeta<boolean>('legacyPurged')) return;
  const legacy = Array.from(docs.values()).filter(
    (d) => !d.deleted && (d.kind === 'filament' || d.kind === 'printer') && typeof d.data?.id !== 'string'
  );
  for (const d of legacy) stage({ ...d, deleted: true, updated_at: new Date().toISOString() });
  if (legacy.length) {
    notify();
    await flush();
  }
  await idb.setMeta('legacyPurged', true);
}

/** Borra la caché local (al cerrar sesión). */
export async function clearLocal(): Promise<void> {
  docs.clear();
  queue = new Map();
  lastSync = '';
  started = false;
  loaded = false;
  await idb.clearAll();
}
