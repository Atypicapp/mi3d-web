import { assemblyColors, buildAssembly, decodeMesh, encodeMesh, groupName, parse3mf, productMaterials, type Mesh } from '../assembly';
import { FILE_PREFIX, fileBlob, uploadBlob } from '../files';
import { uuid } from '../models';
import type { Product } from '../sales';
import { toast } from '../toast';
import { h } from '../ui';
import type { Viewer3D } from '../viewer3d';

/** Sección «Montaje 3D» de la ficha del producto. Se guarda con el botón «Guardar». */
export function assemblySection(p: Product): { el: HTMLElement; recolor: () => void } {
  const card = h('div', { class: 'card' });
  const input = h('input', { type: 'file', accept: '.3mf', class: 'hidden' });
  let viewer: Viewer3D | null = null;
  let loaded: { ref: string; mesh: Mesh } | null = null;

  const recolor = () => {
    const a = p.assembly;
    if (!a) return;
    const colors = assemblyColors(p, a);
    viewer?.setColors(colors);
    card.querySelectorAll<HTMLElement>('.asm-dot').forEach((d, i) => (d.style.background = colors[i]));
  };

  const show = async (box: HTMLElement) => {
    const ref = p.assembly!.meshFile;
    try {
      if (!ref.startsWith(FILE_PREFIX)) throw new Error('El archivo del montaje está solo en el iPhone. Vuelve a subir aquí el .3mf para verlo.');
      if (loaded?.ref !== ref) {
        const blob = await fileBlob(ref);
        if (!blob) throw new Error('No se ha podido descargar el montaje. Comprueba la conexión.');
        loaded = { ref, mesh: decodeMesh(await blob.arrayBuffer()) };
      }
      const { mountViewer } = await import('../viewer3d');
      if (!card.contains(box)) return;
      viewer = mountViewer(box, loaded.mesh);
      recolor();
    } catch (err) {
      box.classList.add('asm-error');
      box.replaceChildren(h('p', { class: 'muted' }, (err as Error).message));
    }
  };

  const paint = () => {
    viewer = null;
    const a = p.assembly;
    const pick = h('button', { class: 'btn block', type: 'button', onclick: () => input.click() }, a ? 'Cambiar el .3mf de montaje' : 'Subir .3mf de montaje');
    if (!a) {
      card.replaceChildren(
        h('p', { class: 'muted' }, 'Sube el proyecto .3mf con la pieza ya montada. Tus clientes podrán girarla en 3D en el catálogo, con sus colores.'),
        pick, input);
      return;
    }
    const mats = productMaterials(p);
    const box = h('div', { class: 'asm-box' }, h('p', { class: 'muted' }, 'Cargando el modelo 3D…'));
    card.replaceChildren(
      box,
      h('small', { class: 'muted' }, 'Arrastra para girar y pellizca para acercar.'),
      ...a.groups.map((g) => {
        const sel = h('select', {}, h('option', { value: '' }, 'Color del archivo'), ...mats.map((m) => h('option', { value: m.key }, m.label)));
        sel.value = mats.some((m) => m.key === g.materialKey) ? g.materialKey : '';
        sel.addEventListener('change', () => {
          g.materialKey = sel.value;
          recolor();
        });
        return h('label', { class: 'field' }, h('span', { class: 'field-label' }, h('i', { class: 'asm-dot' }), ` ${groupName(g)}`), sel);
      }),
      h('p', { class: 'muted' }, `${a.sourceName} · ${a.triangleCount.toLocaleString('es-ES')} triángulos`),
      pick,
      h('button', { class: 'btn block danger', type: 'button', onclick: () => { p.assembly = null; paint(); } }, 'Quitar el montaje 3D'),
      input);
    recolor();
    void show(box);
  };

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    toast('Leyendo el modelo 3D…');
    try {
      await new Promise((r) => setTimeout(r, 50)); // que dé tiempo a ver el aviso
      const parsed = parse3mf(new Uint8Array(await file.arrayBuffer()));
      const bytes = encodeMesh(parsed);
      const ref = await uploadBlob(`products/${p.id}/${uuid()}.i3dm`, new Blob([bytes as BlobPart], { type: 'application/octet-stream' }));
      loaded = { ref, mesh: decodeMesh(bytes.buffer as ArrayBuffer) };
      p.assembly = buildAssembly(parsed, file.name, ref, p);
      paint();
      toast('Modelo listo. Pulsa «Guardar» para conservarlo.');
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  });

  paint();
  return { el: card, recolor };
}
