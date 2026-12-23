import { get, save } from './store';
import { toast } from './toast';
import { h } from './ui';

export interface QuickAction<T> {
  text: string;
  /** Qué campos cambian, calculado sobre lo último guardado. */
  change: (item: T) => Partial<T>;
  done: string;
}

/** Botones de un toque en las listas, con «Deshacer». */
export function quickBar<T extends { id: string }>(kind: string, item: T, of: (d: Partial<T>) => T, actions: QuickAction<T>[], repaint: () => void): HTMLElement {
  const apply = async (patch: (current: T) => Partial<T>) => {
    const doc = get(item.id);
    if (!doc) return;
    const current = of(doc.data as Partial<T>);
    const changed = patch(current);
    Object.assign(item, current, changed);
    repaint();
    await save(kind, { ...current, ...changed } as unknown as Record<string, any>, item.id, true);
  };
  return h('span', { class: 'quickbar', onkeydown: (e: Event) => e.stopPropagation(), onclick: (e: Event) => e.stopPropagation() },
    ...actions.map((a) => h('button', { class: 'btn small', type: 'button', onclick: () => {
      let undo: Record<string, number> = {};
      void apply((current) => {
        const changed = a.change(current);
        // Se deshace por diferencia: si mientras tanto el otro móvil cambia algo, no se pisa.
        for (const [k, v] of Object.entries(changed)) undo[k] = (v as number) - (current[k as keyof T] as number);
        return changed;
      });
      toast(a.done, 'ok', 6000, { text: 'Deshacer', run: () => void apply((current) => Object.fromEntries(Object.entries(undo).map(([k, d]) => [k, (current[k as keyof T] as number) - d])) as Partial<T>) });
    } }, a.text)));
}
