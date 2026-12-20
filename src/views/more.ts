import { settings } from '../data';
import { SECTIONS, parseBackup, runImport, type BackupInfo } from '../importer';
import { PROFIT_MODES, ROUNDINGS, SETTINGS_ID, label } from '../models';
import { clearLocal, getSyncState, pendingCount, pull, save } from '../store';
import { supabase } from '../supabase';
import { h, lock, openForm, type Field } from '../ui';

// ---------------------------------------------------------------------------------------------
// Menú «Más»
// ---------------------------------------------------------------------------------------------

export function moreView(email: string, onLogout: () => void): HTMLElement {
  const pending = pendingCount();
  const link = (href: string, icon: string, title: string, sub: string) =>
    h('a', { class: 'row', href }, h('span', { class: 'swatch printer' }, icon), h('span', { class: 'row-main' }, h('strong', {}, title), h('small', {}, sub)), h('span', { class: 'row-side' }, '›'));

  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('h1', {}, 'Más')),
    h('div', { class: 'list' },
      link('#/mas/cola', '🖨️', 'Cola de impresión', 'Qué imprimir y cuándo termina'),
      link('#/mas/resumen', '📊', 'Resumen y estadísticas', 'Ventas, beneficio, IVA y CSV'),
      link('#/mas/catalogos', '📖', 'Catálogos', 'Páginas de pedido para tus clientes'),
      link('#/mas/ofertas', '🏷️', 'Ofertas', 'Black Friday, rebajas, Navidad…'),
      link('#/mas/web', '🌐', 'Web y publicación', 'Dónde se publican los catálogos'),
      link('#/mas/gastos', '💶', 'Gastos', 'Fijos y puntuales'),
      link('#/mas/clientes', '👥', 'Clientes', 'Contactos y seguimiento'),
      link('#/mas/impresoras', '🖨️', 'Impresoras', 'Consumo, amortización y cola'),
      link('#/inventario/suministros', '🔩', 'Ferretería y embalaje', 'Imanes, tornillos, cajas…'),
      link('#/mas/ajustes', '⚙️', 'Ajustes del estudio', 'Costes, precios y documentos'),
      link('#/mas/importar', '📥', 'Importar datos de I3D', 'Desde la copia de la app de iPhone')
    ),
    h('h3', {}, 'Cuenta'),
    h('div', { class: 'card' },
      h('div', { class: 'line' }, h('span', {}, 'Sesión'), h('span', {}, email)),
      h('div', { class: 'line' }, h('span', {}, 'Sincronización'), h('span', {}, getSyncState())),
      h('div', { class: 'line' }, h('span', {}, 'Cambios sin enviar'), h('span', {}, String(pending))),
      h('button', { class: 'btn block', type: 'button', onclick: () => void pull() }, 'Sincronizar ahora'),
      h('button', {
        class: 'btn danger block',
        type: 'button',
        onclick: async () => {
          if (pending > 0 && !confirm(`Hay ${pending} cambios sin enviar que se perderán. ¿Cerrar sesión igualmente?`)) return;
          await supabase.auth.signOut();
          await clearLocal();
          onLogout();
        }
      }, 'Cerrar sesión')
    ),
    h('p', { class: 'foot' }, `Mi3D · versión web ${__APP_VERSION__}`)
  );
}

// ---------------------------------------------------------------------------------------------
// Ajustes del estudio
// ---------------------------------------------------------------------------------------------

const studioFields: Field[] = [
  { key: 'studioName', label: 'Nombre del estudio' },
  { key: 'ownerName', label: 'Titular' },
  { key: 'taxID', label: 'NIF / CIF' },
  { key: 'address', label: 'Dirección', type: 'textarea' },
  { key: 'email', label: 'Correo' },
  { key: 'phone', label: 'Teléfono' },
  { key: 'website', label: 'Web' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'tiktok', label: 'TikTok' }
];

