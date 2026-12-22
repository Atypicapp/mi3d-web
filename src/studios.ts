import { LEGACY_STUDIO, STUDIO, dbNameFor, forgetCurrentStudio, setCurrentStudio, settingsIdFor } from './config';
import { settings } from './data';
import { DEFAULT_SETTINGS, uuid } from './models';
import { save } from './store';
import { supabase } from './supabase';

// Varios estudios (puerto de Studios.swift). Cada estudio tiene sus datos, ajustes, color,
// web de catálogos y generador. Los estudios se guardan como documentos `studio` en la propia base de datos.

export interface StudioEntry {
  id: string;
  name: string;
  colorHex: string;
  legacy: boolean; // el primer estudio conserva los identificadores de siempre
}

export const THEME_COLORS: { name: string; hex: string }[] = [
  { name: 'Naranja', hex: '#F28C28' },
  { name: 'Rojo', hex: '#E5484D' },
  { name: 'Rosa', hex: '#E05297' },
  { name: 'Morado', hex: '#8E4EC6' },
  { name: 'Azul', hex: '#2E6FE0' },
  { name: 'Turquesa', hex: '#12A594' },
  { name: 'Verde', hex: '#30A46C' },
  { name: 'Grafito', hex: '#3A3F47' }
];
export const DEFAULT_TINT = THEME_COLORS[0].hex;

const CACHE_KEY = 'mi3d-studios';

function readCache(): StudioEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(CACHE_KEY) || '[]');
    return Array.isArray(v) ? (v as StudioEntry[]) : [];
  } catch {
    return [];
  }
}

function writeCache(list: StudioEntry[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(list));
  } catch {
    /* sin almacenamiento */
  }
}

/** Los estudios conocidos (de la caché; así funciona también sin conexión). */
export function studios(): StudioEntry[] {
  const cached = readCache();
  if (cached.length) return cached;
  const s = settings();
  return [{ id: LEGACY_STUDIO, name: s.studioName.trim() || 'Estudio principal', colorHex: s.tintHex || DEFAULT_TINT, legacy: true }];
}

export const currentStudioEntry = (): StudioEntry => studios().find((e) => e.id === STUDIO) ?? studios()[0];
export const hasSeveralStudios = (): boolean => studios().length > 1;

const registryRow = (e: StudioEntry) => ({ id: `studio-${e.id}`, studio: e.id, kind: 'studio', data: e, deleted: false });

/** Lee los estudios de la base de datos y, si es la primera vez, da de alta el estudio de siempre. */
export async function loadStudios(): Promise<StudioEntry[]> {
  const { data, error } = await supabase.from('docs').select('id, data, deleted').eq('kind', 'studio');
  if (error) return studios();
  let list = (data ?? []).filter((r) => !r.deleted).map((r) => r.data as StudioEntry);
  if (!list.some((e) => e.id === LEGACY_STUDIO)) {
    const s = STUDIO === LEGACY_STUDIO ? settings() : null;
    const first: StudioEntry = {
      id: LEGACY_STUDIO,
      name: s?.studioName.trim() || 'Estudio principal',
      colorHex: s?.tintHex || DEFAULT_TINT,
      legacy: true
    };
    const { error: e2 } = await supabase.from('docs').upsert(registryRow(first));
    if (e2) return studios();
    list = [first, ...list];
  }
  list.sort((a, b) => Number(b.legacy) - Number(a.legacy) || a.name.localeCompare(b.name, 'es'));
  writeCache(list);
  return list;
}

/** Cambia los ajustes de un estudio, esté o no cargado en este dispositivo. */
async function patchSettings(id: string, patch: Record<string, unknown>): Promise<void> {
  if (id === STUDIO) {
    await save('settings', { ...settings(), ...patch }, settingsIdFor(id));
    return;
  }
  const sid = settingsIdFor(id);
  const { data } = await supabase.from('docs').select('data').eq('id', sid).maybeSingle();
  const merged = { ...DEFAULT_SETTINGS, ...(data?.data ?? {}), ...patch };
  const { error } = await supabase.from('docs').upsert({ id: sid, studio: id, kind: 'settings', data: merged, deleted: false });
  if (error) throw error;
}

