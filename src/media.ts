// Fotos y vídeos de galería (port de Media.swift): subida con miniatura y visor a pantalla completa.
import { fileBlob, fileUrl, uploadBlob } from './files';
import { nowIso, uuid } from './models';
import { toast } from './toast';
import { h, lock } from './ui';

export interface MediaItem {
  id: string;
  fileName: string; // en la web, referencia «@file:» a Storage
  thumbName: string;
  isVideo: boolean;
  createdAt: string;
}

export const MAX_MB = 45;

async function jpegOf(source: CanvasImageSource, w: number, hg: number, maxSide: number, quality: number): Promise<Blob | null> {
  const k = Math.min(1, maxSide / Math.max(w, hg));
  const canvas = h('canvas', { width: Math.round(w * k), height: Math.round(hg * k) });
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
}

/** Fotograma del vídeo para la miniatura; si el navegador no puede, se queda sin ella. */
function videoThumb(file: Blob): Promise<Blob | null> {
  return new Promise((resolve) => {
    const video = h('video', { muted: true, playsinline: true, preload: 'auto' });
    const url = URL.createObjectURL(file);
    let done = false;
    const finish = (b: Blob | null) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      resolve(b);
    };
    video.addEventListener('loadeddata', () => (video.currentTime = Math.min(0.5, video.duration || 0.5)));
    video.addEventListener('seeked', () => void jpegOf(video, video.videoWidth, video.videoHeight, 500, 0.8).then(finish));
    video.addEventListener('error', () => finish(null));
    setTimeout(() => finish(null), 5000);
    video.muted = true;
    video.src = url;
    video.load();
  });
}

/** Sube una foto (reducida a 2400 px) o un vídeo a la carpeta indicada. */
export async function uploadMedia(folder: string, file: File): Promise<MediaItem> {
  if (file.size > MAX_MB * 1024 * 1024) throw new Error(`«${file.name}» pesa más de ${MAX_MB} MB.`);
  const isVideo = file.type.startsWith('video/');
  const id = uuid();
  let full: Blob = file;
  let thumb: Blob | null = null;
  if (isVideo) thumb = await videoThumb(file);
  else {
    const bmp = await createImageBitmap(file);
    full = (await jpegOf(bmp, bmp.width, bmp.height, 2400, 0.85)) ?? file;
    thumb = await jpegOf(bmp, bmp.width, bmp.height, 500, 0.8);
  }
  const ext = isVideo ? (file.type === 'video/quicktime' ? 'mov' : 'mp4') : 'jpg';
  const fileName = await uploadBlob(`${folder}/${id}.${ext}`, full);
  const thumbName = thumb ? await uploadBlob(`${folder}/${id}-mini.jpg`, thumb) : '';
  return { id, fileName, thumbName, isVideo, createdAt: nowIso() };
}

/** Visor a pantalla completa: deslizar o flechas para pasar, compartir y descargar. */
export function openViewer(items: { ref: string; isVideo: boolean }[], start = 0): void {
  if (!items.length) return;
  let index = Math.min(Math.max(start, 0), items.length - 1);
  let file: File | null = null;
  let version = 0;
  const stage = h('div', { class: 'viewer-stage' });
  const count = h('span', {});
  const share = h('button', { type: 'button' }, 'Compartir');
  const download = h('button', { type: 'button' }, 'Descargar');

  const show = async () => {
    const v = ++version;
    const it = items[index];
    file = null;
    share.disabled = download.disabled = true;
    count.textContent = items.length > 1 ? `${index + 1} de ${items.length}` : '';
    stage.replaceChildren(h('p', {}, 'Cargando…'));
    const url = await fileUrl(it.ref);
    if (v !== version) return;
    if (!url) return void stage.replaceChildren(h('p', {}, 'No se ha podido abrir el archivo.'));
    stage.replaceChildren(it.isVideo ? h('video', { src: url, controls: true, playsinline: true, autoplay: true }) : h('img', { src: url, alt: '' }));
    // El archivo se prepara antes: compartir tiene que salir directamente del toque.
    const blob = await fileBlob(it.ref);
    if (v !== version || !blob) return;
    const ext = it.isVideo ? (blob.type === 'video/quicktime' ? 'mov' : 'mp4') : 'jpg';
    file = new File([blob], `${it.isVideo ? 'video' : 'foto'}-${index + 1}.${ext}`, { type: blob.type || (it.isVideo ? 'video/mp4' : 'image/jpeg') });
    download.disabled = false;
    share.disabled = !navigator.canShare?.({ files: [file] });
  };

  const move = (step: number) => {
    index = (index + step + items.length) % items.length;
    void show();
  };
  share.addEventListener('click', () => {
    if (file) void navigator.share({ files: [file] }).catch((e: Error) => e.name !== 'AbortError' && toast('No se ha podido compartir.', 'error'));
  });
  download.addEventListener('click', () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = h('a', { href: url, download: file.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });

  const wasBusy = lock.busy;
  const close = () => {
    version++;
    overlay.remove();
    lock.busy = wasBusy;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('hashchange', close);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') move(-1);
    else if (e.key === 'ArrowRight') move(1);
  };
  const arrow = (cls: string, text: string, step: number, name: string) =>
    items.length > 1 ? h('button', { type: 'button', class: `viewer-arrow ${cls}`, 'aria-label': name, onclick: () => move(step) }, text) : null;
  const overlay = h('div', { class: 'viewer', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Visor' },
    h('div', { class: 'viewer-bar' }, h('button', { type: 'button', onclick: close }, 'Cerrar'), count, h('span', { class: 'viewer-actions' }, download, share)),
    stage, arrow('prev', '‹', -1, 'Anterior'), arrow('next', '›', 1, 'Siguiente'));

  let x = 0;
  stage.addEventListener('touchstart', (e) => (x = e.touches[0].clientX), { passive: true });
  stage.addEventListener('touchend', (e) => {
    const d = e.changedTouches[0].clientX - x;
    if (items.length > 1 && Math.abs(d) > 60) move(d > 0 ? -1 : 1);
  });

  lock.busy = true;
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close);
  document.body.append(overlay);
  void show();
}
