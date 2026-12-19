import {
  CLIENT_SOURCES,
  FILAMENT_FINISHES,
  FILAMENT_TYPES,
  SUPPLY_CATEGORIES,
  SUPPLY_KINDS,
  clientName,
  clientOf,
  costPerGram,
  filamentName,
  filamentOf,
  isLowStock,
  label,
  newClient,
  newFilament,
  newPrinter,
  newSupply,
  pricePerKg,
  printerOf,
  supplyName,
  supplyOf,
  supplyUnitCost,
  totalGrams,
  type Client,
  type Filament,
  type Printer,
  type Supply
} from '../models';
import { eur, h, num } from '../ui';
import { crudView } from './crud';

const swatch = (hex: string): HTMLElement => h('span', { class: 'swatch', style: `background:${hex}` });

export function filamentsView(): HTMLElement {
  return crudView<Filament>({
    kind: 'filament',
    title: 'Filamentos',
    singular: 'filamento',
    empty: 'Aún no hay filamentos. Pulsa «Añadir» o importa tus datos desde Más › Importar.',
    newItem: newFilament,
    of: filamentOf,
    hasArchive: true,
    sort: (a, b) => (a.brand + a.type + filamentName(a)).localeCompare(b.brand + b.type + filamentName(b), 'es'),
    searchText: (f) => `${f.brand} ${f.name} ${f.colorName} ${label(FILAMENT_TYPES, f.type)} ${f.location} ${f.supplier.name}`,
    fields: [
      { key: 'brand', label: 'Marca' },
      { key: 'name', label: 'Nombre del filamento' },
      { key: 'colorName', label: 'Nombre del color' },
      { key: 'colorHex', label: 'Color', type: 'color' },
      { key: 'type', label: 'Material', type: 'select', choices: FILAMENT_TYPES },
      { key: 'finish', label: 'Acabado', type: 'select', choices: FILAMENT_FINISHES },
      { key: 'diameter', label: 'Diámetro', type: 'number', suffix: 'mm' },
      { key: 'density', label: 'Densidad', type: 'number', suffix: 'g/cm³' },
      { key: 'spoolPrice', label: 'Precio de la bobina', type: 'number', suffix: '€' },
      { key: 'spoolWeight', label: 'Peso de la bobina', type: 'number', suffix: 'g' },
      { key: 'remainingWeight', label: 'Queda en la bobina abierta', type: 'number', suffix: 'g' },
      { key: 'spoolsInStock', label: 'Bobinas cerradas en stock', type: 'number' },
      { key: 'lowStockThreshold', label: 'Avisar cuando quede menos de', type: 'number', suffix: 'g' },
      { key: 'location', label: 'Ubicación' },
      { key: 'supplier.name', label: 'Proveedor' },
      { key: 'supplier.url', label: 'Enlace del proveedor' },
      { key: 'supplier.reference', label: 'Referencia' },
      { key: 'notes', label: 'Notas', type: 'textarea' },
      { key: 'archived', label: 'Archivado', type: 'checkbox' }
    ],
    row: (f) => {
      const low = isLowStock(f);
      return {
        leading: swatch(f.colorHex),
        title: filamentName(f),
        subtitle: `${[f.brand, f.name].filter(Boolean).join(' · ')} — ${label(FILAMENT_TYPES, f.type)} · ${eur(pricePerKg(f))}/kg`,
        side: `${num(totalGrams(f), 0)} g`,
        bar: f.spoolWeight > 0 ? Math.min(1, Math.max(0, f.remainingWeight / f.spoolWeight)) : 0,
        warn: low
      };
    }
  });
}

export function printersView(): HTMLElement {
  return crudView<Printer>({
    kind: 'printer',
    title: 'Impresoras',
    singular: 'impresora',
    empty: 'Aún no hay impresoras. Añade la primera.',
    newItem: () => ({ ...newPrinter(), name: 'Bambu Lab P2S', brand: 'Bambu Lab', model: 'P2S', averagePowerW: 130, hasMultiMaterial: true, multiMaterialName: 'AMS 2 Pro' }),
    of: printerOf,
    searchText: (p) => `${p.name} ${p.brand} ${p.model}`,
    fields: [
      { key: 'name', label: 'Nombre' },
      { key: 'brand', label: 'Marca' },
      { key: 'model', label: 'Modelo' },
      { key: 'hasMultiMaterial', label: 'Tiene sistema multicolor (AMS…)', type: 'checkbox' },
      { key: 'multiMaterialName', label: 'Nombre del sistema multicolor' },
      { key: 'averagePowerW', label: 'Consumo medio', type: 'number', suffix: 'W' },
      { key: 'purchasePrice', label: 'Precio de compra', type: 'number', suffix: '€' },
      { key: 'lifespanHours', label: 'Vida útil', type: 'number', suffix: 'h' },
      { key: 'maintenancePerHour', label: 'Mantenimiento', type: 'number', suffix: '€/h' },
      { key: 'inQueue', label: 'Usar en la cola de impresión', type: 'checkbox' },
      { key: 'workStartHour', label: 'Hora a partir de la que puede empezar', type: 'number', suffix: 'h' },
      { key: 'workEndHour', label: 'Hora hasta la que puede empezar', type: 'number', suffix: 'h' },
      { key: 'runsOvernight', label: 'Puede seguir imprimiendo de noche', type: 'checkbox' },
      { key: 'notes', label: 'Notas', type: 'textarea' }
    ],
    row: (p) => ({
      leading: h('span', { class: 'swatch printer' }, '🖨️'),
      title: p.name || 'Sin nombre',
      subtitle: [p.brand, p.model, p.hasMultiMaterial ? p.multiMaterialName || 'multicolor' : ''].filter(Boolean).join(' · '),
      side: `${num(p.averagePowerW, 0)} W`
    })
  });
}

