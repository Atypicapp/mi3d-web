import { imageEl } from '../files';
import { openViewer, uploadMedia, type MediaItem } from '../media';
import { nowIso, uuid } from '../models';
import { toast } from '../toast';
import { h } from '../ui';

interface GalleryOptions {
  folder: string;
  get: () => MediaItem[];
  set: (media: MediaItem[]) => void;
  /** Foto principal actual y cómo cambiarla. */
  main: () => string | null | undefined;
  setMain: (ref: string | null) => void;
  /** Sin foto principal (fotos de un pedido). */
  plain?: boolean;
}

/** Galería editable de fotos y vídeos. Los cambios se guardan con el botón «Guardar» de la ficha. */
export function mediaGallery(o: GalleryOptions): HTMLElement {
  const grid = h('div', { class: 'gallery' });
  const input = h('input', { type: 'file', accept: 'image/*,video/mp4,video/quicktime', multiple: true, class: 'hidden' });
  const add = h('button', { class: 'btn block', type: 'button', onclick: () => input.click() }, 'Añadir fotos o vídeos…');

  const paint = () => {
    const media = o.get();
    const main = o.main();
    // La foto principal que ya tuviera la ficha (sin estar en la galería) se enseña la primera.
    const loose = main && !media.some((m) => m.fileName === main) ? main : null;
    const all = [...(loose ? [{ ref: loose, isVideo: false }] : []), ...media.map((m) => ({ ref: m.fileName, isVideo: m.isVideo }))];
    const small = (text: string, onclick: () => void, cls = '') => h('button', { type: 'button', class: cls, onclick }, text);
    const thumb = (ref: string, at: number, isVideo = false) =>
      h('button', { type: 'button', class: 'gallery-thumb', 'aria-label': isVideo ? 'Ver vídeo' : 'Ver foto', onclick: () => openViewer(all, at) },
        ref ? imageEl(ref) : h('span', { class: 'post-video' }, '🎬'),
        isVideo ? h('i', {}, '▶︎') : null);

    const tiles: HTMLElement[] = [];
    if (loose) {
      tiles.push(h('div', { class: 'gallery-item' }, thumb(loose, 0), h('small', {}, '★ Principal'),
        small('Quitar', () => { o.setMain(media.find((m) => !m.isVideo)?.fileName ?? null); paint(); }, 'post-del')));
    }
    media.forEach((m, i) => {
      const isMain = m.fileName === main;
      tiles.push(h('div', { class: 'gallery-item' },
        thumb(m.thumbName || (m.isVideo ? '' : m.fileName), i + (loose ? 1 : 0), m.isVideo),
        isMain ? h('small', {}, '★ Principal') : m.isVideo ? h('small', {}, 'Vídeo') : o.plain ? null : small('Principal', () => {
          // La foto principal anterior no se pierde: pasa a la galería.
          if (loose) o.set([{ id: uuid(), fileName: loose, thumbName: '', isVideo: false, createdAt: nowIso() }, ...o.get()]);
          o.setMain(m.fileName);
          paint();
        }),
        i > 0 ? small('← Antes', () => {
          const next = [...media];
          [next[i - 1], next[i]] = [next[i], next[i - 1]];
          o.set(next);
          paint();
        }) : null,
        small('Quitar', () => {
          const rest = media.filter((x) => x.id !== m.id);
          o.set(rest);
          if (isMain) o.setMain(rest.find((x) => !x.isVideo)?.fileName ?? null);
          paint();
        }, 'post-del')));
    });
    grid.replaceChildren(...tiles);
  };

  input.addEventListener('change', async () => {
    const chosen = Array.from(input.files ?? []);
    input.value = '';
    add.disabled = true;
    for (const [i, file] of chosen.entries()) {
      add.textContent = `Subiendo ${i + 1} de ${chosen.length}…`;
      try {
        const item = await uploadMedia(o.folder, file);
        o.set([...o.get(), item]);
        if (!o.main() && !item.isVideo) o.setMain(item.fileName);
        paint();
      } catch (err) {
        toast(`No se pudo subir: ${(err as Error).message}`, 'error');
      }
    }
    add.disabled = false;
    add.textContent = 'Añadir fotos o vídeos…';
    if (chosen.length) toast('Pulsa «Guardar» para conservar los cambios.');
  });

  paint();
  return h('div', { class: 'card' }, grid, add, input);
}