const costFields: Field[] = [
  { key: 'electricityPrice', label: 'Precio de la electricidad', type: 'number', suffix: '€/kWh' },
  { key: 'vatPercent', label: 'IVA', type: 'number', suffix: '%' },
  { key: 'prepRatePerHour', label: 'Preparación', type: 'number', suffix: '€/h' },
  { key: 'postRatePerHour', label: 'Acabado', type: 'number', suffix: '€/h' },
  { key: 'failureBufferPercent', label: 'Margen por fallos', type: 'number', suffix: '%' },
  { key: 'profitMode', label: 'Cálculo del beneficio', type: 'select', choices: PROFIT_MODES },
  { key: 'defaultProfitPercent', label: 'Beneficio por defecto', type: 'number', suffix: '%' },
  { key: 'rounding', label: 'Redondeo del precio', type: 'select', choices: ROUNDINGS },
  { key: 'minimumPrice', label: 'Precio mínimo del pedido', type: 'number', suffix: '€' },
  { key: 'minimumPiecePrice', label: 'Precio mínimo por pieza (con IVA)', type: 'number', suffix: '€' },
  { key: 'overheadPerHour', label: 'Gastos fijos por hora de impresión', type: 'number', suffix: '€/h' },
  { key: 'defaultPrepMinutes', label: 'Preparación por defecto', type: 'number', suffix: 'min' },
  { key: 'defaultPostMinutes', label: 'Acabado por defecto', type: 'number', suffix: 'min' },
  { key: 'defaultDepositPercent', label: 'Señal que se pide por defecto', type: 'number', suffix: '%' },
  { key: 'changeoverMinutes', label: 'Cambio de placa (cola)', type: 'number', suffix: 'min' }
];

const docFields: Field[] = [
  { key: 'quoteValidityDays', label: 'Validez del presupuesto', type: 'number', suffix: 'días' },
  { key: 'quotePrefix', label: 'Prefijo de presupuestos' },
  { key: 'nextQuoteNumber', label: 'Siguiente nº de presupuesto', type: 'number' },
  { key: 'deliveryNotePrefix', label: 'Prefijo de albaranes' },
  { key: 'nextDeliveryNoteNumber', label: 'Siguiente nº de albarán', type: 'number' },
  { key: 'proformaPrefix', label: 'Prefijo de proformas' },
  { key: 'nextProformaNumber', label: 'Siguiente nº de proforma', type: 'number' },
  { key: 'paymentInstructions', label: 'Cómo pagar (Bizum, IBAN…)', type: 'textarea' },
  { key: 'documentFooter', label: 'Pie de los documentos', type: 'textarea' }
];

export function settingsView(): HTMLElement {
  const s = settings();
  const edit = (title: string, fields: Field[]) =>
    openForm({ title, fields, initial: s, onSave: async (v) => void (await save('settings', v, SETTINGS_ID)) });

  const row = (t: string, v: string) => h('div', { class: 'line' }, h('span', {}, t), h('span', {}, v));

  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas' }, '‹ Más'), h('h1', {}, 'Ajustes')),
    h('div', { class: 'card' },
      h('h3', {}, 'Estudio'),
      row('Nombre', s.studioName || '—'),
      row('Titular', s.ownerName || '—'),
      row('NIF', s.taxID || '—'),
      h('button', { class: 'btn block', type: 'button', onclick: () => edit('Datos del estudio', studioFields) }, 'Editar')
    ),
    h('div', { class: 'card' },
      h('h3', {}, 'Costes y precios'),
      row('Electricidad', `${s.electricityPrice} €/kWh`),
      row('IVA', `${s.vatPercent} %`),
      row('Preparación / acabado', `${s.prepRatePerHour} / ${s.postRatePerHour} €/h`),
      row('Fallos', `${s.failureBufferPercent} %`),
      row('Beneficio', `${s.defaultProfitPercent} % (${label(PROFIT_MODES, s.profitMode)})`),
      row('Redondeo', label(ROUNDINGS, s.rounding)),
      h('button', { class: 'btn block', type: 'button', onclick: () => edit('Costes y precios', costFields) }, 'Editar')
    ),
    h('div', { class: 'card' },
      h('h3', {}, 'Documentos'),
      row('Presupuestos', `${s.quotePrefix}-${s.nextQuoteNumber}`),
      row('Albaranes', `${s.deliveryNotePrefix}-${s.nextDeliveryNoteNumber}`),
      row('Proformas', `${s.proformaPrefix}-${s.nextProformaNumber}`),
      h('button', { class: 'btn block', type: 'button', onclick: () => edit('Documentos', docFields) }, 'Editar')
    )
  );
}

