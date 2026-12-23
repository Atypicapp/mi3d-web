import { secretId } from './config';
import { allCatalogs, cleanDomain, pageURL, uniqueSlug, catalogTitle, type Catalog } from './catalogs';
import { catalogHTML, siteHTML, WebAssets } from './catalogweb';
import { settings } from './data';
import { get, save } from './store';

// Publicación en GitHub Pages (mismo repositorio y mismas rutas que la app de iPhone).
// La llave de GitHub se guarda solo en un documento privado de Supabase («secret-web»),
// nunca en el código ni en los ajustes del estudio.

export const SECRET_ID = secretId();
const API = 'https://api.github.com';

export class PublishError extends Error {}

export const getToken = (): string => String(get(SECRET_ID)?.data?.token ?? '');
export const setToken = (token: string): Promise<string> => save('secret', { ...get(SECRET_ID)?.data, token: token.trim() }, SECRET_ID, true);
/** Llave para leer el generador; si no se ha puesto una propia, la de publicar la web. */
export const getGeneratorToken = (): string => String(get(SECRET_ID)?.data?.generatorToken || getToken());
export const setGeneratorToken = (token: string): Promise<string> => save('secret', { ...get(SECRET_ID)?.data, generatorToken: token.trim() }, SECRET_ID, true);

export interface WebConfig {
  owner: string;
  repo: string;
  domain: string;
  token: string;
}

export function webConfig(): WebConfig {
  const s = settings() as unknown as Record<string, unknown>;
  return {
    owner: String(s.webOwner ?? '').trim(),
    repo: String(s.webRepo ?? '').trim(),
    domain: String(s.webDomain ?? '').trim(),
    token: getToken()
  };
}

export const isConfigured = (): boolean => {
  const c = webConfig();
  return Boolean(c.owner && c.repo && c.token);
};

export const siteURL = (): string => {
  const c = webConfig();
  return c.owner && c.repo ? pageURL(c.owner, c.repo, '', c.domain) : '';
};

