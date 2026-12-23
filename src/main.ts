import { catalogEditorView, catalogsView } from './views/catalogs';
import { promoEditorView, promosView } from './views/promos';
import { webSettingsView } from './views/web';
import { generatorView } from './views/generador';
import { listenGenerator } from './generador';
import './temas.css';
import './style.css';
import { applyLook } from './apariencia';
import { registerSW } from 'virtual:pwa-register';
import { icon } from './icons';
import { MORE_GROUPS } from './nav';
import { getSyncState, isLoaded, markOpened, onChange, pendingCount, start } from './store';
import { toast } from './toast';
import { supabase } from './supabase';
import { h, lock } from './ui';
import { clientView, clientsView, duplicatesView } from './views/clients';
import { dashboardView } from './views/dashboard';
import { docView } from './views/docs';
import { expensesView, summaryView } from './views/finance';
import { filamentsView, printersView, suppliesView } from './views/inventory';
import { settings } from './data';
import { messagesView } from './views/messages';
import { studiosView } from './views/studios';
import { postEditorView, postsView } from './views/social';
import { applyStudioColor, currentStudioEntry, hasSeveralStudios, loadStudios } from './studios';
import { jobEditorView, jobsView } from './views/jobs';
import { loginView } from './views/login';
import { importView, moreView, settingsView } from './views/more';
import { orderEditorView, ordersView } from './views/orders';
import { productEditorView, productsView } from './views/products';
import { customEditorView } from './views/custom';
import { catalogPdfView } from './views/catalogpdf';
import { quickOrderView } from './views/quickorder';
import { queueView } from './views/queue';
import { planView } from './views/plan';
import { paletteEditorView, palettesView } from './views/palettes';
import { collectionsView } from './views/collections';

const app = document.getElementById('app')!;
applyLook();
listenGenerator();

const tabs = [
  { id: 'inicio', label: 'Inicio' },
  { id: 'pedidos', label: 'Pedidos' },
  { id: 'calcular', label: 'Calcular' },
  { id: 'inventario', label: 'Inventario' },
  { id: 'mas', label: 'Más' }
];

/** Tipo de dispositivo según ancho y puntero (no solo el ancho): móvil ≤767, tablet 768–1180, escritorio ≥1181. */
function setDevice(): void {
  const w = window.innerWidth;
  const touch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  const root = document.documentElement;
  root.dataset.layout = w <= 767 ? 'mobile' : w <= 1180 ? 'tablet' : 'desktop';
  root.dataset.input = touch ? 'touch' : 'mouse';
  root.dataset.orientation = window.innerHeight >= w ? 'portrait' : 'landscape';
}
setDevice();
window.addEventListener('resize', setDevice);
window.addEventListener('orientationchange', setDevice);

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
      if (sub === 'mensaje') return quickOrderView();
      if (sub && third) return docView(sub, third);
      return sub ? orderEditorView(sub) : ordersView();
    case 'calcular':
      return sub ? jobEditorView(sub) : jobsView();
    case 'inventario':
      if (sub === 'personalizar' && third) return customEditorView(third);
      if (sub === 'productos' && third) return productEditorView(third);
      if (sub === 'productos') return h('div', {}, segmented('productos'), productsView());
      if (sub === 'suministros') return h('div', {}, segmented('suministros'), suppliesView());
      return h('div', {}, segmented('filamentos'), filamentsView());
    case 'mas':
      if (sub === 'clientes') return third === 'duplicados' ? duplicatesView() : third ? clientView(third) : clientsView();
      if (sub === 'mensajes') return messagesView();
      if (sub === 'publicaciones') return third ? postEditorView(third) : postsView();
      if (sub === 'estudios') return studiosView();
      if (sub === 'cobros') return collectionsView();
      if (sub === 'cola') return queueView();
      if (sub === 'plan') return planView();
      if (sub === 'paletas') return third ? paletteEditorView(third) : palettesView();
      if (sub === 'gastos') return expensesView();
      if (sub === 'resumen') return summaryView();
      if (sub === 'impresoras') return printersView();
      if (sub === 'ofertas') return third ? promoEditorView(third) : promosView();
      if (sub === 'catalogo-pdf' && third) return catalogPdfView(third);
      if (sub === 'catalogos') return third ? catalogEditorView(third) : catalogsView();
      if (sub === 'generador') return generatorView(third);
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
  markOpened(); // lo que se dibuja ahora es de lo que partirá cualquier cambio

  const here = location.hash || '#/inicio';
  const tabLink = (t: { id: string; label: string }, n: number) => {
    const icn = h('span', { class: 'tab-icon' });
    icn.innerHTML = icon(t.id, 24);
    return h('a', { href: `#/${t.id}`, class: t.id === tab ? 'tab active' : 'tab', title: `${t.label} (Alt+${n})`, ...(t.id === tab ? { 'aria-current': 'page' } : {}) }, icn, h('span', {}, t.label));
  };
  const nav = h(
    'nav',
    { class: 'tabbar', 'aria-label': 'Navegación principal' },
    h('div', { class: 'nav-brand' }, h('img', { src: './icons/icon-192.png', alt: '', width: 36, height: 36 }), h('strong', {}, 'Mi3D'), hasSeveralStudios() ? h('a', { class: 'nav-studio', href: '#/mas/estudios', title: 'Cambiar de estudio' }, h('i', { style: `background:${currentStudioEntry().colorHex}` }), currentStudioEntry().name) : null),
    h('div', { class: 'nav-main' }, ...tabs.map((t, i) => tabLink(t, i + 1))),
    h('div', { class: 'nav-more' },
      ...MORE_GROUPS.flatMap((g) => {
        const links = g.links.filter((l) => l.side !== false);
        return [
          h('p', { class: 'nav-group' }, g.title),
          ...links.map((l) => {
            const icn = h('span', { class: 'tab-icon' });
            icn.innerHTML = icon(l.icon, 18);
            return h('a', { href: l.href, class: here.startsWith(l.href) ? 'nav-link active' : 'nav-link' }, icn, h('span', {}, l.title));
          })
        ];
      })
    )
  );
  const scroll = navigated ? 0 : window.scrollY;
  const loading = !isLoaded() && !(tab === 'mas' && !sub);
  app.replaceChildren(h('div', { class: 'shell' }, h('main', { class: 'page', id: 'main' }, loading ? loadingView() : view(tab, sub, third))), nav, syncPill());
  tidyEditor();
  window.scrollTo(0, scroll);
  updateSync(false);
}

