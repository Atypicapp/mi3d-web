// El generador de modelos, dentro de Mi3D. Se lee de su repositorio privado con una llave de GitHub de solo
// lectura: aquí no hay ninguna copia de los diseños, ni en este repositorio (que es público) ni en Supabase.
// Cada archivo se descarga la primera vez que hace falta y queda en la caché del dispositivo, guardado por su
// huella (sha): al cambiar algo en el generador, solo se descarga lo que ha cambiado.
// Lo sirve public/generador-sw.js en la dirección «generador/».
import { settings } from './data';
import { getGeneratorToken, webConfig } from './publish';

const API = 'https://api.github.com';
const CACHE = 'mi3d-generador';
export const BASE = new URL('generador/', new URL(import.meta.env.BASE_URL, location.href)).href;
const MAP = `${BASE}__mapa.json`;
const blobKey = (sha: string) => `${BASE}__b/${sha}`;
const IGNORE = /^(herramientas|\.github)\//;

interface FileMap { repo: string; tree: string; archivos: Record<string, string> }
export class GeneratorError extends Error {}

/** «dueño/repositorio»: el de los ajustes o, si está vacío, manono-generador en la misma cuenta que la web. */
export function generatorRepo(): string {
  const raw = String((settings() as Record<string, unknown>).generatorRepo ?? '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/(\.git)?\/*$/, '');
  if (raw) return raw;
  const owner = webConfig().owner;
  return owner ? `${owner}/manono-generador` : '';
}
export const isGeneratorReady = (): boolean => /^[\w.-]+\/[\w.-]+$/.test(generatorRepo()) && Boolean(getGeneratorToken());

const call = (path: string, accept: string): Promise<Response> =>
  fetch(`${API}/repos/${generatorRepo()}/${path}`, { headers: { Accept: accept, Authorization: `Bearer ${getGeneratorToken()}`, 'X-GitHub-Api-Version': '2022-11-28' } });

function explain(status: number): GeneratorError {
  if (status === 401) return new GeneratorError('La llave de GitHub no vale o ha caducado.');
  if (status === 403 || status === 404) return new GeneratorError('La llave no tiene permiso para leer el repositorio del generador, o el nombre no es correcto.');
  return new GeneratorError(`GitHub respondió ${status}.`);
}

const readMap = async (cache: Cache): Promise<FileMap | null> => {
  const r = await cache.match(MAP);
  return r ? ((await r.json()) as FileMap) : null;
};

/** Trae la lista de archivos al día. Sin conexión vale la que ya hay. Devuelve si había cambios. */
type State = 'nuevo' | 'igual' | 'sin conexión';
let refreshing: Promise<State> | null = null;
export const refresh = (): Promise<State> => (refreshing ??= readTree().finally(() => (refreshing = null)));

async function readTree(): Promise<State> {
  const cache = await caches.open(CACHE);
  const old = await readMap(cache);
  const usable = old && old.repo === generatorRepo();
  let r: Response;
  try {
    r = await call('git/trees/main?recursive=1', 'application/vnd.github+json');
  } catch {
    if (usable) return 'sin conexión';
    throw new GeneratorError('No hay conexión con GitHub y el generador aún no está descargado en este dispositivo.');
  }
  if (!r.ok) {
    if (usable && r.status >= 500) return 'sin conexión';
    throw explain(r.status);
  }
  const data = (await r.json()) as { sha: string; truncated: boolean; tree: { path: string; type: string; sha: string }[] };
  if (data.truncated) throw new GeneratorError('El generador tiene demasiados archivos para leerlo de una vez.');
  if (usable && old.tree === data.sha) return 'igual';
  const archivos: Record<string, string> = {};
  for (const f of data.tree) if (f.type === 'blob' && !IGNORE.test(f.path)) archivos[f.path] = f.sha;
  if (!archivos['index.html']) throw new GeneratorError('Ese repositorio no parece el del generador.');
  await cache.put(MAP, new Response(JSON.stringify({ repo: generatorRepo(), tree: data.sha, archivos } satisfies FileMap)));
  // Fuera lo que ya no se usa.
  const live = new Set(Object.values(archivos).map(blobKey));
  for (const k of await cache.keys()) if (k.url !== MAP && !live.has(k.url)) await cache.delete(k);
  return 'nuevo';
}

const inFlight = new Map<string, Promise<boolean>>();
function download(sha: string): Promise<boolean> {
  let p = inFlight.get(sha);
  if (!p) {
    p = (async () => {
      const cache = await caches.open(CACHE);
      const map = await readMap(cache);
      if (!map || !Object.values(map.archivos).includes(sha)) return false;
      for (let i = 0; i < 3; i++) {
        try {
          const r = await call(`git/blobs/${sha}`, 'application/vnd.github.raw+json');
          if (r.ok) {
            await cache.put(blobKey(sha), new Response(await r.arrayBuffer()));
            return true;
          }
          if (r.status < 500 && r.status !== 429) return false;
        } catch { /* se reintenta */ }
        await new Promise((ok) => setTimeout(ok, 600 * (i + 1)));
      }
      return false;
    })().finally(() => inFlight.delete(sha));
    inFlight.set(sha, p);
  }
  return p;
}

/** Atiende al service worker cuando le falta un archivo. */
export function listenGenerator(): void {
  navigator.serviceWorker?.addEventListener('message', (e) => {
    if (e.data?.tipo !== 'mi3d-generador' || !/^[0-9a-f]{40}$/.test(e.data.sha)) return;
    void download(e.data.sha).then((ok) => e.ports[0]?.postMessage(ok), () => e.ports[0]?.postMessage(false));
  });
  navigator.serviceWorker?.startMessages?.();
}

/** Espera a que el service worker controle la página (la primera vez tarda un poco). */
export async function serviceReady(): Promise<void> {
  if (!('serviceWorker' in navigator) || !('caches' in window)) throw new GeneratorError('Este navegador no puede abrir el generador dentro de Mi3D.');
  if (navigator.serviceWorker.controller) return;
  const ok = await Promise.race([
    new Promise<boolean>((r) => navigator.serviceWorker.addEventListener('controllerchange', () => r(true), { once: true })),
    new Promise<boolean>((r) => setTimeout(() => r(false), 12000))
  ]);
  if (!ok && !navigator.serviceWorker.controller) throw new GeneratorError('Mi3D se está preparando. Cierra la app, vuelve a abrirla y entra otra vez.');
}
