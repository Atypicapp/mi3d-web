import { settings } from '../data';
import { SETTINGS_ID } from '../models';
import { getGeneratorToken, getToken, isConfigured, republishAll, setGeneratorToken, setToken, siteURL, testConnection, webConfig } from '../publish';
import { save } from '../store';
import { h, lock } from '../ui';
import { generatorRepo, isGeneratorReady, refresh } from '../generador';
import { LIMIT, size, usage } from '../uso';

// Más › Web y publicación: dónde se publican los catálogos (el mismo repositorio que usa la app de iPhone).
export function webSettingsView(): HTMLElement {
  const s = settings() as unknown as Record<string, any>;
  const draft = { webOwner: String(s.webOwner ?? ''), webRepo: String(s.webRepo ?? ''), webDomain: String(s.webDomain ?? ''), webIntro: String(s.webIntro ?? ''), generatorURL: String(s.generatorURL ?? ''), generatorRepo: String(s.generatorRepo ?? '') };
  const msg = h('p', { class: 'muted' });
  const tokenInput = h('input', { type: 'password', placeholder: getToken() ? '•••••••• (guardada; escribe otra para cambiarla)' : 'Pega aquí la llave de GitHub', autocomplete: 'off' });

  const genInput = h('input', { type: 'password', placeholder: getGeneratorToken() ? '•••••••• (guardada; escribe otra para cambiarla)' : 'Pega aquí la llave', autocomplete: 'off' }) as HTMLInputElement;
  const genMsg = h('p', { class: 'muted' });
  const useMsg = h('p', { class: 'muted' }, 'Calculando…');
  void usage().then((u) => (useMsg.textContent = u ? `Archivos: ${size(u.archivos)} de 1 GB (${Math.round((u.archivos / LIMIT.archivos) * 100)} %). Datos: ${size(u.base)} de 500 MB (${Math.round((u.base / LIMIT.base) * 100)} %).` : 'No se ha podido consultar ahora.'));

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
    if (genInput.value.trim()) {
      await setGeneratorToken(genInput.value);
      genInput.value = '';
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

  const genBtn = h('button', { class: 'btn primary', type: 'button' }, 'Guardar y comprobar') as HTMLButtonElement;
  genBtn.addEventListener('click', async () => {
    genBtn.disabled = true;
    genMsg.textContent = 'Comprobando…';
    try {
      await persist();
      if (!isGeneratorReady()) throw new Error('Falta la llave o el repositorio.');
      if ((await refresh()) === 'sin conexión') throw new Error('No hay conexión con GitHub ahora mismo.');
      genMsg.textContent = `Todo bien: Mi3D puede leer ${generatorRepo()}.`;
    } catch (e) {
      genMsg.textContent = (e as Error).message;
    } finally {
      genBtn.disabled = false;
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
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Llave de GitHub (token)'), tokenInput,
        h('small', { class: 'muted' }, 'Se guarda solo en tu base de datos privada de Supabase. No se pone nunca en el código de la web.'))),
    h('div', { class: 'card' },
      url ? h('div', { class: 'line' }, h('span', {}, 'Web del estudio'), h('a', { href: url, target: '_blank', rel: 'noopener' }, url.replace(/^https:\/\//, ''))) : null,
      msg,
      h('div', { class: 'sheet-actions' }, saveBtn, testBtn),
      allBtn,
      h('a', { class: 'btn block', href: '#/mas/catalogos' }, 'Ir a los catálogos')),
    h('h3', {}, 'Generador de modelos'),
    h('div', { class: 'card form' },
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Llave para leer el generador'), genInput,
        h('small', { class: 'muted' }, 'Una llave de GitHub que solo pueda leer ese repositorio. Si la de publicar la web ya puede, no hace falta otra.')),
      field('Repositorio (opcional)', 'generatorRepo', `Vacío: ${generatorRepo() || 'usuario/manono-generador'}`),
      field('Web del generador (opcional)', 'generatorURL', 'Solo para abrirlo fuera de Mi3D.'),
      genMsg, genBtn),
    h('h3', {}, 'Espacio en Supabase'),
    h('div', { class: 'card' }, useMsg, h('p', { class: 'explain' }, 'El generador no ocupa nada aquí. Cuentan las fotos y los archivos que guardas en los pedidos.'))
  );
}
