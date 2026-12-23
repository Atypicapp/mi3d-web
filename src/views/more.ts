import { settings } from '../data';
import { SECTIONS, parseBackup, runImport, type BackupInfo } from '../importer';
import { PROFIT_MODES, ROUNDINGS, SETTINGS_ID, label } from '../models';
import { currentStudioEntry, wipeLocalStudios } from '../studios';
import { clearLocal, discardRejected, flush, getSyncState, pendingCount, pull, rejected, retryRejected, save } from '../store';
import { supabase } from '../supabase';
import { iconEl } from '../icons';
import { MORE_GROUPS, type NavLink } from '../nav';
import { h, lock, openForm, type Field } from '../ui';
import { look, setLook, type Look } from '../apariencia';

// ---------------------------------------------------------------------------------------------
// Menú «Más»
// ---------------------------------------------------------------------------------------------

export function moreView(email: string, onLogout: () => void): HTMLElement {
  const pending = pendingCount();
  const link = (l: NavLink) =>
    h('a', { class: 'row', href: l.href }, h('span', { class: 'swatch printer' }, iconEl(l.icon, 20)), h('span', { class: 'row-main' }, h('strong', {}, l.title), h('small', {}, l.sub)), h('span', { class: 'row-side' }, '›'));

  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('h1', {}, 'Más')),
    ...rejected().map((r) =>
      h('div', { class: 'notice' },
        h('strong', {}, `No se ha podido guardar: ${String(r.data.title || r.data.name || r.kind)}`),
        h('p', {}, `La base de datos no lo ha aceptado (${r.error}). El cambio sigue en este dispositivo.`),
        h('button', { class: 'btn small', type: 'button', onclick: () => void retryRejected() }, 'Reintentar'),
        h('button', { class: 'btn small danger', type: 'button', onclick: () => { if (confirm('Se perderá este cambio y se recuperará lo último guardado. ¿Seguir?')) void discardRejected(r.id); } }, 'Descartar'))),
    ...MORE_GROUPS.flatMap((g) => [h('h3', {}, g.title), h('div', { class: 'list' }, ...g.links.map(link))]),
    h('h3', {}, 'Cuenta'),
    h('div', { class: 'card' },
      h('div', { class: 'line' }, h('span', {}, 'Sesión'), h('span', {}, email)),
      h('div', { class: 'line' }, h('span', {}, 'Sincronización'), h('span', {}, getSyncState())),
      h('div', { class: 'line' }, h('span', {}, 'Cambios sin enviar'), h('span', {}, String(pending))),
      h('button', { class: 'btn block', type: 'button', onclick: () => void pull().then(flush) }, 'Sincronizar ahora'),
      h('button', {
        class: 'btn danger block',
        type: 'button',
        onclick: async () => {
          if (pending > 0 && !confirm(`Hay ${pending} cambios sin enviar que se perderán. ¿Cerrar sesión igualmente?`)) return;
          await supabase.auth.signOut();
          await clearLocal();
          wipeLocalStudios();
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

/** Estilo, tema y barra: solo para este dispositivo. */
function lookCard(): HTMLElement {
  const a = look();
  const style = (value: Look['estilo'], name: string, text: string) =>
    h('label', { class: 'look' },
      h('input', { type: 'radio', name: 'estilo', value, checked: a.estilo === value, onchange: () => setLook({ estilo: value }) }),
      h('span', { class: `look-prev ${value}`, 'aria-hidden': 'true' }, h('i', {}), h('i', {}), h('b', {})),
      h('span', {}, name, h('small', {}, text)));
  const themes: [Look['tema'], string][] = [['claro', 'Claro'], ['oscuro', 'Oscuro'], ['auto', 'Automático']];
  const seg = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Tema' },
    ...themes.map(([value, name]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(a.tema === value), onclick: (e: Event) => {
      setLook({ tema: value });
      seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b === e.currentTarget)));
    } }, name)));
  return h('div', { class: 'card' },
    h('h3', {}, 'Apariencia'),
    h('div', { class: 'looks', role: 'radiogroup', 'aria-label': 'Estilo' }, style('cristal', 'Liquid Glass', 'Translúcido'), style('normal', 'Normal', 'Limpio y ligero')),
    seg,
    h('label', { class: 'line' },
      h('span', {}, 'Contraer barra de navegación al desplazarse', h('small', {}, 'En móvil y tablet: se encoge al bajar y vuelve al subir')),
      h('input', { type: 'checkbox', class: 'switch', checked: a.contraer, onchange: (e: Event) => setLook({ contraer: (e.target as HTMLInputElement).checked }) })),
    h('p', { class: 'explain' }, 'Solo cambia en este dispositivo: así cada uno lo tiene a su gusto.'));
}

export function settingsView(): HTMLElement {
  const s = settings();
  const edit = (title: string, fields: Field[]) =>
    openForm({ title, fields, initial: s, onSave: async (v) => void (await save('settings', v, SETTINGS_ID)) });

  const row = (t: string, v: string) => h('div', { class: 'line' }, h('span', {}, t), h('span', {}, v));

  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas' }, '‹ Más'), h('h1', {}, 'Ajustes')),
    lookCard(),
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
        h('p', {}, h('strong', {}, `Se importará en el estudio «${currentStudioEntry().name}».`), ' Si es otro, cámbialo antes en Más › Estudios.'),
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
