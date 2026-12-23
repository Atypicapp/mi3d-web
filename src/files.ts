import { supabase } from './supabase';

// Las imágenes de la app de iPhone iban dentro del JSON (en base64). Aquí se guardan en
// Storage (bucket privado «archivos») y en el documento queda la referencia «@file:ruta».

const BUCKET = 'archivos';
export const FILE_PREFIX = '@file:';

export function mimeOf(b64: string): { mime: string; ext: string } {
  if (b64.startsWith('/9j/')) return { mime: 'image/jpeg', ext: 'jpg' };
  if (b64.startsWith('iVBOR')) return { mime: 'image/png', ext: 'png' };
  if (b64.startsWith('R0lGOD')) return { mime: 'image/gif', ext: 'gif' };
  if (b64.startsWith('UklGR')) return { mime: 'image/webp', ext: 'webp' };
  return { mime: 'image/jpeg', ext: 'jpg' };
}

function toBlob(b64: string, mime: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function uploadBase64(path: string, b64: string): Promise<void> {
  const { mime } = mimeOf(b64);
  const { error } = await supabase.storage.from(BUCKET).upload(path, toBlob(b64, mime), {
    contentType: mime,
    upsert: true
  });
  if (error) throw error;
}

const urlCache = new Map<string, { url: string; at: number }>();

/** Dirección para mostrar una imagen: referencia a Storage o base64 antiguo. */
export async function fileUrl(ref: string | null | undefined): Promise<string | null> {
  if (!ref) return null;
  if (!ref.startsWith(FILE_PREFIX)) return `data:${mimeOf(ref).mime};base64,${ref}`;
  const path = ref.slice(FILE_PREFIX.length);
  const hit = urlCache.get(path);
  if (hit && Date.now() - hit.at < 50 * 60 * 1000) return hit.url;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error || !data) return null;
  urlCache.set(path, { url: data.signedUrl, at: Date.now() });
  return data.signedUrl;
}

/** <img> que se rellena solo cuando llega la dirección. */
export function imageEl(ref: string | null | undefined, className = ''): HTMLImageElement {
  const img = document.createElement('img');
  img.className = className;
  img.loading = 'lazy';
  img.alt = '';
  void fileUrl(ref).then((u) => {
    if (u) img.src = u;
    else img.classList.add('empty');
  });
  return img;
}

/** Contenido de una imagen guardada (referencia a Storage o base64 antiguo). */
export async function fileBlob(ref: string | null | undefined): Promise<Blob | null> {
  if (!ref) return null;
  if (!ref.startsWith(FILE_PREFIX)) return toBlob(ref, mimeOf(ref).mime);
  const { data, error } = await supabase.storage.from(BUCKET).download(ref.slice(FILE_PREFIX.length));
  return error || !data ? null : data;
}

/** Sube una imagen ya preparada (Blob) a Storage y devuelve su referencia «@file:». */
export async function uploadBlob(path: string, blob: Blob): Promise<string> {
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: true });
  if (error) throw error;
  return FILE_PREFIX + path;
}

/** Borra un archivo del almacén. */
export async function removeFile(ref: string): Promise<void> {
  if (ref.startsWith(FILE_PREFIX)) await supabase.storage.from(BUCKET).remove([ref.slice(FILE_PREFIX.length)]);
}