async function gh(path: string, method: string, token: string, body?: unknown): Promise<Response> {
  return fetch(API + path, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
}

async function check(r: Response): Promise<void> {
  if (r.ok) return;
  if (r.status === 401 || r.status === 403) throw new PublishError('La llave de GitHub no es válida o no tiene permiso de escritura en ese repositorio.');
  if (r.status === 404) throw new PublishError('No se encuentra el repositorio. Revisa el usuario y el nombre.');
  let msg = '';
  try {
    msg = ((await r.json()) as { message?: string }).message ?? '';
  } catch {
    /* sin detalle */
  }
  throw new PublishError(`GitHub respondió ${r.status}. ${msg}`.trim());
}

function b64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const encodePath = (p: string): string => p.split('/').map(encodeURIComponent).join('/');
const bytesOf = (c: string | Uint8Array): Uint8Array => (typeof c === 'string' ? new TextEncoder().encode(c) : c);

/** Comprueba que la llave puede escribir en el repositorio. */
export async function testConnection(c: WebConfig = webConfig()): Promise<void> {
  if (!c.owner || !c.repo || !c.token) throw new PublishError('Falta configurar la publicación (usuario, repositorio y llave).');
  const r = await gh(`/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`, 'GET', c.token);
  await check(r);
  const obj = (await r.json()) as { permissions?: { push?: boolean } };
  if (obj.permissions && obj.permissions.push === false) throw new PublishError('La llave de GitHub no tiene permiso de escritura en ese repositorio.');
}

async function exists(path: string, c: WebConfig): Promise<boolean> {
  const r = await gh(`/repos/${c.owner}/${c.repo}/contents/${encodePath(path)}`, 'GET', c.token);
  if (r.status === 401 || r.status === 403) throw new PublishError('La llave de GitHub no es válida o no tiene permiso de escritura en ese repositorio.');
  return r.status === 200;
}

/** Sube (o reemplaza) un archivo del repositorio. Si GitHub responde 409 (otro cambio simultáneo), reintenta. */
export async function upload(content: string | Uint8Array, path: string, message: string, c: WebConfig = webConfig()): Promise<void> {
  const api = `/repos/${c.owner}/${c.repo}/contents/${encodePath(path)}`;
  const body64 = b64(bytesOf(content));
  for (let attempt = 0; ; attempt++) {
    let sha: string | undefined;
    const g = await gh(api, 'GET', c.token);
    if (g.status === 200) sha = ((await g.json()) as { sha?: string }).sha;
    else if (g.status === 401 || g.status === 403) throw new PublishError('La llave de GitHub no es válida o no tiene permiso de escritura en ese repositorio.');
    const r = await gh(api, 'PUT', c.token, { message, content: body64, ...(sha ? { sha } : {}) });
    if (r.status === 409 && attempt < 6) {
      await new Promise((ok) => setTimeout(ok, 700 * (attempt + 1)));
      continue;
    }
    return check(r);
  }
}

/** Crea un archivo solo si aún no existe (fotos con nombre por contenido, «.nojekyll»…). */
async function ensureFile(content: string | Uint8Array, path: string, c: WebConfig): Promise<void> {
  if (await exists(path, c)) return;
  await upload(content, path, 'Preparar la web', c);
}

async function remove(path: string, message: string, c: WebConfig): Promise<void> {
  const api = `/repos/${c.owner}/${c.repo}/contents/${encodePath(path)}`;
  const g = await gh(api, 'GET', c.token);
  if (g.status !== 200) return;
  const sha = ((await g.json()) as { sha?: string }).sha;
  if (!sha) return;
  await check(await gh(api, 'DELETE', c.token, { message, sha }));
}

function needConfig(): WebConfig {
  const c = webConfig();
  if (!c.owner || !c.repo || !c.token) throw new PublishError('Falta configurar la publicación (usuario, repositorio y llave) en Más › Web y publicación.');
  return c;
}

type Progress = (text: string) => void;

async function uploadAssets(assets: WebAssets, c: WebConfig, onProgress: Progress): Promise<void> {
  const paths = [...assets.files.keys()].sort();
  let done = 0;
  const queue = paths.slice();
  const worker = async () => {
    for (;;) {
      const p = queue.shift();
      if (!p) return;
      await ensureFile(assets.files.get(p)!, p, c);
      onProgress(`Subiendo fotos… ${++done} de ${paths.length}`);
    }
  };
  await worker(); // de una en una: GitHub rechaza (409) varios cambios a la vez en el mismo repositorio
}

/** Los catálogos llevaban antes el modelo 3D entero («.i3dm»). Con todos ya actualizados, sobra. */
async function removeOldModels(c: WebConfig): Promise<void> {
  const r = await gh(`/repos/${c.owner}/${c.repo}/git/trees/HEAD?recursive=1`, 'GET', c.token);
  if (!r.ok) return;
  const { tree } = (await r.json()) as { tree: { path: string }[] };
  for (const f of tree) if (/^assets\/[0-9a-f]+\.i3dm$/.test(f.path)) await remove(f.path, 'Quitar modelo 3D', c);
}

const visibleCatalogs = (list: Catalog[]): Catalog[] =>
  list
    .filter((c) => c.publishedURL && !c.archived)
    .sort((a, b) => (a.sortIndex !== b.sortIndex ? a.sortIndex - b.sortIndex : b.createdAt.localeCompare(a.createdAt)));

/** Sube un catálogo y devuelve su copia con el enlace. No toca la portada. */
export async function uploadCatalog(catalog: Catalog, onProgress: Progress = () => undefined): Promise<Catalog> {
  const c = needConfig();
  const cat: Catalog = { ...catalog };
  cat.webSlug = uniqueSlug(cat);
  if (!cat.publishedURL && cat.qrLink === 'instagram') cat.qrLink = 'page';
  onProgress('Preparando la página…');
  const assets = new WebAssets('../');
  const html = await catalogHTML(cat, assets, true);
  await ensureFile('\n', '.nojekyll', c);
  await uploadAssets(assets, c, onProgress);
  onProgress('Subiendo el catálogo…');
  await upload(html, `${cat.webSlug}/index.html`, `Catálogo: ${catalogTitle(cat)}`, c);
  cat.publishedURL = pageURL(c.owner, c.repo, cat.webSlug, c.domain);
  cat.publishedAt = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  return cat;
}

/** Vuelve a subir la portada con los catálogos publicados. `override` sustituye uno que aún se está editando. */
export async function uploadSiteIndex(override?: Catalog, onProgress: Progress = () => undefined): Promise<void> {
  const c = needConfig();
  let list = allCatalogs();
  if (override) list = list.some((x) => x.id === override.id) ? list.map((x) => (x.id === override.id ? override : x)) : [...list, override];
  const domain = cleanDomain(c.domain);
  if (domain) await upload(`${domain}\n`, 'CNAME', 'Dominio propio', c);
  else await remove('CNAME', 'Quitar dominio propio', c).catch(() => undefined);
  onProgress('Preparando la portada…');
  const assets = new WebAssets('');
  const html = await siteHTML(visibleCatalogs(list), assets);
  await ensureFile('\n', '.nojekyll', c);
  await uploadAssets(assets, c, onProgress);
  await upload(html, 'index.html', 'Portada', c);
}

/** Publica un catálogo, guarda su enlace y actualiza la portada. */
export async function publishCatalog(catalog: Catalog, onProgress: Progress = () => undefined): Promise<Catalog> {
  const done = await uploadCatalog(catalog, onProgress);
  await save('catalog', done, done.id);
  await uploadSiteIndex(done, onProgress);
  return done;
}

/** Actualiza todos los catálogos publicados (precios, fotos…) y la portada. */
export async function republishAll(onProgress: Progress = () => undefined): Promise<number> {
  let n = 0;
  for (const cat of allCatalogs()) {
    if (!cat.publishedURL) continue;
    onProgress(`Actualizando «${catalogTitle(cat)}»…`);
    const done = await uploadCatalog(cat, onProgress);
    await save('catalog', done, done.id);
    n++;
  }
  await uploadSiteIndex(undefined, onProgress);
  onProgress('Quitando los modelos 3D antiguos…');
  await removeOldModels(needConfig());
  return n;
}

export async function unpublishCatalog(catalog: Catalog): Promise<Catalog> {
  const c = needConfig();
  const cat: Catalog = { ...catalog };
  if (cat.webSlug) await remove(`${cat.webSlug}/index.html`, 'Retirar catálogo', c);
  cat.publishedURL = '';
  cat.publishedAt = null;
  if (cat.qrLink === 'page') cat.qrLink = 'instagram';
  await save('catalog', cat, cat.id);
  await uploadSiteIndex(cat);
  return cat;
}
