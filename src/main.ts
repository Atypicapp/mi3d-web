import { catalogEditorView, catalogsView } from './views/catalogs';
import { promoEditorView, promosView } from './views/promos';
import { webSettingsView } from './views/web';
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { onChange, start } from './store';
import { supabase } from './supabase';
import { h, lock } from './ui';
import { dashboardView } from './views/dashboard';
import { docView } from './views/docs';
import { expensesView, summaryView } from './views/finance';
import { clientsView, filamentsView, printersView, suppliesView } from './views/inventory';
import { jobEditorView, jobsView } from './views/jobs';
import { loginView } from './views/login';
import { importView, moreView, settingsView } from './views/more';
import { orderEditorView, ordersView } from './views/orders';
import { productEditorView, productsView } from './views/products';
import { queueView } from './views/queue';

const app = document.getElementById('app')!;

const svg = (inner: string): string =>
  `<svg class="ico" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${inner}</svg>`;

const tabs = [
  { id: 'inicio', label: 'Inicio', icon: svg('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5a1 1 0 0 0 1 1H10v-5.5h4v5.5h3.5a1 1 0 0 0 1-1V10"/>') },
  { id: 'pedidos', label: 'Pedidos', icon: svg('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9.5 8h5M9.5 12h5"/>') },
  { id: 'calcular', label: 'Calcular', icon: svg('<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="M8.5 7h7"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>') },
  { id: 'inventario', label: 'Inventario', icon: svg('<path d="m3.5 7.5 8.5-4.5 8.5 4.5v9L12 21l-8.5-4.5z"/><path d="m3.5 7.5 8.5 4.5 8.5-4.5M12 12v9"/>') },
  { id: 'mas', label: 'Más', icon: svg('<circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/>') }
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
      if (sub === 'cola') return queueView();
      if (sub === 'gastos') return expensesView();
      if (sub === 'resumen') return summaryView();
      if (sub === 'impresoras') return printersView();
      if (sub === 'ofertas') return third ? promoEditorView(third) : promosView();
      if (sub === 'catalogos') return third ? catalogEditorView(third) : catalogsView();
      if (sub === 'web') return webSettingsView();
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
    ...tabs.map((t) => {
      const icon = h('span', { class: 'tab-icon' });
      icon.innerHTML = t.icon;
      return h('a', { href: `#/${t.id}`, class: t.id === tab ? 'tab active' : 'tab' }, icon, h('span', {}, t.label));
    })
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

// Cada vez que se abre la app se comprueba si hay una versión nueva y, si la hay, se recarga sola.
const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    void updateSW(true);
  },
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => void reg.update().catch(() => undefined);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
    setInterval(check, 30 * 60 * 1000);
  }
});

void boot();
