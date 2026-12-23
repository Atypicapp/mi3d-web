import { toast } from '../toast';
import { clientName, clientOf, type Client } from '../models';
import {
  TEMPLATE_CATEGORIES,
  allTemplates,
  categoryLabel,
  defaultOrderMessage,
  documentSubject,
  ensureDefaultTemplates,
  fillTemplate,
  instagramMessage,
  logMessage,
  mailtoUrl,
  markTemplateUsed,
  newTemplate,
  suggestedTemplates,
  templateName,
  whatsappUrl,
  PLACEHOLDERS,
  type MessageTemplate
} from '../messages';
import { DOC_TITLES, type DocKind, type Order } from '../sales';
import { list, remove, save } from '../store';
import { h, lock, norm, openForm, type Field } from '../ui';

const TEMPLATE_FIELDS: Field[] = [
  { key: 'category', label: 'Tipo', type: 'select', choices: TEMPLATE_CATEGORIES.map((c) => ({ value: c.value, label: c.label })) },
  { key: 'title', label: 'Título' },
  { key: 'text', label: 'Mensaje', type: 'textarea', hint: `Puedes usar ${PLACEHOLDERS.join(', ')}: se sustituyen por tus datos y los del cliente.` }
];

const allClients = (): Client[] => list('client').map((d) => clientOf(d.data as Partial<Client>)).filter((c) => !c.archived).sort((a, b) => clientName(a).localeCompare(clientName(b), 'es'));

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    prompt('Copia el texto:', text);
    return false;
  }
}

/** Botones de envío compartidos por las plantillas y por «Enviar al cliente». */
export function sendButtons(opts: {
  text: () => string;
  client: () => Client | null;
  subject: () => string;
  after: () => void | Promise<void>;
}): HTMLElement[] {
  // Safari solo abre ventanas si ocurre dentro del toque: primero se abre y después se apunta en el historial.
  const open = (url: string) => {
    window.open(url, '_blank', 'noopener');
    void opts.after();
  };
  const copy = (text: string, ok: string) => {
    navigator.clipboard.writeText(text).then(() => toast(ok), () => void prompt('Copia el texto:', text));
  };
  const btns: HTMLElement[] = [
    h('button', { class: 'btn block', type: 'button', onclick: () => {
      copy(opts.text(), 'Copiado.');
      void opts.after();
    } }, 'Copiar'),
    h('button', { class: 'btn block', type: 'button', onclick: () => open(whatsappUrl(opts.client()?.phone ?? '', opts.text())) }, 'WhatsApp'),
    h('button', { class: 'btn block', type: 'button', onclick: () => open(mailtoUrl(opts.client()?.email ?? '', opts.subject(), opts.text())) }, 'Correo electrónico'),
    h('button', { class: 'btn block', type: 'button', onclick: () => {
      const ig = instagramMessage(opts.client()?.instagram ?? '');
      if (!ig) return toast('El cliente no tiene Instagram. Añádelo en su ficha.', 'error');
      copy(opts.text(), 'Texto copiado: pégalo en el chat de Instagram.');
      open(ig);
    } }, 'Mensaje por Instagram (copia el texto)')
  ];
  if (typeof navigator.share === 'function') {
    btns.push(h('button', { class: 'btn block', type: 'button', onclick: () => {
      navigator.share({ text: opts.text() }).then(() => void opts.after(), () => { /* el usuario canceló */ });
    } }, 'Compartir…'));
  }
  return btns;
}

function clientSelect(onChange: (c: Client | null) => void, initial: string | null = null): HTMLSelectElement {
  const clients = allClients();
  const sel = h('select', {}, h('option', { value: '' }, '— Ninguno —'), ...clients.map((c) => h('option', { value: c.id }, clientName(c))));
  sel.value = initial ?? '';
  sel.addEventListener('change', () => onChange(clients.find((c) => c.id === sel.value) ?? null));
  return sel;
}

/** Hoja para usar una plantilla: elegir cliente, retocar el texto y enviarlo. */
function useTemplate(t: MessageTemplate): void {
  let client: Client | null = null;
  const area = h('textarea', { rows: 7 });
  area.value = fillTemplate(t.text, null);
  const close = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    lock.busy = false;
  };
  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
  const select = clientSelect((c) => {
    client = c;
    area.value = fillTemplate(t.text, c);
  });
  const done = async () => {
    await markTemplateUsed(t);
    if (client) await logMessage(client, `Enviado: ${templateName(t)}`);
  };
  const overlay = h(
    'div',
    { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': templateName(t), onclick: (e: Event) => e.target === overlay && close() },
    h(
      'div',
      { class: 'sheet' },
      h('h2', {}, templateName(t)),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Cliente'), select),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Mensaje'), area, h('small', { class: 'muted' }, 'Puedes retocar el texto antes de enviarlo.')),
      ...sendButtons({ text: () => area.value, client: () => client, subject: () => templateName(t), after: done }),
      h('div', { class: 'sheet-actions' }, h('button', { class: 'btn', type: 'button', onclick: close }, 'Cerrar'))
    )
  );
  lock.busy = true;
  document.addEventListener('keydown', onKey);
  document.body.append(overlay);
}

function editTemplate(t: MessageTemplate, isNew: boolean): void {
  openForm({
    title: isNew ? 'Nueva plantilla' : 'Editar plantilla',
    fields: TEMPLATE_FIELDS,
    initial: t,
    onSave: async (v) => void (await save('template', v, v.id)),
    onDelete: isNew ? undefined : () => remove(t.id)
  });
}

