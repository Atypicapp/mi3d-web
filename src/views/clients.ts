import { removeWithUndo } from '../undo';
import { NOTE_KINDS, STAGES, allClients, followUpCalendar, followUpDue, instagramHandle, needingFollowUp, statsFor, type ClientNote, type ClientStats } from '../crm';
import { duplicateGroups, duplicateMatches, mergeClients, mergedClient } from '../duplicates';
import { whatsappNumber, whatsappUrl } from '../messages';
import { CLIENT_SOURCES, clientName, label, newClient, nowIso, uuid, type Client } from '../models';
import { documentNumber, fmtDate, orderOf, totals, ORDER_STATUSES, type Order } from '../sales';
import { list, remove, save } from '../store';
import { eur, h, norm, openForm, type Field } from '../ui';
import { settings } from '../data';

const FIELDS: Field[] = [
  { key: 'name', label: 'Nombre' },
  { key: 'company', label: 'Empresa' },
  { key: 'taxID', label: 'NIF / CIF' },
  { key: 'email', label: 'Correo' },
  { key: 'phone', label: 'Teléfono' },
  { key: 'address', label: 'Dirección' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'tiktok', label: 'TikTok' },
  { key: 'source', label: 'Cómo nos conoció', type: 'select', choices: CLIENT_SOURCES },
  { key: 'tags', label: 'Etiquetas (separadas por comas)', type: 'tags', hint: 'Ej.: boda, mayorista, regalo' },
  { key: 'notes', label: 'Notas', type: 'textarea' },
  { key: 'archived', label: 'Archivado', type: 'checkbox' }
];

const orders = (): Order[] => {
  const s = settings();
  return list('order').map((d) => orderOf(d.data as Partial<Order>, s));
};

const persist = (c: Client): Promise<unknown> => save('client', { ...c, updatedAt: nowIso() }, c.id);

