// Giro del montaje 3D hecho con imágenes, para los catálogos: la página del cliente ya no recibe el modelo.
// Cada hoja PNG lleva 30 vistas alrededor de la pieza (6 × 5) a una altura. En lugar de colores, cada canal
// (rojo, verde, azul) guarda la luz que recibe un grupo de color: así la página puede pintar cualquier filamento
// sin saber la forma. Con más de tres grupos hay más de una capa.
import {
  BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, HemisphereLight, LinearSRGBColorSpace, Mesh as ThreeMesh,
  MeshLambertMaterial, PerspectiveCamera, Scene, Vector3, WebGLRenderer
} from 'three';
import type { Mesh } from './assembly';

export const SPIN = { frames: 30, cols: 6, size: 400, heights: [-50, 14, 46, 80], version: 2 };

/** Altura por la que empieza: una pieza plana se ve mejor desde arriba que de canto. */
export function startHeight(mesh: Mesh): number {
  const p = mesh.positions, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3], p[i]);
    hi[i % 3] = Math.max(hi[i % 3], p[i]);
  }
  return hi[2] - lo[2] < Math.max(hi[0] - lo[0], hi[1] - lo[1]) * 0.25 ? 2 : 1;
}

/** hojas[capa][altura] */
export async function renderSpin(mesh: Mesh): Promise<Uint8Array[][]> {
  const { frames, cols, size, heights } = SPIN;
  const rows = Math.ceil(frames / cols);
  const gl = document.createElement('canvas');
  const renderer = new WebGLRenderer({ canvas: gl, antialias: true, alpha: true, preserveDrawingBuffer: true });
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(size, size, false);
    renderer.setClearColor(0x000000, 0);
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(mesh.positions.slice(), 3));
    g.setIndex(new BufferAttribute(mesh.indices, 1));
    g.computeVertexNormals();
    mesh.groups.forEach((gr, i) => g.addGroup(gr.start * 3, gr.count * 3, i));
    g.computeBoundingBox();
    const c = g.boundingBox!.getCenter(new Vector3());
    g.translate(-c.x, -c.y, -c.z);
    g.rotateX(-Math.PI / 2); // el .3mf tiene la Z hacia arriba
    g.computeBoundingSphere();
    const R = g.boundingSphere!.radius || 1;
    const mats = mesh.groups.map(() => new MeshLambertMaterial({ side: DoubleSide }));
    const scene = new Scene();
    const camera = new PerspectiveCamera(35, 1, R / 100, R * 60);
    // La mitad de luz que el visor, para que ninguna cara llegue a quemarse; la página la recupera.
    const key = new DirectionalLight(0xffffff, 1.7 / 2);
    key.position.set(1, 1.3, 1.6);
    const fill = new DirectionalLight(0xffffff, 0.55 / 2);
    fill.position.set(-1.4, -0.3, 0.5);
    camera.add(key, fill);
    scene.add(camera, new HemisphereLight(0xffffff, 0x9a9a9a, 1.5 / 2), new ThreeMesh(g, mats));

    const sheet = document.createElement('canvas');
    sheet.width = cols * size;
    sheet.height = rows * size;
    const ctx = sheet.getContext('2d')!;
    const D = R * 3.35;
    const out: Uint8Array[][] = [];
    for (let layer = 0; layer * 3 < mats.length; layer++) {
      mats.forEach((m, i) => {
        const k = i - layer * 3;
        m.color = new Color().setRGB(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0, LinearSRGBColorSpace);
      });
      const list: Uint8Array[] = [];
      for (const deg of heights) {
        ctx.clearRect(0, 0, sheet.width, sheet.height);
        const e = (deg * Math.PI) / 180;
        for (let f = 0; f < frames; f++) {
          const a = (f / frames) * Math.PI * 2;
          camera.position.set(Math.sin(a) * Math.cos(e) * D, Math.sin(e) * D, Math.cos(a) * Math.cos(e) * D);
          camera.lookAt(0, 0, 0);
          renderer.render(scene, camera);
          ctx.drawImage(gl, (f % cols) * size, Math.floor(f / cols) * size);
        }
        const png = await new Promise<Blob | null>((ok) => sheet.toBlob(ok, 'image/png'));
        if (!png) throw new Error('No se ha podido preparar la vista 3D.');
        list.push(new Uint8Array(await png.arrayBuffer()));
      }
      out.push(list);
    }
    g.dispose();
    mats.forEach((m) => m.dispose());
    return out;
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
