import { settingsId } from './config';
// Modelos de datos: son EXACTAMENTE los mismos nombres de campo que usa la app de iPhone (I3D),
// para poder importar su copia de datos sin transformar nada y exportar de vuelta si hiciera falta.
// Las fechas van en ISO 8601 sin milisegundos ("2026-12-19T10:00:00Z"), como las lee Swift.

export const uuid = (): string => crypto.randomUUID().toUpperCase();
export const nowIso = (): string => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

export interface Opt {
  value: string;
  label: string;
}

export const FILAMENT_TYPES: (Opt & { density: number })[] = [
  { value: 'pla', label: 'PLA', density: 1.24 },
  { value: 'plaPlus', label: 'PLA+', density: 1.24 },
  { value: 'petg', label: 'PETG', density: 1.27 },
  { value: 'abs', label: 'ABS', density: 1.04 },
  { value: 'asa', label: 'ASA', density: 1.07 },
  { value: 'tpu', label: 'TPU', density: 1.21 },
  { value: 'pc', label: 'PC', density: 1.2 },
  { value: 'pa', label: 'PA (Nylon)', density: 1.14 },
  { value: 'plaCF', label: 'PLA-CF', density: 1.3 },
  { value: 'petgCF', label: 'PETG-CF', density: 1.3 },
  { value: 'paCF', label: 'PA-CF', density: 1.2 },
  { value: 'pva', label: 'PVA', density: 1.23 },
  { value: 'hips', label: 'HIPS', density: 1.04 },
  { value: 'other', label: 'Otro', density: 1.24 }
];

export const FILAMENT_FINISHES: Opt[] = [
  { value: 'basic', label: 'Básico' },
  { value: 'matte', label: 'Mate' },
  { value: 'silk', label: 'Seda' },
  { value: 'glossy', label: 'Brillante' },
  { value: 'metallic', label: 'Metálico' },
  { value: 'sparkle', label: 'Purpurina' },
  { value: 'marble', label: 'Mármol' },
  { value: 'wood', label: 'Madera' },
  { value: 'glow', label: 'Fosforescente' },
  { value: 'translucent', label: 'Translúcido' },
  { value: 'multicolor', label: 'Multicolor / degradado' },
  { value: 'carbon', label: 'Fibra de carbono' },
  { value: 'other', label: 'Otro' }
];

export const PROFIT_MODES: Opt[] = [
  { value: 'markup', label: 'Recargo sobre coste' },
  { value: 'margin', label: 'Margen sobre precio' }
];

export const ROUNDINGS: (Opt & { step: number })[] = [
  { value: 'none', label: 'Sin redondeo', step: 0 },
  { value: 'tenCents', label: 'A 0,10 hacia arriba', step: 0.1 },
  { value: 'half', label: 'A 0,50 hacia arriba', step: 0.5 },
  { value: 'one', label: 'A 1 hacia arriba', step: 1 },
  { value: 'five', label: 'A 5 hacia arriba', step: 5 }
];

export const SUPPLY_KINDS: Opt[] = [
  { value: 'hardware', label: 'Ferretería' },
  { value: 'packaging', label: 'Embalaje' }
];

export const SUPPLY_CATEGORIES: (Opt & { kind: string })[] = [
  { value: 'fastener', label: 'Tornillería y sujeción', kind: 'hardware' },
  { value: 'magnet', label: 'Imán', kind: 'hardware' },
  { value: 'insert', label: 'Inserto roscado', kind: 'hardware' },
  { value: 'electronics', label: 'Electrónica', kind: 'hardware' },
  { value: 'adhesive', label: 'Adhesivo', kind: 'hardware' },
  { value: 'hardwareOther', label: 'Otros (ferretería)', kind: 'hardware' },
  { value: 'box', label: 'Caja', kind: 'packaging' },
  { value: 'mailer', label: 'Sobre de envío', kind: 'packaging' },
  { value: 'bag', label: 'Bolsa', kind: 'packaging' },
  { value: 'padding', label: 'Relleno protector', kind: 'packaging' },
  { value: 'tape', label: 'Cinta', kind: 'packaging' },
  { value: 'label', label: 'Etiqueta', kind: 'packaging' },
  { value: 'packagingOther', label: 'Otros (embalaje)', kind: 'packaging' }
];

