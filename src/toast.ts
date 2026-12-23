// Avisos breves (guardado, sincronizado, error), con un botón si se puede deshacer.
import { icon } from './icons';

export type ToastKind = 'ok' | 'error' | 'info';

export function toast(text: string, kind: ToastKind = 'ok', ms = 3500, action?: { text: string; run: () => void }): void {
  let box = document.getElementById('toasts');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toasts';
    box.setAttribute('aria-live', 'polite');
    document.body.append(box);
  }
  const t = document.createElement('div');
  t.className = `toast-msg ${kind}`;
  t.innerHTML = icon(kind === 'error' ? 'alert' : kind === 'info' ? 'cola' : 'check', 20);
  const label = document.createElement('span');
  label.textContent = text;
  t.append(label);
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = action.text;
    b.onclick = () => { t.remove(); action.run(); };
    t.append(b);
  }
  t.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  box.append(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 250);
  }, action ? 9000 : kind === 'error' ? Math.max(ms, 6000) : ms);
}