export function suppliesView(): HTMLElement {
  const catChoices = SUPPLY_CATEGORIES.map((c) => ({ value: c.value, label: `${label(SUPPLY_KINDS, c.kind)} · ${c.label}` }));
  return crudView<Supply>({
    kind: 'supply',
    title: 'Ferretería y embalaje',
    singular: 'suministro',
    empty: 'Aún no hay suministros (imanes, tornillos, cajas…).',
    newItem: () => newSupply('hardware'),
    of: supplyOf,
    hasArchive: true,
    sort: (a, b) => (a.kind + a.category + supplyName(a)).localeCompare(b.kind + b.category + supplyName(b), 'es'),
    searchText: (s) => `${s.name} ${s.variant} ${label(SUPPLY_CATEGORIES, s.category)} ${s.location} ${s.supplier.name}`,
    fields: [
      { key: 'category', label: 'Tipo', type: 'select', choices: catChoices },
      { key: 'name', label: 'Nombre' },
      { key: 'variant', label: 'Medida o tamaño', hint: 'M3×5, 20×15×10 cm…' },
      { key: 'unit', label: 'Unidad' },
      { key: 'packPrice', label: 'Precio del paquete', type: 'number', suffix: '€' },
      { key: 'packQuantity', label: 'Unidades por paquete', type: 'number' },
      { key: 'stock', label: 'Stock', type: 'number' },
      { key: 'lowStockThreshold', label: 'Avisar cuando quede menos de', type: 'number' },
      { key: 'location', label: 'Ubicación' },
      { key: 'supplier.name', label: 'Proveedor' },
      { key: 'supplier.url', label: 'Enlace del proveedor' },
      { key: 'supplier.reference', label: 'Referencia' },
      { key: 'notes', label: 'Notas', type: 'textarea' },
      { key: 'archived', label: 'Archivado', type: 'checkbox' }
    ],
    row: (s) => ({
      title: supplyName(s) + (s.variant ? ` ${s.variant}` : ''),
      subtitle: `${label(SUPPLY_CATEGORIES, s.category)} · ${eur(supplyUnitCost(s))}/${s.unit || 'ud'}`,
      side: `${num(s.stock, 1)} ${s.unit || 'ud'}`,
      warn: s.lowStockThreshold > 0 && s.stock <= s.lowStockThreshold
    })
  });
}

export function clientsView(): HTMLElement {
  return crudView<Client>({
    kind: 'client',
    title: 'Clientes',
    singular: 'cliente',
    empty: 'Aún no hay clientes.',
    newItem: newClient,
    of: clientOf,
    hasArchive: true,
    sort: (a, b) => clientName(a).localeCompare(clientName(b), 'es'),
    searchText: (c) => `${c.name} ${c.company} ${c.email} ${c.phone} ${c.taxID} ${c.address} ${c.instagram} ${c.tiktok}`,
    fields: [
      { key: 'name', label: 'Nombre' },
      { key: 'company', label: 'Empresa' },
      { key: 'taxID', label: 'NIF / CIF' },
      { key: 'email', label: 'Correo' },
      { key: 'phone', label: 'Teléfono' },
      { key: 'address', label: 'Dirección' },
      { key: 'instagram', label: 'Instagram' },
      { key: 'tiktok', label: 'TikTok' },
      { key: 'source', label: 'Cómo nos conoció', type: 'select', choices: CLIENT_SOURCES },
      { key: 'tags', label: 'Etiquetas (separadas por comas)', type: 'tags' },
      { key: 'notes', label: 'Notas', type: 'textarea' },
      { key: 'archived', label: 'Archivado', type: 'checkbox' }
    ],
    row: (c) => ({
      leading: h('span', { class: 'swatch printer' }, (clientName(c)[0] ?? '?').toUpperCase()),
      title: clientName(c),
      subtitle: [c.company && c.name ? c.company : '', c.phone || c.email].filter(Boolean).join(' · ')
    })
  });
}

// Se exporta para el menú «Más»
export { costPerGram };