export const CLIENT_SOURCES: Opt[] = [
  { value: 'unknown', label: 'Sin indicar' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'web', label: 'Web / tienda online' },
  { value: 'fair', label: 'Feria o mercadillo' },
  { value: 'shop', label: 'Tienda física' },
  { value: 'referral', label: 'Recomendación' },
  { value: 'other', label: 'Otro' }
];

export const label = (opts: Opt[], value: string): string => opts.find((o) => o.value === value)?.label ?? value;

// ---------------------------------------------------------------------------

export interface Supplier {
  name: string;
  url: string;
  reference: string;
}

export interface Filament {
  id: string;
  brand: string;
  name: string;
  colorName: string;
  colorHex: string;
  type: string;
  finish: string;
  diameter: number;
  density: number;
  spoolPrice: number;
  spoolWeight: number;
  remainingWeight: number;
  spoolsInStock: number;
  lowStockThreshold: number;
  location: string;
  supplier: Supplier;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export const newFilament = (): Filament => ({
  id: uuid(),
  brand: '',
  name: '',
  colorName: '',
  colorHex: '#F28C28',
  type: 'pla',
  finish: 'basic',
  diameter: 1.75,
  density: 1.24,
  spoolPrice: 20,
  spoolWeight: 1000,
  remainingWeight: 1000,
  spoolsInStock: 0,
  lowStockThreshold: 250,
  location: '',
  supplier: { name: '', url: '', reference: '' },
  notes: '',
  archived: false,
  createdAt: nowIso(),
  updatedAt: nowIso()
});

export const filamentOf = (d: Partial<Filament>): Filament => {
  const base = newFilament();
  return { ...base, ...d, supplier: { ...base.supplier, ...(d.supplier ?? {}) } };
};

export const costPerGram = (f: Filament): number => (f.spoolWeight > 0 ? f.spoolPrice / f.spoolWeight : 0);
export const pricePerKg = (f: Filament): number => costPerGram(f) * 1000;
export const totalGrams = (f: Filament): number => Math.max(0, f.remainingWeight) + f.spoolsInStock * f.spoolWeight;
export const isLowStock = (f: Filament): boolean => totalGrams(f) <= f.lowStockThreshold;
export const filamentName = (f: Filament): string => f.colorName.trim() || f.name.trim() || 'Sin nombre';

export interface Printer {
  id: string;
  name: string;
  brand: string;
  model: string;
  hasMultiMaterial: boolean;
  multiMaterialName: string;
  averagePowerW: number;
  purchasePrice: number;
  lifespanHours: number;
  maintenancePerHour: number;
  notes: string;
  createdAt: string;
  inQueue: boolean;
  workStartHour: number;
  workEndHour: number;
  workDays: number[];
  runsOvernight: boolean;
  busyUntil?: string | null;
}

export const newPrinter = (): Printer => ({
  id: uuid(),
  name: '',
  brand: '',
  model: '',
  hasMultiMaterial: false,
  multiMaterialName: '',
  averagePowerW: 120,
  purchasePrice: 0,
  lifespanHours: 5000,
  maintenancePerHour: 0,
  notes: '',
  createdAt: nowIso(),
  inQueue: true,
  workStartHour: 9,
  workEndHour: 22,
  workDays: [2, 3, 4, 5, 6, 7],
  runsOvernight: true,
  busyUntil: null
});

export const printerOf = (d: Partial<Printer>): Printer => ({ ...newPrinter(), ...d });
export const machineCostPerHour = (p: Printer): number =>
  (p.lifespanHours > 0 ? p.purchasePrice / p.lifespanHours : 0) + p.maintenancePerHour;
export const energyCostPerHour = (p: Printer, pricePerKWh: number): number => (p.averagePowerW / 1000) * pricePerKWh;

export interface Supply {
  id: string;
  kind: string;
  category: string;
  name: string;
  variant: string;
  unit: string;
  packPrice: number;
  packQuantity: number;
  stock: number;
  lowStockThreshold: number;
  location: string;
  supplier: Supplier;
  notes: string;
  purchases: unknown[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export const newSupply = (kind = 'hardware'): Supply => ({
  id: uuid(),
  kind,
  category: kind === 'hardware' ? 'fastener' : 'box',
  name: '',
  variant: '',
  unit: 'ud',
  packPrice: 0,
  packQuantity: 1,
  stock: 0,
  lowStockThreshold: 0,
  location: '',
  supplier: { name: '', url: '', reference: '' },
  notes: '',
  purchases: [],
  archived: false,
  createdAt: nowIso(),
  updatedAt: nowIso()
});

export const supplyOf = (d: Partial<Supply>): Supply => {
  const base = newSupply(d.kind ?? 'hardware');
  return { ...base, ...d, supplier: { ...base.supplier, ...(d.supplier ?? {}) } };
};
export const supplyUnitCost = (s: Supply): number => (s.packQuantity > 0 ? s.packPrice / s.packQuantity : 0);
export const supplyName = (s: Supply): string =>
  s.name.trim() || label(SUPPLY_CATEGORIES, s.category);

export interface Client {
  id: string;
  name: string;
  company: string;
  taxID: string;
  email: string;
  phone: string;
  address: string;
  instagram: string;
  tiktok: string;
  notes: string;
  source: string;
  tags: string[];
  nextFollowUp?: string | null;
  interactions: unknown[];
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export const newClient = (): Client => ({
  id: uuid(),
  name: '',
  company: '',
  taxID: '',
  email: '',
  phone: '',
  address: '',
  instagram: '',
  tiktok: '',
  notes: '',
  source: 'unknown',
  tags: [],
  nextFollowUp: null,
  interactions: [],
  archived: false,
  createdAt: nowIso(),
  updatedAt: nowIso()
});

export const clientOf = (d: Partial<Client>): Client => ({ ...newClient(), ...d });
export const clientName = (c: Client): string => c.name.trim() || c.company.trim() || 'Sin nombre';

export interface StudioSettings {
  studioName: string;
  ownerName: string;
  taxID: string;
  address: string;
  email: string;
  phone: string;
  website: string;
  instagram: string;
  tiktok: string;
  tintHex: string;
  currencyCode: string;
  electricityPrice: number;
  vatPercent: number;
  prepRatePerHour: number;
  postRatePerHour: number;
  failureBufferPercent: number;
  profitMode: string;
  defaultProfitPercent: number;
  rounding: string;
  minimumPrice: number;
  defaultPrinterID?: string | null;
  changeoverMinutes: number;
  overheadPerHour: number;
  defaultDepositPercent: number;
  defaultPrepMinutes: number;
  defaultPostMinutes: number;
  minimumPiecePrice: number;
  paymentInstructions: string;
  quoteValidityDays: number;
  quotePrefix: string;
  deliveryNotePrefix: string;
  proformaPrefix: string;
  nextQuoteNumber: number;
  nextDeliveryNoteNumber: number;
  nextProformaNumber: number;
  documentFooter: string;
  [extra: string]: unknown;
}

export const DEFAULT_SETTINGS: StudioSettings = {
  studioName: '',
  ownerName: '',
  taxID: '',
  address: '',
  email: '',
  phone: '',
  website: '',
  instagram: '',
  tiktok: '',
  tintHex: '#F28C28',
  currencyCode: 'EUR',
  electricityPrice: 0.15,
  vatPercent: 21,
  prepRatePerHour: 15,
  postRatePerHour: 15,
  failureBufferPercent: 10,
  profitMode: 'markup',
  defaultProfitPercent: 60,
  rounding: 'half',
  minimumPrice: 0,
  defaultPrinterID: null,
  changeoverMinutes: 10,
  overheadPerHour: 0,
  defaultDepositPercent: 0,
  defaultPrepMinutes: 0,
  defaultPostMinutes: 0,
  minimumPiecePrice: 0,
  paymentInstructions: '',
  quoteValidityDays: 30,
  quotePrefix: 'PRE',
  deliveryNotePrefix: 'ALB',
  proformaPrefix: 'PRO',
  nextQuoteNumber: 1,
  nextDeliveryNoteNumber: 1,
  nextProformaNumber: 1,
  documentFooter: 'Este documento no es una factura. La factura oficial se emite por separado.'
};

export const SETTINGS_ID = settingsId();

export interface MaterialUse {
  id: string;
  filamentID?: string | null;
  label: string;
  type: string;
  colorHex: string;
  grams: number;
  manualPricePerKg: number;
  part: string;
  sourceHex: string;
}

export const newMaterial = (): MaterialUse => ({
  id: uuid(),
  filamentID: null,
  label: '',
  type: '',
  colorHex: '#CCCCCC',
  grams: 0,
  manualPricePerKg: 20,
  part: '',
  sourceHex: ''
});

export interface ExtraCost {
  id: string;
  name: string;
  amount: number;
  perPiece: boolean;
}

export interface SupplyUse {
  id: string;
  supplyID?: string | null;
  quantity: number;
  perPiece: boolean;
}

export interface JobComponent {
  id: string;
  jobID?: string | null;
  quantity: number;
  filamentOverrides: Record<string, string>;
}

export interface PrintJob {
  id: string;
  name: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  printerID?: string | null;
  materials: MaterialUse[];
  printMinutes: number;
  pieces: number;
  prepMinutes: number;
  postMinutes: number;
  extras: ExtraCost[];
  supplies: SupplyUse[];
  failurePercent: number;
  profitMode: string;
  profitPercent: number;
  applyVAT: boolean;
  vatPercent: number;
  feePercent: number;
  feeFixed: number;
  rounding: string;
  minimumPrice: number;
  sourceFile: string;
  slicer: string;
  sourcePrinter: string;
  plateSummary: string;
  layerHeight: number;
  infillPercent: number;
  wallLoops: number;
  nozzle: number;
  supports: boolean;
  thumbnail?: string | null;
  timesPrinted: number;
  folder: string;
  components: JobComponent[];
  customImage: boolean;
}

/** Cálculo nuevo con los valores por defecto de Ajustes (igual que PrintJob.new en la app). */
export const newJob = (s: StudioSettings, printerID?: string | null): PrintJob => ({
  id: uuid(),
  name: '',
  notes: '',
  createdAt: nowIso(),
  updatedAt: nowIso(),
  printerID: printerID ?? null,
  materials: [],
  printMinutes: 0,
  pieces: 1,
  prepMinutes: s.defaultPrepMinutes,
  postMinutes: s.defaultPostMinutes,
  extras: [],
  supplies: [],
  failurePercent: s.failureBufferPercent,
  profitMode: s.profitMode,
  profitPercent: s.defaultProfitPercent,
  applyVAT: s.vatPercent > 0,
  vatPercent: s.vatPercent,
  feePercent: 0,
  feeFixed: 0,
  rounding: s.rounding,
  minimumPrice: s.minimumPrice,
  sourceFile: '',
  slicer: '',
  sourcePrinter: '',
  plateSummary: '',
  layerHeight: 0,
  infillPercent: 0,
  wallLoops: 0,
  nozzle: 0,
  supports: false,
  thumbnail: null,
  timesPrinted: 0,
  folder: '',
  components: [],
  customImage: false
});

export const jobOf = (d: Partial<PrintJob>, s: StudioSettings): PrintJob => ({ ...newJob(s), ...d });
export const jobTotalGrams = (j: PrintJob): number => j.materials.reduce((a, m) => a + (m.grams || 0), 0);

export const PRICE_TIERS = [
  { name: 'Competitivo', percent: 25 },
  { name: 'Estándar', percent: 40 },
  { name: 'Premium', percent: 60 },
  { name: 'Lujo', percent: 80 }
];
