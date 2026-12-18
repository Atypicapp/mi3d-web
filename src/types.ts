export interface Filament extends Record<string, unknown> {
  name: string;
  brand: string;
  material: string;
  colorHex: string;
  spoolPrice: number; // € por bobina
  spoolWeightG: number; // g por bobina
  remainingG: number; // g que quedan
  notes: string;
}

export interface Printer extends Record<string, unknown> {
  name: string;
  brand: string;
  model: string;
  powerW: number; // consumo medio al imprimir
  purchasePrice: number; // €
  lifetimeH: number; // horas de vida estimadas
  maintenanceEurH: number; // €/hora de mantenimiento
}

export interface Settings extends Record<string, unknown> {
  electricityEurKwh: number;
  laborEurH: number;
  failurePct: number;
  tiers: string; // márgenes separados por comas, p. ej. "25,40,60,80"
}

export const MATERIALS = ['PLA', 'PLA+', 'PETG', 'ABS', 'ASA', 'TPU', 'PA', 'PC', 'Otro'];

export const DEFAULT_SETTINGS: Settings = {
  electricityEurKwh: 0.15,
  laborEurH: 12,
  failurePct: 5,
  tiers: '25,40,60,80'
};

export const SETTINGS_ID = 'settings-manono';
