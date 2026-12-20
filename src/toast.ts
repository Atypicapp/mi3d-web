// Avisos breves (guardado, sincronizado, error).
export type ToastKind = 'ok' | 'error' | 'info';

export function toast(text: string, kind: ToastKind = 'ok', ms = 3500): void {
  let box = document.getElementById('toasts');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toasts';
    box.setAttribute('aria-live', 'polite');
    document.body.append(box);
  }
  const t = document.createElement('div');
  t.className = `toast-msg ${kind}`;
  t.textContent = text;
  t.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  box.append(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 250);
  }, kind === 'error' ? Math.max(ms, 6000) : ms);
}
