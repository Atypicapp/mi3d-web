import { supabase } from '../supabase';
import { h } from '../ui';

export function loginView(onDone: () => void): HTMLElement {
  const error = h('p', { class: 'error', role: 'alert' });
  const email = h('input', { type: 'email', autocomplete: 'username', placeholder: 'correo@ejemplo.com', required: true });
  const pass = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Contraseña', required: true });
  const button = h('button', { class: 'btn primary block', type: 'submit' }, 'Entrar');

  const form = h(
    'form',
    {
      class: 'login-card',
      onsubmit: async (e: Event) => {
        e.preventDefault();
        error.textContent = '';
        button.setAttribute('disabled', '');
        const { error: err } = await supabase.auth.signInWithPassword({
          email: email.value.trim(),
          password: pass.value
        });
        button.removeAttribute('disabled');
        if (err) {
          error.textContent = err.message.toLowerCase().includes('invalid')
            ? 'Correo o contraseña incorrectos.'
            : 'No se ha podido entrar. Comprueba la conexión e inténtalo de nuevo.';
          return;
        }
        onDone();
      }
    },
    h('img', { src: `${import.meta.env.BASE_URL}icons/logo-192.png`, alt: 'Mi3D', class: 'login-icon' }),
    h('h1', {}, 'Mi3D'),
    email,
    pass,
    error,
    button
  );

  return h('main', { class: 'login' }, form);
}
