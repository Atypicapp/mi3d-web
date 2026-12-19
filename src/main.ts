import './style.css';
import { onChange, start } from './store';
import { supabase } from './supabase';
import { h, lock } from './ui';
import { dashboardView } from './views/dashboard';
import { docView } from './views/docs';
import { clientsView, filamentsView, printersView, suppliesView } from './views/inventory';
import { jobEditorView, jobsView } from './views/jobs';
import { loginView } from './views/login';
import { importView, moreView, settingsView } from './views/more';
import { orderEditorView, ordersView } from './views/orders';
import { productEditorView, productsView } from './views/products';

const app = document.getElementById('app')!;

const tabs = [
  { id: 'inicio', label: 'Inicio', icon: '🏠' },
  { id: 'pedidos', label: 'Pedidos', icon: '🧾' },
  { id: 'calcular', label: 'Calcular', icon: '🧮' },
  { id: 'inventario', label: 'Inventario', icon: '🧵' },
  { id: 'mas', label: 'Más', icon: '⋯' }
];

let email = '';
let signedIn = false;

function route(): { tab: string; sub: string; third: string } {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const tab = tabs.some((t) => t.id === parts[0]) ? parts[0] : 'inicio';
  return { tab, sub: parts[1] ?? '', third: parts[2] ?? '' };
}

const segmented = (active: string): HTMLElement =>
  h(
    'div',
    { class: 'chips' },
    ...[
      ['filamentos', 'Filamentos'],
      ['productos', 'Productos'],
      ['suministros', 'Suministros']
    ].map(([id, text]) => h('a', { class: id === active ? 'chip active' : 'chip', href: `#/inventario/${id}` }, text))
  );

function view(tab: string, sub: string, third: string): HTMLElement {
  switch (tab) {
    case 'pedidos':
      if (sub && third) return docView(sub, third);
      return sub ? orderEditorView(sub) : ordersView();
    case 'calcular':
      return sub ? jobEditorView(sub) : jobsView();
    case 'inventario':
      if (sub === 'productos' && third) return productEditorView(third);
      if (sub === 'productos') return h('div', {}, segmented('productos'), productsView());
      if (sub === 'suministros') return h('div', {}, segmented('suministros'), suppliesView());
      return h('div', {}, segmented('filamentos'), filamentsView());
    case 'mas':
      if (sub === 'clientes') return clientsView();
      if (sub === 'impresoras') return printersView();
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
  const { tab, sub, third } = route();
  const key = `${tab}/${sub}/${third}`;
  const navigated = key !== lastKey;

  if (!force && !navigated) {
    // Los avisos de sincronización no deben borrar lo que se está escribiendo.
    if (lock.busy || document.querySelector('.overlay')) return;
    const active = document.activeElement;
    if (active && ['INPUT', 'SELECT', 'TEXTAREA'].includes(active.tagName) && document.querySelector('.page')?.contains(active)) return;
    // Los editores guardan su propio estado: no se redibujan por avisos de sincronización.
    if (sub && document.querySelector('[data-editor]')) return;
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
  app.replaceChildren(h('main', { class: 'page' }, view(tab, sub, third)), nav);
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
