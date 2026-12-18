import { clearLocal, get, getSyncState, pendingCount, pull, save } from '../store';
import { supabase } from '../supabase';
import { h, openForm, type Field } from '../ui';
import { DEFAULT_SETTINGS, SETTINGS_ID, type Settings } from '../types';

const fields: Field[] = [
  { key: 'electricityEurKwh', label: 'Precio de la electricidad', type: 'number', suffix: '€/kWh' },
  { key: 'laborEurH', label: 'Mano de obra', type: 'number', suffix: '€/h' },
  { key: 'failurePct', label: 'Margen por fallos', type: 'number', suffix: '%' },
  { key: 'tiers', label: 'Niveles de margen (separados por comas)' }
];

export function settingsView(email: string, onLogout: () => void): HTMLElement {
  const s: Settings = { ...DEFAULT_SETTINGS, ...(get<Settings>(SETTINGS_ID)?.data ?? {}) };
  const pending = pendingCount();

  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('h1', {}, 'Ajustes')),
    h(
      'div',
      { class: 'card' },
      h('div', { class: 'line' }, h('span', {}, 'Electricidad'), h('span', {}, `${s.electricityEurKwh} €/kWh`)),
      h('div', { class: 'line' }, h('span', {}, 'Mano de obra'), h('span', {}, `${s.laborEurH} €/h`)),
      h('div', { class: 'line' }, h('span', {}, 'Fallos'), h('span', {}, `${s.failurePct} %`)),
      h('div', { class: 'line' }, h('span', {}, 'Niveles'), h('span', {}, `${s.tiers} %`)),
      h(
        'button',
        {
          class: 'btn primary block',
          type: 'button',
          onclick: () =>
            openForm({
              title: 'Ajustes de costes',
              fields,
              initial: s,
              onSave: async (v) => void (await save('settings', v, SETTINGS_ID))
            })
        },
        'Editar'
      )
    ),
    h(
      'div',
      { class: 'card' },
      h('div', { class: 'line' }, h('span', {}, 'Sesión'), h('span', {}, email)),
      h('div', { class: 'line' }, h('span', {}, 'Sincronización'), h('span', {}, getSyncState())),
      h('div', { class: 'line' }, h('span', {}, 'Cambios sin enviar'), h('span', {}, String(pending))),
      h('button', { class: 'btn block', type: 'button', onclick: () => void pull() }, 'Sincronizar ahora'),
      h(
        'button',
        {
          class: 'btn danger block',
          type: 'button',
          onclick: async () => {
            if (pending > 0 && !confirm(`Hay ${pending} cambios sin enviar que se perderán. ¿Cerrar sesión igualmente?`)) return;
            await supabase.auth.signOut();
            clearLocal();
            onLogout();
          }
        },
        'Cerrar sesión'
      )
    ),
    h('p', { class: 'foot' }, 'Mi3D · versión web 0.1.0')
  );
}