/** Responder a un comentario o mensaje: propone las plantillas que mejor encajan (sin inteligencia artificial). */
function replyBox(templates: MessageTemplate[]): HTMLElement {
  const input = h('textarea', { rows: 3, placeholder: 'Pega aquí el comentario o mensaje del cliente…' });
  const out = h('div', { class: 'list' });
  const paint = () => {
    const text = input.value.trim();
    if (!text) return out.replaceChildren();
    const found = suggestedTemplates(text, templates).slice(0, 3);
    if (!found.length) return out.replaceChildren(h('p', { class: 'muted' }, 'Ninguna respuesta rápida encaja con este texto. Elige una plantilla de la lista de abajo o escribe una nueva.'));
    out.replaceChildren(
      ...found.map((t) =>
        h(
          'div',
          { class: 'card' },
          h('strong', {}, templateName(t)),
          h('p', {}, fillTemplate(t.text, null)),
          h('div', { class: 'head-actions' }, h('button', { class: 'btn', type: 'button', onclick: async () => { await copyText(fillTemplate(t.text, null)); await markTemplateUsed(t); toast('Copiada.'); } }, 'Copiar'), h('button', { class: 'btn', type: 'button', onclick: () => useTemplate(t) }, 'Usar con un cliente'))
        )
      )
    );
  };
  input.addEventListener('input', paint);
  return h(
    'div',
    { class: 'card form' },
    h('h3', {}, 'Responder un comentario o mensaje'),
    h('p', { class: 'muted' }, 'Pega lo que te ha escrito un cliente y te propongo tus respuestas rápidas que mejor encajan. Revísalas antes de enviarlas.'),
    input,
    out
  );
}

export function messagesView(): HTMLElement {
  void ensureDefaultTemplates();
  const templates = allTemplates();
  const state = { q: '' };
  const body = h('div', {});

  const paint = () => {
    const q = norm(state.q);
    body.replaceChildren();
    const items = templates.filter((t) => !q || norm(`${t.title} ${t.text} ${categoryLabel(t.category)}`).includes(q));
    if (!items.length) {
      body.append(h('p', { class: 'empty' }, templates.length ? 'Sin resultados.' : 'Creando las plantillas de serie…'));
      return;
    }
    for (const cat of TEMPLATE_CATEGORIES) {
      const group = items.filter((t) => t.category === cat.value).sort((a, b) => b.uses - a.uses || templateName(a).localeCompare(templateName(b), 'es'));
      if (!group.length) continue;
      body.append(
        h('h3', {}, cat.label),
        h(
          'div',
          { class: 'list' },
          ...group.map((t) =>
            h(
              'div',
              { class: 'row' },
              h('button', { class: 'row-main', type: 'button', style: 'text-align:left;background:none;border:0;padding:0;color:inherit;cursor:pointer;flex:1', onclick: () => useTemplate(t) }, h('strong', {}, templateName(t)), h('small', {}, t.text.length > 110 ? t.text.slice(0, 110) + '…' : t.text)),
              h('span', { class: 'row-side' }, t.uses ? h('small', {}, `${t.uses} ${t.uses === 1 ? 'uso' : 'usos'}`) : null, h('button', { class: 'btn', type: 'button', onclick: () => editTemplate(t, false) }, 'Editar'))
            )
          )
        )
      );
    }
  };

  const search = h('input', { type: 'search', class: 'search', placeholder: 'Buscar…', oninput: (e: Event) => { state.q = (e.target as HTMLInputElement).value; paint(); } });
  paint();
  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('h1', {}, 'Mensajes rápidos'), h('button', { class: 'btn primary', type: 'button', onclick: () => editTemplate(newTemplate(), true) }, 'Añadir')),
    replyBox(templates),
    h('div', { class: 'toolbar' }, search),
    body
  );
}

/** Tarjeta «Enviar al cliente» del pedido: mensaje preparado y envío por WhatsApp, correo, Instagram o compartir. */
export function sendToClientCard(getOrder: () => Order, getClient: () => Client | null): HTMLElement {
  const o0 = getOrder();
  let kind: DocKind = o0.status === 'delivered' ? 'deliveryNote' : 'quote';
  const area = h('textarea', { rows: 8 });
  const kinds = h(
    'div',
    { class: 'chips', style: 'flex-wrap:wrap' },
    ...(['quote', 'deliveryNote', 'proforma'] as DocKind[]).map((k) =>
      h('button', { class: k === kind ? 'chip active' : 'chip', type: 'button', 'data-k': k, onclick: (e: Event) => {
        kind = k;
        kinds.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c.getAttribute('data-k') === k));
        fill();
      } }, DOC_TITLES[k])
    )
  );
  const fill = () => { area.value = defaultOrderMessage(kind, getOrder(), getClient()); };
  fill();
  const client = getClient();
  return h(
    'div',
    { class: 'card form' },
    client
      ? h('p', {}, h('strong', {}, clientName(client)), h('br'), h('small', { class: 'muted' }, [client.phone, client.email].filter(Boolean).join(' · ')))
      : h('p', { class: 'muted' }, 'El pedido no tiene cliente: elige uno arriba y guarda para enviarlo con su teléfono o correo.'),
    kinds,
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Mensaje'), area, h('small', { class: 'muted' }, 'Puedes cambiarlo antes de enviar. El PDF se genera desde «ver e imprimir» y se adjunta a mano.')),
    ...sendButtons({
      text: () => area.value,
      client: getClient,
      subject: () => documentSubject(kind, getOrder()),
      after: async () => {
        const c = getClient();
        if (c) await logMessage(c, `Enviado: ${DOC_TITLES[kind]} ${getOrder().title}`.trim());
      }
    })
  );
}
