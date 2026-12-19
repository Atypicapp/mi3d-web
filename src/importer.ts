import { FILE_PREFIX, mimeOf, uploadBase64 } from './files';
import { SETTINGS_ID, uuid } from './models';
import { saveMany } from './store';

// Acepta tanto la copia completa de la app («I3D-datos.json») como el archivo de
// «Exportar» de Ajustes (filamentos, impresoras, etc. por separado).

export const SECTIONS: { key: string; kind: string; label: string }[] = [
  { key: 'filaments', kind: 'filament', label: 'Filamentos' },
  { key: 'printers', kind: 'printer', label: 'Impresoras' },
  { key: 'supplies', kind: 'supply', label: 'Ferretería y embalaje' },
  { key: 'products', kind: 'product', label: 'Productos' },
  { key: 'printJobs', kind: 'job', label: 'Cálculos' },
  { key: 'clients', kind: 'client', label: 'Clientes' },
  { key: 'orders', kind: 'order', label: 'Pedidos' },
  { key: 'expenses', kind: 'expense', label: 'Gastos' },
  { key: 'catalogs', kind: 'catalog', label: 'Catálogos' },
  { key: 'promotions', kind: 'promotion', label: 'Ofertas' },
  { key: 'palettes', kind: 'palette', label: 'Paletas de color' },
  { key: 'templates', kind: 'template', label: 'Plantillas de mensajes' },
  { key: 'posts', kind: 'post', label: 'Publicaciones' }
];

export interface BackupInfo {
  studioName: string;
  counts: { key: string; kind: string; label: string; count: number }[];
  hasSettings: boolean;
  raw: Record<string, any>;
}

export function parseBackup(text: string): BackupInfo {
  const raw = JSON.parse(text) as Record<string, any>;
  if (!raw || typeof raw !== 'object') throw new Error('El archivo no tiene el formato de I3D.');
  const counts = SECTIONS.map((s) => ({ ...s, count: Array.isArray(raw[s.key]) ? raw[s.key].length : 0 })).filter(
    (c) => c.count > 0
  );
  const hasSettings = !!raw.settings && typeof raw.settings === 'object';
  if (counts.length === 0 && !hasSettings) throw new Error('No he encontrado datos de I3D en ese archivo.');
  return {
    studioName: String(raw.settings?.studioName ?? raw.studioName ?? ''),
    counts,
    hasSettings,
    raw
  };
}

const B64 = /^[A-Za-z0-9+/=]+$/;

interface Upload {
  path: string;
  b64: string;
}

/** Recorre el JSON y cambia cada imagen en base64 por una referencia a Storage. */
export function extractFiles(value: any, owner: string, trail: string[], uploads: Upload[]): any {
  if (typeof value === 'string') {
    if (value.length >= 1500 && B64.test(value)) {
      const path = `img/${owner}/${trail.join('.') || 'file'}.${mimeOf(value).ext}`;
      uploads.push({ path, b64: value });
      return FILE_PREFIX + path;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((v, i) => extractFiles(v, owner, [...trail, String(i)], uploads));
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(value)) out[k] = extractFiles(v, owner, [...trail, k], uploads);
    return out;
  }
  return value;
}

export interface ImportResult {
  docs: number;
  images: number;
  imageErrors: number;
}

export async function runImport(
  info: BackupInfo,
  kinds: Set<string>,
  includeSettings: boolean,
  onProgress: (text: string) => void
): Promise<ImportResult> {
  const rows: { id: string; kind: string; data: Record<string, any> }[] = [];
  const uploads: Upload[] = [];

  for (const s of SECTIONS) {
    if (!kinds.has(s.kind)) continue;
    for (const item of (info.raw[s.key] ?? []) as Record<string, any>[]) {
      const id = typeof item.id === 'string' && item.id ? item.id : uuid();
      const data = extractFiles({ ...item, id }, id, [], uploads);
      rows.push({ id, kind: s.kind, data });
    }
  }

  if (includeSettings && info.hasSettings) {
    const settings = { ...info.raw.settings };
    // La llave de publicación en GitHub (webTokenShared) es un secreto: no se copia a la base de datos.
    delete settings.webTokenShared;
    rows.push({ id: SETTINGS_ID, kind: 'settings', data: extractFiles(settings, 'settings', [], uploads) });
  }

  // 1) Imágenes a Storage (de 4 en 4).
  let imageErrors = 0;
  let done = 0;
  const failed = new Set<string>();
  const queue = uploads.slice();
  const worker = async () => {
    for (;;) {
      const u = queue.shift();
      if (!u) return;
      try {
        await uploadBase64(u.path, u.b64);
      } catch {
        imageErrors++;
        failed.add(FILE_PREFIX + u.path);
      }
      done++;
      onProgress(`Subiendo imágenes… ${done} de ${uploads.length}`);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);

  // Las imágenes que no se pudieron subir se dejan vacías (no se pierde nada: siguen en la app de iPhone).
  if (failed.size) {
    const wipe = (v: any): any => {
      if (typeof v === 'string') return failed.has(v) ? null : v;
      if (Array.isArray(v)) return v.map(wipe);
      if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, wipe(x)]));
      return v;
    };
    for (const r of rows) r.data = wipe(r.data);
  }

  // 2) Documentos por lotes.
  await saveMany(rows, (d, t) => onProgress(`Guardando datos… ${d} de ${t}`));

  return { docs: rows.length, images: uploads.length - imageErrors, imageErrors };
}
