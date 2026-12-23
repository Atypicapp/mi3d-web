// Apariencia de este dispositivo: estilo, tema y barra. No va a la base de datos porque los dos
// usáis el mismo usuario: si se sincronizara, al cambiarla uno le cambiaría también al otro.
// index.html aplica lo guardado antes de pintar nada (mismas claves), para que no parpadee.
import { applyStudioColor } from './studios';

export interface Look { estilo: 'cristal' | 'normal'; tema: 'auto' | 'claro' | 'oscuro'; contraer: boolean }
const KEY = 'mi3d-apariencia';
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function read(): Look {
  let a: Partial<Look> = {};
  try { a = JSON.parse(localStorage.getItem(KEY) || '{}') ?? {}; } catch { /* de serie */ }
  return {
    estilo: a.estilo === 'normal' ? 'normal' : 'cristal',
    tema: a.tema === 'claro' || a.tema === 'oscuro' ? a.tema : 'auto',
    contraer: a.contraer === true
  };
}

let current = read();
export const look = (): Look => ({ ...current });

export function applyLook(): void {
  const root = document.documentElement;
  root.dataset.estilo = current.estilo;
  root.dataset.tema = current.tema === 'oscuro' || (current.tema === 'auto' && systemDark.matches) ? 'oscuro' : 'claro';
  applyStudioColor();
  document.getElementById('color-barra')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--bg').trim());
}

export function setLook(change: Partial<Look>): void {
  current = { ...current, ...change };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* sin almacenamiento */ }
  applyLook();
}
systemDark.addEventListener('change', applyLook);

/** Contrae la barra de abajo al bajar y la extiende al subir o al llegar al final. */
let last = 0;
let waiting = false;
function review(): void {
  waiting = false;
  const bar = document.querySelector('.tabbar');
  if (!bar) return;
  const y = Math.max(0, window.scrollY);
  const end = y + window.innerHeight >= document.documentElement.scrollHeight - 4;
  if (!current.contraer || y < 24 || end) { bar.classList.remove('compacta'); last = y; return; }
  if (Math.abs(y - last) < 10) return;
  bar.classList.toggle('compacta', y > last);
  last = y;
}
window.addEventListener('scroll', () => {
  if (waiting) return;
  waiting = true;
  requestAnimationFrame(review);
}, { passive: true });