/** En el móvil, arriba solo quedan volver y Guardar; Duplicar y Borrar pasan al final de la ficha. */
function tidyEditor(): void {
  if (window.innerWidth >= 768) return;
  const actions = document.querySelector('[data-editor] > .page-head .head-actions');
  const extra = [...(actions?.querySelectorAll('.btn:not(.primary)') ?? [])];
  if (!extra.length || !actions?.querySelector('.primary')) return;
  document.querySelector('[data-editor]')!.append(h('div', { class: 'editor-more' }, ...extra));
}

/** Esqueleto mientras se cargan los datos locales. */
function loadingView(): HTMLElement {
  return h('section', { class: 'skeleton', 'aria-busy': 'true', 'aria-label': 'Cargando' }, h('div', { class: 'sk sk-title' }), h('div', { class: 'sk sk-card' }), h('div', { class: 'sk sk-card' }), h('div', { class: 'sk sk-card' }));
}

// Estado de sincronización: visible siempre en el menú lateral; en móvil y tablet solo cuando hay algo que contar.
let lastPending = 0;
function syncPill(): HTMLElement {
  return h('a', { class: 'sync', href: '#/mas', role: 'status', 'aria-live': 'polite' }, h('i', {}), h('span', {}));
}
function updateSync(announce = true): void {
  const pill = document.querySelector('.sync');
  if (!pill) return;
  const state = getSyncState();
  const pending = pendingCount();
  const text = state === 'error' ? 'Hay cambios sin guardar: ver' : state === 'sin conexión' ? `Sin conexión${pending ? ` · ${pending} sin enviar` : ''}` : state === 'sincronizando' || pending > 0 ? `Sincronizando${pending ? ` (${pending})` : ''}…` : 'Sincronizado';
  pill.setAttribute('data-state', state === 'error' ? 'error' : state === 'sin conexión' ? 'offline' : state === 'sincronizando' || pending > 0 ? 'busy' : 'ok');
  pill.querySelector('span')!.textContent = text;
  if (announce && lastPending > 0 && pending === 0 && state === 'ok') toast('Cambios guardados y sincronizados');
  lastPending = pending;
}

async function boot() {
  const { data } = await supabase.auth.getSession();
  signedIn = !!data.session;
  email = data.session?.user.email ?? '';
  render(true);
  if (signedIn) {
    applyStudioColor(currentStudioEntry().colorHex);
    void start()
      .then(() => loadStudios())
      .then(() => {
        applyStudioColor(settings().tintHex || currentStudioEntry().colorHex);
        render(true);
      });
  }
}

window.addEventListener('hashchange', () => render());
onChange(() => {
  updateSync();
  render();
});
window.addEventListener('online', () => updateSync());
window.addEventListener('offline', () => updateSync());

// Errores inesperados: aviso visible en lugar de fallar en silencio.
window.addEventListener('unhandledrejection', (e) => toast(`Algo ha fallado: ${(e.reason as Error)?.message ?? 'error desconocido'}`, 'error'));

// Teclado: Alt+1…5 cambia de sección y «/» salta al buscador.
document.addEventListener('keydown', (e) => {
  const el = e.target as HTMLElement;
  const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) || el.isContentEditable;
  if (e.altKey && /^[1-5]$/.test(e.key) && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    location.hash = `#/${tabs[Number(e.key) - 1].id}`;
  } else if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
    const search = document.querySelector<HTMLInputElement>('.search');
    if (search) {
      e.preventDefault();
      search.focus();
    }
  }
});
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
