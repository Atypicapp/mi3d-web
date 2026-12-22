// Visor 3D del montaje (se descarga solo cuando hace falta).
import {
  BufferAttribute, BufferGeometry, DirectionalLight, DoubleSide, HemisphereLight, Mesh as ThreeMesh, MeshStandardMaterial,
  PerspectiveCamera, Scene, Vector3, WebGLRenderer
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Mesh } from './assembly';

export interface Viewer3D { setColors(colors: string[]): void }

/** Monta el visor dentro de `box`; se apaga solo cuando `box` desaparece de la página. */
export function mountViewer(box: HTMLElement, mesh: Mesh): Viewer3D {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(mesh.positions, 3));
  g.setIndex(new BufferAttribute(mesh.indices, 1));
  g.computeVertexNormals();
  mesh.groups.forEach((gr, i) => g.addGroup(gr.start * 3, gr.count * 3, i));
  g.computeBoundingBox();
  const c = g.boundingBox!.getCenter(new Vector3());
  g.translate(-c.x, -c.y, -c.z);
  g.rotateX(-Math.PI / 2); // el .3mf tiene la Z hacia arriba
  g.computeBoundingSphere();
  const R = g.boundingSphere!.radius || 1;
  const materials = mesh.groups.map(() => new MeshStandardMaterial({ color: 0xcccccc, roughness: 0.55, metalness: 0.02, side: DoubleSide }));

  const scene = new Scene();
  const camera = new PerspectiveCamera(35, 1, R / 100, R * 60);
  camera.position.set(0, R * 0.85, R * 3.25);
  const key = new DirectionalLight(0xffffff, 1.7);
  key.position.set(1, 1.3, 1.6);
  const fill = new DirectionalLight(0xffffff, 0.55);
  fill.position.set(-1.4, -0.3, 0.5);
  camera.add(key, fill);
  scene.add(camera, new HemisphereLight(0xffffff, 0x9a9a9a, 1.5), new ThreeMesh(g, materials));
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.autoRotate = true;
  controls.autoRotateSpeed = 1.4;
  controls.minDistance = R * 0.9;
  controls.maxDistance = R * 7;
  controls.addEventListener('start', () => (controls.autoRotate = false));
  box.replaceChildren(renderer.domElement);

  let seen = false;
  let size = '';
  const loop = () => {
    if (box.isConnected) seen = true;
    else if (seen) {
      controls.dispose();
      g.dispose();
      materials.forEach((m) => m.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      return;
    }
    const w = box.clientWidth, h = box.clientHeight;
    if (w && h && `${w}x${h}` !== size) {
      size = `${w}x${h}`;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    controls.update();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  loop();
  return { setColors: (colors) => materials.forEach((m, i) => m.color.set(colors[i] ?? '#CCCCCC')) };
}
