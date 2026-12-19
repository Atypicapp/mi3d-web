import {
  costPerGram,
  energyCostPerHour,
  filamentName,
  machineCostPerHour,
  ROUNDINGS,
  supplyUnitCost,
  type Filament,
  type MaterialUse,
  type PrintJob,
  type Printer,
  type StudioSettings,
  type Supply
} from './models';

/** Todo lo que el motor necesita para calcular (se pasa entero para no depender del almacén). */
export interface Catalogue {
  settings: StudioSettings;
  printers: Printer[];
  filaments: Filament[];
  supplies: Supply[];
  jobs: PrintJob[];
}

export interface CostBreakdown {
  material: number;
  energy: number;
  machine: number;
  failure: number;
  labor: number;
  extras: number;
  supplies: number;
  overhead: number;
  components: number;
  totalCost: number;
  costPerPiece: number;
  rawGrossPerPiece: number;
  netPerPiece: number;
  vatPerPiece: number;
  grossPerPiece: number;
  feesPerPiece: number;
  profitPerPiece: number;
  marginPercent: number;
  totalGross: number;
  totalProfit: number;
}

export function materialCostPerGram(m: MaterialUse, filaments: Filament[]): number {
  const f = m.filamentID ? filaments.find((x) => x.id === m.filamentID) : undefined;
  return f ? costPerGram(f) : m.manualPricePerKg / 1000;
}

export function basePrice(cost: number, mode: string, percent: number): number {
  if (mode === 'margin') {
    const p = Math.min(percent, 95) / 100;
    return cost / (1 - p);
  }
  return cost * (1 + percent / 100);
}

export function roundUp(value: number, step: number): number {
  if (!(step > 0)) return value;
  return Math.ceil(value / step - 1e-9) * step;
}

/** La pieza con los filamentos elegidos para este producto (igual que resolvedPart en la app). */
export function resolvedPart(job: PrintJob, filamentOverrides: Record<string, string>, cat: Catalogue): PrintJob {
  if (!filamentOverrides || Object.keys(filamentOverrides).length === 0) return job;
  const materials = job.materials.map((m) => {
    const fid = filamentOverrides[m.id.toUpperCase()] ?? filamentOverrides[m.id];
    const f = fid ? cat.filaments.find((x) => x.id === fid) : undefined;
    return f ? { ...m, filamentID: f.id } : m;
  });
  return { ...job, materials };
}

function componentsCost(job: PrintJob, cat: Catalogue, depth: number): number {
  if (depth >= 5) return 0;
  let sum = 0;
  for (const c of job.components ?? []) {
    if (!(c.quantity > 0) || c.jobID === job.id) continue;
    const part = cat.jobs.find((j) => j.id === c.jobID);
    if (!part) continue;
    sum += compute(resolvedPart(part, c.filamentOverrides, cat), cat, undefined, depth + 1).costPerPiece * c.quantity;
  }
  return sum;
}

/** Motor de costes: port literal de CostEngine.compute de la app de iPhone. */
export function compute(job: PrintJob, cat: Catalogue, profitPercent?: number, depth = 0): CostBreakdown {
  const s = cat.settings;
  const printer = job.printerID ? cat.printers.find((p) => p.id === job.printerID) : undefined;
  const pieces = Math.max(job.pieces || 1, 1);
  const hours = job.printMinutes / 60;

  const material = job.materials.reduce((a, m) => a + (m.grams || 0) * materialCostPerGram(m, cat.filaments), 0);
  const energy = hours * (printer ? energyCostPerHour(printer, s.electricityPrice) : 0);
  const machine = hours * (printer ? machineCostPerHour(printer) : 0);
  const failure = ((material + energy + machine) * job.failurePercent) / 100;
  const labor = (job.prepMinutes / 60) * s.prepRatePerHour + (job.postMinutes / 60) * s.postRatePerHour;
  const extras = job.extras.reduce((a, e) => a + (e.perPiece ? e.amount * pieces : e.amount), 0);
  const supplies = job.supplies.reduce((a, u) => {
    const item = u.supplyID ? cat.supplies.find((x) => x.id === u.supplyID) : undefined;
    return item ? a + supplyUnitCost(item) * u.quantity * (u.perPiece ? pieces : 1) : a;
  }, 0);
  const overhead = hours * Math.max(s.overheadPerHour, 0);

  let totalCost = material + energy + machine + failure + labor + extras + supplies + overhead;
  let costPerPiece = totalCost / pieces;
  let components = 0;
  if ((job.components ?? []).length > 0) {
    components = componentsCost(job, cat, depth);
    costPerPiece += components;
    totalCost += components * pieces;
  }

  const percent = profitPercent ?? job.profitPercent;
  const base = basePrice(costPerPiece, job.profitMode, percent);
  const feeRate = Math.min(job.feePercent, 90) / 100;
  let net = (base + job.feeFixed / pieces) / (1 - feeRate);
  if (job.minimumPrice > 0 && net * pieces < job.minimumPrice) net = job.minimumPrice / pieces;
  const vatRate = job.applyVAT ? job.vatPercent / 100 : 0;
  const rawGrossPerPiece = net * (1 + vatRate);
  const minPiece = Math.max(s.minimumPiecePrice, 0);
  const step = ROUNDINGS.find((r) => r.value === job.rounding)?.step ?? 0;
  const gross = roundUp(Math.max(net * (1 + vatRate), minPiece), step);
  net = gross / (1 + vatRate);

  const feesPerPiece = net * feeRate + job.feeFixed / pieces;
  const profitPerPiece = net - feesPerPiece - costPerPiece;

  return {
    material,
    energy,
    machine,
    failure,
    labor,
    extras,
    supplies,
    overhead,
    components,
    totalCost,
    costPerPiece,
    rawGrossPerPiece,
    netPerPiece: net,
    vatPerPiece: gross - net,
    grossPerPiece: gross,
    feesPerPiece,
    profitPerPiece,
    marginPercent: net > 0 ? (profitPerPiece / net) * 100 : 0,
    totalGross: gross * pieces,
    totalProfit: profitPerPiece * pieces
  };
}

/** Coste de una unidad de producto: suma del coste por pieza de cada parte (con sus filamentos elegidos). */
export function productCost(parts: { jobID?: string | null; quantity: number; filamentOverrides: Record<string, string> }[], cat: Catalogue): number {
  let sum = 0;
  for (const c of parts) {
    if (!(c.quantity > 0)) continue;
    const job = c.jobID ? cat.jobs.find((j) => j.id === c.jobID) : undefined;
    if (!job) continue;
    sum += compute(resolvedPart(job, c.filamentOverrides, cat), cat).costPerPiece * c.quantity;
  }
  return sum;
}

export { filamentName };
