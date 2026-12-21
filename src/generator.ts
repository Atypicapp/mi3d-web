import { settings } from './data';

// Enlace con el generador OpenSCAD del estudio: los pedidos de la web llevan un código
// «MNO1:proyecto:var=valor;…:XX» por unidad personalizada, y el generador acepta `#c=códigos`.

/** «manono-generador.pages.dev/» → «https://manono-generador.pages.dev» */
export function cleanBase(raw: string): string {
  let s = raw.trim();
  if (!s) return '';
  const hash = s.indexOf('#');
  if (hash >= 0) s = s.slice(0, hash);
  if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
  return s.replace(/\/+$/, '');
}

/** Todos los códigos de un texto, sin repetir y en orden. */
export function codesIn(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of text.matchAll(/MNO1:[A-Za-z0-9_-]+:[^\s:]*:[A-Za-z0-9]{2}/g)) {
    if (!seen.has(m[0])) {
      seen.add(m[0]);
      out.push(m[0]);
    }
  }
  return out;
}

export const projectOf = (code: string): string => code.split(':')[1] ?? '';

export function generatorUrl(base: string, codes: string[]): string {
  const b = cleanBase(base);
  if (!b || !codes.length) return '';
  return `${b}/#c=${encodeURIComponent(codes.join(' '))}`;
}

export const generatorBase = (): string => String((settings() as Record<string, unknown>).generatorURL ?? '');