async function putEntry(e: StudioEntry): Promise<void> {
  const { error } = await supabase.from('docs').upsert(registryRow(e));
  if (error) throw error;
  writeCache([...studios().filter((x) => x.id !== e.id), e].sort((a, b) => Number(b.legacy) - Number(a.legacy) || a.name.localeCompare(b.name, 'es')));
}

/** Crea un estudio vacío, con su nombre y su color. */
export async function addStudio(name: string, colorHex: string): Promise<StudioEntry> {
  const entry: StudioEntry = { id: uuid().toLowerCase(), name: name.trim() || 'Nuevo estudio', colorHex, legacy: false };
  await patchSettings(entry.id, { studioName: entry.name, tintHex: colorHex });
  await putEntry(entry);
  return entry;
}

export async function updateStudio(id: string, name: string, colorHex: string): Promise<void> {
  const cur = studios().find((e) => e.id === id);
  if (!cur) return;
  const entry: StudioEntry = { ...cur, name: name.trim() || cur.name, colorHex };
  await patchSettings(id, { studioName: entry.name, tintHex: colorHex });
  await putEntry(entry);
}

/** Borra un estudio: sus documentos quedan marcados como borrados (se pueden recuperar desde Supabase). */
export async function deleteStudio(id: string): Promise<void> {
  if (id === STUDIO || id === LEGACY_STUDIO) return;
  const { error } = await supabase.from('docs').update({ deleted: true }).eq('studio', id);
  if (error) throw error;
  writeCache(studios().filter((e) => e.id !== id));
  try {
    indexedDB.deleteDatabase(dbNameFor(id));
  } catch {
    /* nada */
  }
}

/** Cambia de estudio: se recarga la app para que no se mezcle nada. */
export function switchStudio(id: string): void {
  if (id === STUDIO) return;
  setCurrentStudio(id);
  location.hash = '#/inicio';
  location.reload();
}

/** Al cerrar sesión: fuera las cachés de todos los estudios de este dispositivo. */
export function wipeLocalStudios(): void {
  const ids = new Set([LEGACY_STUDIO, STUDIO, ...readCache().map((e) => e.id)]);
  for (const id of ids) {
    try {
      indexedDB.deleteDatabase(dbNameFor(id));
    } catch {
      /* nada */
    }
  }
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    /* nada */
  }
  forgetCurrentStudio();
}

/** Primer color de la paleta que aún no usa ningún estudio. */
export function nextColor(): string {
  const used = new Set(studios().map((e) => e.colorHex.toUpperCase()));
  return (THEME_COLORS.find((c) => !used.has(c.hex.toUpperCase())) ?? THEME_COLORS[4]).hex;
}

// -- Color de la app según el estudio ---------------------------------------------------------

function luminance(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 0.5;
  const v = parseInt(m[1], 16);
  const ch = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** El estudio naranja de serie mantiene el aspecto de siempre; los demás colorean botones y resaltados. */
export function applyStudioColor(hex: string): void {
  const root = document.documentElement;
  const valid = /^#[0-9a-f]{6}$/i.test(hex) ? hex : DEFAULT_TINT;
  if (valid.toUpperCase() === DEFAULT_TINT) {
    for (const k of ['--accent', '--accent-text', '--accent-soft']) root.style.removeProperty(k);
    return;
  }
  const v = parseInt(valid.slice(1), 16);
  root.style.setProperty('--accent', valid);
  root.style.setProperty('--accent-text', luminance(valid) > 0.45 ? '#1a1209' : '#ffffff');
  root.style.setProperty('--accent-soft', `rgba(${(v >> 16) & 255}, ${(v >> 8) & 255}, ${v & 255}, 0.16)`);
}
