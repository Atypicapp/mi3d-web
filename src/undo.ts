import { remove, restore } from './store';
import { toast } from './toast';

/** Borra y deja unos segundos para arrepentirse. */
export async function removeWithUndo(id: string, what: string): Promise<void> {
  await remove(id);
  toast(`${what}.`, 'ok', 3500, { text: 'Deshacer', run: () => void restore(id).then(() => toast('Recuperado.')) });
}
