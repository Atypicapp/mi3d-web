import './style.css';
import { onChange, start } from './store';
import { supabase } from './supabase';
import { h } from './ui';
import { calculatorView } from './views/calculator';
import { dashboardView } from './views/dashboard';
import { filamentsView } from './views/filaments';
import { loginView } from './views/login';
import { printersView } from './views/printers';
import { settingsView } from './views/settings';

const app = document.getElementById('app')!;

const tabs = [
  { id: 'inicio', label: 'Inicio', icon: '🏠' },
  { id: 'filamentos', label: 'Filamentos', icon: '🧵' },
  { id: 'impresoras', label: 'Impresoras', icon: '🖨️' },
  { id: 'calculadora', label: 'Calculadora', icon: '🧮' },
  { id: 'ajustes', label: 'Ajustes', icon: '⚙️' }
];

let email = '';
let signedIn = false;

const current = (): string => {
  const id = location.hash.replace('#/', '');
  return tabs.some((t) => t.id === id) ? id : 'inicio';
};

function render() {
  if (!signedIn) {
    app.replaceChildren(loginView(() => void boot()));
    return;
  }

  // No se vuelve a pintar mientras hay un formulario abierto (para no perder lo escrito).
  if (document.querySelector('.overlay')) return;
  // Ni mientras se escribe en la calculadora.
  const active = document.activeElement;
  if (active && active.tagName === 'INPUT' && current() === 'calculadora') return;

  const id = current();
  const view =
    id === 'filamentos'
      ? filamentsView()
      : id === 'impresoras'
        ? printersView()
        : id === 'calculadora'
          ? calculatorView()
          : id === 'ajustes'
            ? settingsView(email, () => {
                signedIn = false;
                render();
              })
            : dashboardView();

  const nav = h(
    'nav',
    { class: 'tabbar' },
    ...tabs.map((t) =>
      h(
        'a',
        { href: `#/${t.id}`, class: t.id === id ? 'tab active' : 'tab' },
        h('span', { class: 'tab-icon' }, t.icon),
        h('span', {}, t.label)
      )
    )
  );

  app.replaceChildren(h('main', { class: 'page' }, view), nav);
}

async function boot() {
  const { data } = await supabase.auth.getSession();
  signedIn = !!data.session;
  email = data.session?.user.email ?? '';
  render();
  if (signedIn) void start();
}

window.addEventListener('hashchange', render);
onChange(render);
supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT') {
    signedIn = false;
    render();
  }
});

void boot();
