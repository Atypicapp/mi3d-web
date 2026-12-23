import { settings } from '../data';
import { SETTINGS_ID } from '../models';
import { getToken, isConfigured, republishAll, setToken, siteURL, testConnection, webConfig } from '../publish';
import { save } from '../store';
import { h, lock } from '../ui';

// Más › Web y publicación: dónde se publican los catálogos (el mismo repositorio que usa la app de iPhone).
export function webSettingsView(): HTMLElement {
  const s = settings() as unknown as Record<string, any>;
  const draft = { webOwner: String(s.webOwner ?? ''), webRepo: String(s.webRepo ?? ''), webDomain: String(s.webDomain ?? ''), webIntro: String(s.webIntro ?? ''), generatorURL: String(s.generatorURL ?? '') };
  const msg = h('p', { class: 'muted' });
  const tokenInput = h('input', { type: 'password', placeholder: getToken() ? '•••••••• (guardada; escribe otra para cambiarla)' : 'Pega aquí la llave de GitHub', autocomplete: 'off' });

  const field = (label: string, key: keyof typeof draft, hint?: string, area = false): HTMLElement => {
    const input = area ? h('textarea', { rows: 3 }) : h('input', { type: 'text', autocapitalize: 'none', autocorrect: 'off' });
    input.value = draft[key];
    input.addEventListener('input', () => (draft[key] = input.value));
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input, hint ? h('small', { class: 'muted' }, hint) : null);
  };

  const persist = async () => {
    await save('settings', { ...settings(), ...draft }, SETTINGS_ID, true);
    const t = (tokenInput as HTMLInputElement).value.trim();
    if (t) {
      await setToken(t);
      (tokenInput as HTMLInputElement).value = '';
    }
  };

  const saveBtn = h('button', { class: 'btn primary', type: 'button' }, 'Guardar') as HTMLButtonElement;
  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    try {
      await persist();
      msg.textContent = 'Guardado.';
    } finally {
      saveBtn.disabled = false;
    }
  });
  const testBtn = h('button', { class: 'btn', type: 'button' }, 'Probar conexión') as HTMLButtonElement;
  testBtn.addEventListener('click', async () => {
    testBtn.disabled = true;
    msg.textContent = 'Comprobando…';
    try {
      await persist();
      await testConnection(webConfig());
      msg.textContent = 'Conexión correcta: la llave puede publicar en ese repositorio ✓';
    } catch (e) {
      msg.textContent = (e as Error).message;
    } finally {
      testBtn.disabled = false;
    }
  });
  const allBtn = h('button', { class: 'btn', type: 'button' }, 'Actualizar toda la web') as HTMLButtonElement;
  allBtn.addEventListener('click', async () => {
    if (!confirm('Se volverán a subir todos los catálogos publicados y la portada. ¿Seguir?')) return;
    lock.busy = true;
    allBtn.disabled = true;
    try {
      await persist();
      if (!isConfigured()) throw new Error('Falta el usuario, el repositorio o la llave.');
      const n = await republishAll((t) => (msg.textContent = t));
      msg.textContent = `Listo: ${n} catálogos y la portada actualizados.`;
    } catch (e) {
      msg.textContent = (e as Error).message;
    } finally {
      lock.busy = false;
      allBtn.disabled = false;
    }
  });

  const url = siteURL();
  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas' }, '‹ Más'), h('h1', {}, 'Web y publicación')),
    h('div', { class: 'card form' },
      field('Usuario u organización de GitHub', 'webOwner', 'Por ejemplo: manonoestudio'),
      field('Repositorio', 'webRepo', 'Por ejemplo: manonoestudio.github.io'),
      field('Dominio propio (opcional)', 'webDomain', 'Déjalo vacío para usar la dirección de GitHub.'),
      field('Texto de la portada', 'webIntro', undefined, true),
      field('Dirección del generador OpenSCAD', 'generatorURL', 'Por ejemplo: manono-generador.pages.dev. Se usa en el botón «Generar archivos» de los pedidos.'),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Llave de GitHub (token)'), tokenInput,
        h('small', { class: 'muted' }, 'Se guarda solo en tu base de datos privada de Supabase. No se pone nunca en el código de la web.'))),
    h('div', { class: 'card' },
      url ? h('div', { class: 'line' }, h('span', {}, 'Web del estudio'), h('a', { href: url, target: '_blank', rel: 'noopener' }, url.replace(/^https:\/\//, ''))) : null,
      msg,
      h('div', { class: 'sheet-actions' }, saveBtn, testBtn),
      allBtn,
      h('a', { class: 'btn block', href: '#/mas/catalogos' }, 'Ir a los catálogos'))
  );
}
