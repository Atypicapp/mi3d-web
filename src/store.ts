import { STUDIO } from './config';
import { supabase } from './supabase';

/** Un documento de la base de datos (filamento, impresora, pedido...). */
export interface Doc<T = Record<string, unknown>> {
  id: string;
  studio: string;
  kind: string;
  data: T;
  deleted: boolean;
  updated_at: string;
}

const CACHE_KEY = 'mi3d:cache:v1';
const QUEUE_KEY = 'mi3d:queue:v1';
const SYNC_KEY = 'mi3d:lastsync:v1';

const docs = new Map<string, Doc>();
let queue: Doc[] = [];
let lastSync = '';
let started = false;
const listeners = new Set<() => void>();

export type SyncState = 'ok' | 'sincronizando' | 'sin conexión';
let syncState: SyncState = 'sincronizando';
export const getSyncState = (): SyncState => syncState;
export const pendingCount = (): number => queue.length;

function setState(s: SyncState) {
  syncState = s;
  notify();
}

function notify() {
  listeners.forEach((fn) => fn());
}

export function onChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* almacenamiento lleno o bloqueado: la app sigue funcionando en memoria */
  }
}

function persist() {
  write(CACHE_KEY, Array.from(docs.values()));
  write(QUEUE_KEY, queue);
  write(SYNC_KEY, lastSync);
}

function apply(row: Doc) {
  const current = docs.get(row.id);
  if (!current || current.updated_at <= row.updated_at) docs.set(row.id, row);
  if (row.updated_at > lastSync) lastSync = row.updated_at;
}

/** Arranca la sincronización: caché local + descarga + tiempo real. */
export async function start(): Promise<void> {
  if (started) return;
  started = true;
  for (const d of read<Doc[]>(CACHE_KEY, [])) docs.set(d.id, d);
  queue = read<Doc[]>(QUEUE_KEY, []);
  lastSync = read<string>(SYNC_KEY, '');
  notify();

  await pull();
  await flush();

  supabase
    .channel('docs-cambios')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: `studio=eq.${STUDIO}` }, (payload) => {
      const row = payload.new as Doc | undefined;
      if (row && row.id) {
        docs.set(row.id, row);
        if (row.updated_at > lastSync) lastSync = row.updated_at;
        persist();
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
    for (;;) {
      let q = supabase
        .from('docs')
        .select('id, studio, kind, data, deleted, updated_at')
        .eq('studio', STUDIO)
        .order('updated_at', { ascending: true })
        .range(from, from + pageSize - 1);
      if (lastSync) q = q.gt('updated_at', lastSync);
      const { data, error } = await q;
      if (error) throw error;
      for (const row of (data ?? []) as Doc[]) apply(row);
      if (!data || data.length < pageSize) break;
      from += pageSize;
    }
    persist();
    setState('ok');
  } catch {
    setState('sin conexión');
  }
}

/** Envía al servidor los cambios hechos sin conexión. */
export async function flush(): Promise<void> {
  if (queue.length === 0) return;
  const batch = queue.slice();
  const { error } = await supabase
    .from('docs')
    .upsert(batch.map(({ id, studio, kind, data, deleted }) => ({ id, studio, kind, data, deleted })));
  if (error) {
    setState('sin conexión');
    return;
  }
  const sent = new Set(batch.map((d) => d.id + '@' + d.updated_at));
  queue = queue.filter((d) => !sent.has(d.id + '@' + d.updated_at));
  persist();
  setState('ok');
}

export function list<T = Record<string, unknown>>(kind: string): Doc<T>[] {
  return Array.from(docs.values())
    .filter((d) => d.kind === kind && !d.deleted)
    .sort((a, b) => a.updated_at.localeCompare(b.updated_at)) as Doc<T>[];
}

export function get<T = Record<string, unknown>>(id: string): Doc<T> | undefined {
  const d = docs.get(id);
  return d && !d.deleted ? (d as Doc<T>) : undefined;
}

/** Crea o modifica un documento. Se guarda al momento en el móvil y se envía en cuanto hay red. */
export async function save<T extends Record<string, unknown>>(kind: string, data: T, id?: string): Promise<string> {
  const docId = id ?? crypto.randomUUID();
  const doc: Doc = {
    id: docId,
    studio: STUDIO,
    kind,
    data,
    deleted: false,
    updated_at: new Date().toISOString()
  };
  docs.set(docId, doc);
  queue = queue.filter((q) => q.id !== docId).concat(doc);
  persist();
  notify();
  await flush();
  return docId;
}

/** Borra marcando deleted = true (así el borrado también llega al otro móvil). */
export async function remove(id: string): Promise<void> {
  const current = docs.get(id);
  if (!current) return;
  const doc: Doc = { ...current, deleted: true, updated_at: new Date().toISOString() };
  docs.set(id, doc);
  queue = queue.filter((q) => q.id !== id).concat(doc);
  persist();
  notify();
  await flush();
}

/** Borra la caché local (al cerrar sesión). */
export function clearLocal(): void {
  docs.clear();
  queue = [];
  lastSync = '';
  started = false;
  try {
    localStorage.removeItem(CACHE_KEY);
    localStorage.removeItem(QUEUE_KEY);
    localStorage.removeItem(SYNC_KEY);
  } catch {
    /* nada */
  }
}