function edit(c: Client, isNew: boolean, done?: () => void): void {
  openForm({
    title: isNew ? 'Nuevo cliente' : 'Editar cliente',
    fields: FIELDS,
    initial: c,
    onSave: async (v) => {
      v.tags = v.tags.map((t) => t.toLowerCase().replace(/^#/, ''));
      if (isNew) {
        const match = duplicateMatches(v)[0];
        if (match && confirm(`Ya tienes a «${clientName(match.client)}» (${match.reason}).\n\nAceptar: completar esa ficha, sin duplicarla.\nCancelar: crear una ficha nueva.`)) {
          const merged = mergedClient(match.client, v);
          await persist(merged);
          location.hash = `#/mas/clientes/${merged.id}`;
          return;
        }
      }
      await persist(v);
      if (isNew) location.hash = `#/mas/clientes/${v.id}`;
      else done?.();
    }
  });
}

const chip = (s: ClientStats) => h('span', { class: `stage stage-${s.stage}` }, STAGES[s.stage].label);

type Filter = 'all' | 'noPurchase' | 'buyers' | 'recurring' | 'inactive' | 'followUp' | 'archived';
type Sort = 'name' | 'spent' | 'last' | 'created';

// Se recuerdan al volver desde una ficha.
let filter: Filter = 'all';
let sort: Sort = 'name';

export function clientsView(): HTMLElement {
  const every = allClients();
  const active = every.filter((c) => !c.archived);
  const os = orders();
  const stats = new Map(every.map((c) => [c.id, statsFor(c.id, os)]));
  const buyers = active.filter((c) => stats.get(c.id)!.purchases > 0).length;
  let q = '';

  const body = h('div', { class: 'list' });
  const paint = () => {
    const items = (filter === 'archived' ? every.filter((c) => c.archived) : active)
      .filter((c) => !q || norm(`${c.name} ${c.company} ${c.email} ${c.phone} ${c.taxID} ${c.address} ${c.instagram} ${c.tiktok} ${c.tags.join(' ')}`).includes(q))
      .filter((c) => {
        const s = stats.get(c.id)!;
        if (filter === 'noPurchase') return s.purchases === 0;
        if (filter === 'buyers') return s.purchases > 0;
        if (filter === 'recurring') return s.stage === 'recurring';
        if (filter === 'inactive') return s.stage === 'inactive';
        if (filter === 'followUp') return followUpDue(c);
        return true;
      })
      .sort((a, b) => {
        if (sort === 'spent') return stats.get(b.id)!.spent - stats.get(a.id)!.spent;
        if (sort === 'last') return (stats.get(b.id)!.last?.getTime() ?? 0) - (stats.get(a.id)!.last?.getTime() ?? 0);
        if (sort === 'created') return Date.parse(b.createdAt) - Date.parse(a.createdAt);
        return clientName(a).localeCompare(clientName(b), 'es');
      });
    body.replaceChildren();
    if (!items.length) {
      body.append(h('p', { class: 'empty' }, every.length ? 'Sin resultados.' : 'Guarda tus clientes y contactos para saber quién compra, quién no y cuándo volver a escribirles.'));
      return;
    }
    for (const c of items) {
      const s = stats.get(c.id)!;
      body.append(
        h('a', { class: 'row', href: `#/mas/clientes/${c.id}` },
          h('span', { class: 'swatch printer' }, (clientName(c)[0] ?? '?').toUpperCase()),
          h('span', { class: 'row-main' },
            h('strong', {}, clientName(c)),
            h('small', {}, chip(s), c.nextFollowUp ? h('span', { class: followUpDue(c) ? 'warn' : '' }, ` · Contactar ${fmtDate(c.nextFollowUp)}`) : null),
            c.tags.length ? h('small', { class: 'muted' }, c.tags.map((t) => `#${t}`).join(' ')) : null),
          s.purchases ? h('span', { class: 'row-side' }, eur(s.spent)) : null)
      );
    }
  };

  const select = <T extends string>(current: T, opts: [T, string][], onPick: (v: T) => void) => {
    const el = h('select', {}, ...opts.map(([v, t]) => h('option', { value: v }, t)));
    el.value = current;
    el.addEventListener('change', () => { onPick(el.value as T); paint(); });
    return el;
  };

  const stat = (value: number, text: string) => h('div', { class: 'stat' }, h('small', {}, text), h('strong', {}, String(value)));
  paint();
  const dups = duplicateGroups(every).length;
  return h('section', {},
    h('header', { class: 'page-head' }, h('h1', {}, 'Clientes'), h('button', { class: 'btn primary', type: 'button', onclick: () => edit(newClient(), true) }, 'Añadir')),
    active.length
      ? h('div', { class: 'stats' }, stat(active.length, 'Clientes'), stat(buyers, 'Han comprado'), stat(active.length - buyers, 'Sin compras'), stat(needingFollowUp(active).length, 'Seguimientos'))
      : null,
    dups ? h('a', { class: 'row dup-link', href: '#/mas/clientes/duplicados' }, h('span', { class: 'row-main' }, h('strong', {}, `Posibles duplicados (${dups})`), h('small', {}, 'Revisar y unir fichas'))) : null,
    h('div', { class: 'toolbar client-tools' },
      h('input', { type: 'search', class: 'search', placeholder: 'Buscar cliente o etiqueta…', oninput: (e: Event) => { q = norm((e.target as HTMLInputElement).value); paint(); } }),
      select<Filter>(filter, [['all', 'Todos'], ['noPurchase', 'Sin compras'], ['buyers', 'Han comprado'], ['recurring', 'Recurrentes'], ['inactive', 'Inactivos'], ['followUp', 'Seguimiento pendiente'], ['archived', 'Archivados']], (v) => (filter = v)),
      select<Sort>(sort, [['name', 'Por nombre'], ['spent', 'Más gasto'], ['last', 'Última compra'], ['created', 'Más recientes']], (v) => (sort = v))),
    body);
}

export function clientView(id: string): HTMLElement {
  const root = h('section', { 'data-editor': true });
  const current = () => allClients().find((c) => c.id === id);

  const paint = () => {
    const c = current();
    const back = h('a', { class: 'btn', href: '#/mas/clientes' }, '‹ Clientes');
    if (!c) {
      root.replaceChildren(h('div', { class: 'page-head' }, back), h('p', { class: 'empty' }, 'Este cliente ya no existe.'));
      return;
    }
    const s = statsFor(c.id, orders());
    const cfg = settings();
    const line = (k: string, v: string) => h('div', { class: 'line' }, h('span', {}, k), h('strong', {}, v));
    const action = (href: string, text: string, external = false) => h('a', { class: 'btn', href, ...(external ? { target: '_blank', rel: 'noopener' } : {}) }, text);
    const handle = instagramHandle(c.instagram);
    const contact = [
      whatsappNumber(c.phone) ? action(whatsappUrl(c.phone, ''), 'WhatsApp', true) : null,
      c.phone ? action(`tel:${c.phone.replace(/\s/g, '')}`, 'Llamar') : null,
      c.email ? action(`mailto:${c.email}`, 'Correo') : null,
      handle ? action(`https://instagram.com/${encodeURIComponent(handle)}`, 'Instagram', true) : null
    ].filter((x): x is HTMLAnchorElement => Boolean(x));

    const date = h('input', { type: 'date', value: c.nextFollowUp ? c.nextFollowUp.slice(0, 10) : '' });
    const setFollowUp = async (value: string | null) => { await persist({ ...c, nextFollowUp: value }); paint(); };
    date.addEventListener('change', () => void setFollowUp(date.value ? `${date.value}T12:00:00Z` : null));
    const inDays = (n: number) => h('button', { class: 'chip', type: 'button', onclick: () => void setFollowUp(new Date(Date.now() + n * 86400000).toISOString().slice(0, 10) + 'T12:00:00Z') }, n === 7 ? 'En 1 semana' : n === 30 ? 'En 1 mes' : 'En 3 meses');
    const download = () => {
      const url = URL.createObjectURL(new Blob([followUpCalendar(c)], { type: 'text/calendar' }));
      const a = h('a', { href: url, download: 'seguimiento.ics' });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    };

    const kind = h('select', {}, ...NOTE_KINDS.map((k) => h('option', { value: k.value }, k.label)));
    kind.value = 'message';
    const text = h('textarea', { rows: 2, placeholder: 'Qué habéis hablado…' });
    const addNote = async () => {
      const t = text.value.trim();
      if (!t) return;
      const note: ClientNote = { id: uuid(), date: nowIso(), kind: kind.value, text: t };
      const fresh = current() ?? c;
      await persist({ ...fresh, interactions: [note, ...fresh.interactions] });
      paint();
    };
    const dropNote = async (noteID: string) => {
      if (!confirm('¿Borrar esta nota del historial?')) return;
      const fresh = current() ?? c;
      await persist({ ...fresh, interactions: (fresh.interactions as ClientNote[]).filter((n) => n.id !== noteID) });
      paint();
    };

    const mine = orders().filter((o) => o.clientID === c.id).sort((a, b) => Date.parse(b.quoteDate) - Date.parse(a.quoteDate));
    const matches = duplicateMatches(c);
    const data = [c.company && c.name ? c.company : '', c.taxID, c.phone, c.email, c.address, c.source !== 'unknown' ? `Nos conoció por: ${label(CLIENT_SOURCES, c.source)}` : '', c.tags.map((t) => `#${t}`).join(' '), c.notes].filter(Boolean);

    const nodes: (HTMLElement | null)[] = [
      h('div', { class: 'page-head' }, back, h('button', { class: 'btn primary', type: 'button', onclick: () => edit(c, false, paint) }, 'Editar')),
      h('h1', {}, clientName(c)),
      h('p', { class: 'muted' }, chip(s), ` ${STAGES[s.stage].hint}`),
      matches.length
        ? h('a', { class: 'row dup-link', href: '#/mas/clientes/duplicados' },
            h('span', { class: 'row-main' }, h('strong', {}, '¿Ficha duplicada?'), h('small', {}, matches.map((m) => `${clientName(m.client)} (${m.reason})`).join(' · '))))
        : null,
      contact.length ? h('div', { class: 'quick-row' }, ...contact) : null,
      data.length ? h('div', { class: 'card client-data' }, ...data.map((d) => h('p', {}, d))) : null,
      h('h2', { class: 'section-title' }, 'Resumen'),
      h('div', { class: 'card' },
        line('Compras', String(s.purchases)),
        line('Total gastado', eur(s.spent)),
        s.purchases ? line('Ticket medio', eur(s.spent / s.purchases)) : null,
        s.last ? line('Última compra', fmtDate(s.last.toISOString())) : null,
        s.openQuotes ? line('Presupuestos abiertos', String(s.openQuotes)) : null,
        s.pending > 0.005 ? line('Pendiente de cobro', eur(s.pending)) : null,
        s.favorite ? line('Lo que más pide', s.favorite) : null),
      h('h2', { class: 'section-title' }, 'Seguimiento'),
      h('div', { class: 'card' },
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Volver a contactar el'), date),
        h('div', { class: 'chips' }, inDays(7), inDays(30), inDays(90)),
        c.nextFollowUp
          ? h('div', { class: 'quick-row' },
              h('button', { class: 'btn', type: 'button', onclick: download }, 'Añadir al calendario'),
              h('button', { class: 'btn', type: 'button', onclick: () => void setFollowUp(null) }, 'Ya está hecho'))
          : null,
        h('small', { class: 'muted' }, 'Cuando llegue el día, el cliente aparecerá en Inicio.')),
      h('h2', { class: 'section-title' }, 'Historial de contacto'),
      h('div', { class: 'card' },
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Tipo'), kind),
        h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Nota'), text),
        h('button', { class: 'btn block', type: 'button', onclick: () => void addNote() }, 'Añadir al historial'),
        ...(c.interactions as ClientNote[]).map((n) =>
          h('div', { class: 'note' },
            h('div', {}, h('p', {}, n.text), h('small', { class: 'muted' }, `${label(NOTE_KINDS, n.kind)} · ${new Date(n.date).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })}`)),
            h('button', { class: 'btn', type: 'button', 'aria-label': 'Borrar nota', onclick: () => void dropNote(n.id) }, '×')))),
      mine.length
        ? h('div', {},
            h('h2', { class: 'section-title' }, 'Pedidos'),
            h('div', { class: 'list' }, ...mine.map((o) =>
              h('a', { class: 'row', href: `#/pedidos/${o.id}` },
                h('span', { class: 'row-main' }, h('strong', {}, `${documentNumber('quote', o, cfg)} · ${o.title || 'Pedido'}`), h('small', {}, `${label(ORDER_STATUSES, o.status)} · ${fmtDate(o.quoteDate)}`)),
                h('span', { class: 'row-side' }, eur(totals(o).total))))))
        : null,
      h('button', {
        class: 'btn danger block', type: 'button', onclick: async () => {
          if (!confirm('¿Borrar este cliente? Sus pedidos se conservan, pero quedarán sin cliente.')) return;
          await removeWithUndo(c.id, 'Cliente borrado');
          location.hash = '#/mas/clientes';
        }
      }, 'Borrar cliente')
    ];
    root.replaceChildren(...nodes.filter((n): n is HTMLElement => n !== null));
  };

  paint();
  return root;
}

export function duplicatesView(): HTMLElement {
  const root = h('section', { 'data-editor': true });
  const paint = () => {
    const groups = duplicateGroups();
    const os = orders();
    const nodes: HTMLElement[] = [
      h('div', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas/clientes' }, '‹ Clientes')),
      h('h1', {}, 'Posibles duplicados'),
      h('p', { class: 'muted' }, groups.length
        ? 'Marca la ficha que se queda y pulsa «Unir». Los pedidos, notas, etiquetas e historial de las otras pasan a ella, y los datos que le falten se completan.'
        : 'No hay clientes con el mismo teléfono, correo, Instagram, TikTok o nombre completo.')
    ];
    groups.forEach((group, i) => {
      // Por defecto se queda la ficha con más pedidos.
      const stats = new Map(group.map((c) => [c.id, statsFor(c.id, os)]));
      let keep = [...group].sort((a, b) => stats.get(b.id)!.orders - stats.get(a.id)!.orders)[0].id;
      const merge = h('button', { class: 'btn primary block', type: 'button' }, 'Unir en una sola ficha');
      merge.addEventListener('click', async () => {
        let target = group.find((c) => c.id === keep)!;
        const others = group.filter((c) => c.id !== keep);
        if (!confirm(`Se quedará «${clientName(target)}» y se borrará(n): ${others.map(clientName).join(', ')}. No se puede deshacer.`)) return;
        merge.setAttribute('disabled', '');
        for (const other of others) target = await mergeClients(target, other);
        paint();
      });
      nodes.push(h('div', { class: 'card dup-group' },
        ...group.map((c) => {
          const s = stats.get(c.id)!;
          return h('label', { class: 'dup-item' },
            h('input', { type: 'radio', name: `dup${i}`, checked: c.id === keep, onchange: () => (keep = c.id) }),
            h('span', {},
              h('strong', {}, clientName(c)),
              h('small', {}, [c.phone, c.email, c.instagram ? `@${instagramHandle(c.instagram)}` : ''].filter(Boolean).join(' · ')),
              h('small', { class: 'muted' }, `${s.orders} pedido(s) · ${eur(s.spent)} comprado`)));
        }),
        merge));
    });
    root.replaceChildren(...nodes);
  };
  paint();
  return root;
}
