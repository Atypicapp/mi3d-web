// Archivos hechos con el generador y guardados en un pedido (en el almacén privado de Supabase).
import { FILE_PREFIX, removeFile, uploadBlob, fileBlob } from './files';
import type { Order } from './sales';
import { get, save } from './store';
import { LIMIT, size, usage } from './uso';
import { nowIso, uuid } from './models';

export interface OrderFile { id: string; name: string; path: string; size: number; date: string }
export const filesOf = (o: Partial<Order>): OrderFile[] => (Array.isArray(o.generatedFiles) ? (o.generatedFiles as OrderFile[]) : []);

const change = async (orderId: string, fn: (l: OrderFile[]) => OrderFile[]): Promise<OrderFile[]> => {
  const doc = get(orderId);
  if (!doc) throw new Error('Ese pedido ya no existe.');
  const list = fn(filesOf(doc.data as Partial<Order>));
  await save('order', { ...doc.data, generatedFiles: list }, orderId, true);
  return list;
};

export async function addOrderFile(orderId: string, name: string, blob: Blob): Promise<void> {
  if (blob.size > LIMIT.porArchivo) throw new Error(`El archivo ocupa ${size(blob.size)} y el máximo es ${size(LIMIT.porArchivo)}.`);
  const u = await usage();
  if (u && u.archivos + blob.size > LIMIT.archivos * 0.95) throw new Error(`No queda espacio en Supabase (${size(u.archivos)} de 1 GB). Borra archivos de pedidos antiguos.`);
  const clean = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').slice(-80);
  const id = uuid();
  const path = await uploadBlob(`pedidos/${orderId}/${id}-${clean}`, blob);
  try {
    await change(orderId, (l) => [...l, { id, name, path, size: blob.size, date: nowIso() }]);
  } catch (e) {
    await removeFile(path);
    throw e;
  }
}

export async function removeOrderFile(orderId: string, f: OrderFile): Promise<OrderFile[]> {
  const list = await change(orderId, (l) => l.filter((x) => x.id !== f.id));
  if (f.path.startsWith(FILE_PREFIX)) await removeFile(f.path);
  return list;
}

/** En el móvil abre «Compartir» (para guardarlo en Archivos o abrirlo en otra app); en el ordenador, lo descarga. */
export async function deliver(blob: Blob, name: string): Promise<void> {
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
  if (window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
export const openOrderFile = async (f: OrderFile): Promise<void> => {
  const blob = await fileBlob(f.path);
  if (!blob) throw new Error('No se ha podido descargar el archivo.');
  await deliver(blob, f.name);
};
