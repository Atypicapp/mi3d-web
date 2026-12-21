import { settings } from '../data';
import { newClient } from '../models';
import { saveOrder } from '../orderops';
import { itemTotal } from '../sales';
import { draftToOrder, findClient, parseOrder, repriceItems, type OrderDraft } from '../quickorder';
import { isLoaded, save } from '../store';
import { eur, h, toNum } from '../ui';

/** Pedido desde un mensaje: pega el texto de WhatsApp, Instagram o correo y se prepara el pedido. */
export function quickOrderView(): HTMLElement {
  if (!isLoaded()) return h('section', {}, h('p', { class: 'empty' }, 'Cargando…'));
  const s = settings();
  const state: { draft: OrderDraft | null } = { draft: null };
  const msg = h('p', { class: 'muted' });
  const area = h('textarea', { rows: 8, placeholder: 'Pega aquí el mensaje del cliente…' }) as HTMLTextAreaElement;
  const out = h('div', { class: 'stack' });

  const paintDraft = () => {
    const d = state.draft;
    if (!d) { out.replaceChildren(); return; }
    const existing = findClient(d);
    const total = d.lines.reduce((a, i) => a + itemTotal(i), 0);
    const field = (label: string, get: () => string, set: (v: string) => void): HTMLElement =>
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), h('input', { type: 'text', value: get(), oninput: (e: Event) => set((e.target as HTMLInputElement).value) }));
    const totalLine = h('div', { class: 'line' }, h('span', {}, 'Total sin IVA aproximado'), h('strong', {}, eur(total)));
    const refresh = () => { repriceItems(d.lines, s.vatPercent > 0, s.vatPercent); totalLine.lastElementChild!.textContent = eur(d.lines.reduce((a, i) => a + itemTotal(i), 0)); };
    out.replaceChildren(
      h('p', { class: 'muted' }, d.exact ? 'Es una hoja de pedido de un catálogo: se ha leído tal cual.' : 'Texto libre: revisa bien las líneas, he buscado productos por su nombre.'),
      h('h3', {}, 'Cliente'),
      h('div', { class: 'card form' },
        field('Nombre', () => d.clientName, (v) => (d.clientName = v)),
        h('div', { class: 'two' }, field('Teléfono', () => d.phone, (v) => (d.phone = v)), field('Email', () => d.email, (v) => (d.email = v))),
        field('Instagram', () => d.instagram, (v) => (d.instagram = v)),
        h('p', { class: 'muted' }, existing ? `Ya existe «${existing.name}»: el pedido se asociará a ese cliente.` : d.clientName.trim() ? 'Cliente nuevo: se creará al crear el pedido.' : 'Sin nombre: el pedido quedará sin cliente.')),
      h('h3', {}, 'Líneas'),
      ...d.lines.map((it, i) =>
        h('div', { class: 'subcard' },
          h('label', { class: 'field' }, h('span', { class: 'field-label' }, it.kind === 'custom' ? 'Pieza (no está en tu catálogo)' : 'Producto'), h('input', { type: 'text', value: it.title, oninput: (e: Event) => (it.title = (e.target as HTMLInputElement).value) })),
          h('div', { class: 'two' },
            h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Cantidad'), h('input', { type: 'text', inputmode: 'decimal', value: String(it.quantity), oninput: (e: Event) => { it.quantity = Math.max(1, toNum((e.target as HTMLInputElement).value) || 1); refresh(); } })),
            h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Precio ud (sin IVA)'), h('input', { type: 'text', inputmode: 'decimal', value: String(it.unitPrice), oninput: (e: Event) => { it.unitPrice = toNum((e.target as HTMLInputElement).value); totalLine.lastElementChild!.textContent = eur(d.lines.reduce((a, x) => a + itemTotal(x), 0)); } }))),
          it.details ? h('p', { class: 'muted pre' }, it.details) : null,
          h('button', { class: 'btn small danger', type: 'button', onclick: () => { d.lines.splice(i, 1); paintDraft(); } }, 'Quitar'))),
      totalLine,
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Notas del pedido'), h('textarea', { rows: 3, value: d.notes, oninput: (e: Event) => (d.notes = (e.target as HTMLTextAreaElement).value) })),
      h('button', { class: 'btn primary block', type: 'button', onclick: async () => {
        if (!d.lines.length) { msg.textContent = 'No hay líneas en el pedido.'; return; }
        let clientID = existing?.id ?? null;
        if (!clientID && d.clientName.trim()) {
          const c = newClient();
          c.name = d.clientName.trim();
          c.phone = d.phone.trim();
          c.email = d.email.trim();
          c.instagram = d.instagram.trim().replace(/^@/, '');
          c.source = 'web';
          await save('client', c, c.id);
          clientID = c.id;
        }
        const o = draftToOrder(d, clientID);
        await saveOrder(o);
        location.hash = `#/pedidos/${o.id}`;
      } }, 'Crear pedido'));
  };

  return h('section', {},
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/pedidos' }, '‹ Pedidos'), h('h1', {}, 'Pedido desde mensaje')),
    h('div', { class: 'card' },
      h('p', { class: 'muted' }, 'Pega el mensaje que te ha mandado el cliente. Si viene de la hoja de pedido de un catálogo, se lee exacto, con colores, nombres y códigos de personalización.'),
      area,
      h('div', { class: 'toolbar' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => {
          const text = area.value.trim();
          if (!text) { msg.textContent = 'Pega primero el mensaje.'; return; }
          state.draft = parseOrder(text);
          msg.textContent = '';
          paintDraft();
        } }, 'Preparar pedido'),
        h('button', { class: 'btn', type: 'button', onclick: async () => {
          try { area.value = await navigator.clipboard.readText(); } catch { msg.textContent = 'No he podido leer el portapapeles: pega el texto a mano.'; }
        } }, 'Pegar'))),
    msg, out);
}
