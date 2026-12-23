import { supabase } from './supabase';

/** Límites del plan gratuito de Supabase. */
export const LIMIT = { archivos: 1024 ** 3, base: 500 * 1024 ** 2, porArchivo: 50 * 1024 ** 2 };
export interface Usage { archivos: number; base: number }

/** Espacio ocupado en Supabase (null si no se puede saber). */
export async function usage(): Promise<Usage | null> {
  const { data, error } = await supabase.rpc('uso_espacio');
  const d = data as Usage | null;
  return error || typeof d?.archivos !== 'number' ? null : d;
}

export const size = (bytes: number): string => {
  const n = (v: number, d: number) => v.toLocaleString('es-ES', { maximumFractionDigits: d });
  return bytes >= 1024 ** 3 ? `${n(bytes / 1024 ** 3, 2)} GB` : bytes >= 1024 ** 2 ? `${n(bytes / 1024 ** 2, 1)} MB` : `${n(Math.max(1, bytes / 1024), 0)} KB`;
};
