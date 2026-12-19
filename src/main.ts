import './style.css';
import { onChange, start } from './store';
import { supabase } from './supabase';
import { h, lock } from './ui';
import { dashboardView } from './views/dashboard';
import { clientsView, filamentsView, printersView, suppliesView } from './views/inventory';
import { jobEditorView, jobsView } from './views/jobs';
import { loginView } from './views/login';
import { importView, moreView, settingsView } from './views/more';

const app = document.getElementById('app')!;

const tabs = [
  { id: 'inicio', label: 'Inicio', icon: '🏠' },
  { id: 'calcular', label: 'Calcular', icon: '🧮' },
  { id: 'filamentos', label: 'Filamentos', icon: '🧵' },
  { id: 'clientes', label: 'Clientes', icon: '👥' },
  { id: 'mas', label: 'Más', icon: '⋯' }
];

let email = '';
let signedIn = false;

function route(): { tab: string; sub: string } {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const tab = tabs.some((t) => t.id === parts[0]) ? parts[0] : 'inicio';
  return { tab, sub: parts[1] ?? '' };
}

function view(tab: string, sub: string): HTMLElement {
  switch (tab) {
    case 'calcular':
      return sub ? jobEditorView(sub) : jobsView();
    case 'filamentos':
      return filamentsView();
    case 'clientes':
      return clientsView();
    case 'mas':
      if (sub === 'impresoras') return printersView();
      if (sub === 'suministros') return suppliesView();
      if (sub === 'ajustes') return settingsView();
      if (sub === 'importar') return importView();
      return moreView(email, () => {
        signedIn = false;
        render(true);
      });
    default:
      return dashboardView();
  }
}

let lastKey = '';

/** `force`: dibujar aunque haya algo abierto (cambio de pantalla hecho por la persona). */
function render(force = false) {
  if (!signedIn) {
    app.replaceChildren(loginView(() => void boot()));
    return;
  }
  const { tab, sub } = route();
  const key = `${tab}/${sub}`;
  const navigated = key !== lastKey;

  if (!force && !navigated) {
    // Los avisos de sincronización no deben borrar lo que se está escribiendo.
    if (lock.busy || document.querySelector('.overlay')) return;
    const active = document.activeElement;
    if (active && ['INPUT', 'SELECT', 'TEXTAREA'].includes(active.tagName) && document.querySelector('.page')?.contains(active)) return;
    // El editor de cálculos guarda su propio estado: no se redibuja por avisos de sincronización.
    if (tab === 'calcular' && sub && document.querySelector('[data-editor]')) return;
  }
  lastKey = key;

  const nav = h(
    'nav',
    { class: 'tabbar' },
    ...tabs.map((t) =>
      h('a', { href: `#/${t.id}`, class: t.id === tab ? 'tab active' : 'tab' }, h('span', { class: 'tab-icon' }, t.icon), h('span', {}, t.label))
    )
  );
  const scroll = navigated ? 0 : window.scrollY;
  app.replaceChildren(h('main', { class: 'page' }, view(tab, sub)), nav);
  window.scrollTo(0, scroll);
}

async function boot() {
  const { data } = await supabase.auth.getSession();
  signedIn = !!data.session;
  email = data.session?.user.email ?? '';
  render(true);
  if (signedIn) void start();
}

window.addEventListener('hashchange', () => render());
onChange(() => render());
supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') {
    signedIn = false;
    render(true);
  }
});

void boot();
