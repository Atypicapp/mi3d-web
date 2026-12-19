import type { Catalogue } from './engine';
import { DEFAULT_SETTINGS, SETTINGS_ID, filamentOf, jobOf, printerOf, supplyOf, type StudioSettings } from './models';
import { get, list } from './store';

export function settings(): StudioSettings {
  return { ...DEFAULT_SETTINGS, ...(get(SETTINGS_ID)?.data ?? {}) } as StudioSettings;
}

/** Todo lo que el motor de costes necesita, leído del almacén local. */
export function catalogue(): Catalogue {
  const s = settings();
  return {
    settings: s,
    printers: list('printer').map((d) => printerOf(d.data)),
    filaments: list('filament').map((d) => filamentOf(d.data)),
    supplies: list('supply').map((d) => supplyOf(d.data)),
    jobs: list('job').map((d) => jobOf(d.data, s))
  };
}