// ---------------------------------------------------------------------------------------------
// Importar la copia de datos de la app de iPhone
// ---------------------------------------------------------------------------------------------

export function importView(): HTMLElement {
  const box = h('div', {});
  let info: BackupInfo | null = null;

  const showPicker = () => {
    box.replaceChildren(
      h('div', { class: 'card' },
        h('p', {}, 'En el iPhone, abre la app Archivos › iCloud Drive › tu carpeta compartida y busca ',
          h('strong', {}, 'I3D-datos.json'), '. Manténlo pulsado › Compartir › guárdalo donde quieras, o elígelo desde aquí.'),
        h('p', { class: 'muted' }, 'También vale el archivo de «Exportar» de los Ajustes de I3D. Se puede importar más de una vez: lo que ya existe se actualiza, no se duplica.'),
        h('label', { class: 'btn primary block filebtn' }, 'Elegir archivo…',
          h('input', {
            type: 'file',
            accept: '.json,application/json',
            class: 'hidden',
            onchange: async (e: Event) => {
              const f = (e.target as HTMLInputElement).files?.[0];
              if (!f) return;
              try {
                info = parseBackup(await f.text());
                showChoices();
              } catch (err) {
                box.append(h('p', { class: 'error' }, err instanceof Error ? err.message : 'No se pudo leer el archivo.'));
              }
            }
          })
        )
      )
    );
  };

  const showChoices = () => {
    if (!info) return;
    const chosen = new Set(info.counts.map((c) => c.kind));
    let withSettings = info.hasSettings;
    const checks = info.counts.map((c) =>
      h('label', { class: 'field check' },
        h('input', { type: 'checkbox', checked: true, onchange: (e: Event) => ((e.target as HTMLInputElement).checked ? chosen.add(c.kind) : chosen.delete(c.kind)) }),
        h('span', {}, `${c.label} (${c.count})`))
    );
    if (info.hasSettings) {
      checks.push(
        h('label', { class: 'field check' },
          h('input', { type: 'checkbox', checked: true, onchange: (e: Event) => (withSettings = (e.target as HTMLInputElement).checked) }),
          h('span', {}, 'Ajustes del estudio (costes, prefijos, logo)'))
      );
    }
    const status = h('p', { class: 'muted' });
    const go = h('button', { class: 'btn primary block', type: 'button' }, 'Importar');
    go.addEventListener('click', async () => {
      if (!info) return;
      go.setAttribute('disabled', '');
      lock.busy = true;
      try {
        const r = await runImport(info, chosen, withSettings, (t) => (status.textContent = t));
        status.textContent = `Listo: ${r.docs} elementos importados, ${r.images} imágenes subidas` + (r.imageErrors ? `, ${r.imageErrors} imágenes no se pudieron subir (siguen en la app de iPhone).` : '.');
        status.className = 'ok';
      } catch (err) {
        status.textContent = `No se pudo importar: ${err instanceof Error ? err.message : 'error desconocido'}`;
        status.className = 'error';
        go.removeAttribute('disabled');
      } finally {
        lock.busy = false;
      }
    });
    box.replaceChildren(
      h('div', { class: 'card' },
        h('p', {}, info.studioName ? `Estudio de origen: ${info.studioName}` : 'Archivo de I3D'),
        ...checks,
        h('p', { class: 'muted' }, 'La llave de publicación en GitHub que guarda la app no se copia aquí.'),
        go,
        status
      )
    );
  };

  showPicker();
  return h('section', {}, h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas' }, '‹ Más'), h('h1', {}, 'Importar')), box);
}

export { SECTIONS };
