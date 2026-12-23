import { clientName, clientOf } from '../models';
import { BASE, isGeneratorReady, refresh, serviceReady } from '../generador';
import { codesIn } from '../generator';
import { addOrderFile, deliver } from '../orderfiles';
import { orderOf, type Order } from '../sales';
import { settings } from '../data';
import { get, list } from '../store';
import { toast } from '../toast';
import { h } from '../ui';
import { size } from '../uso';

export const orderCodes = (o: Order): string[] => codesIn([...o.items.map((i) => i.details), o.notes, o.internalNotes].join('\n'));

/** El generador a pantalla completa. Con un pedido, se abre con sus códigos y los archivos se guardan en él. */
export function generatorView(orderId: string): HTMLElement {
  const stored = orderId ? get(orderId) : undefined;
  const order = stored ? orderOf(stored.data as Partial<Order>, settings()) : null;
  const title = (o: Order) => [o.number ? `Nº ${o.number}` : '', o.title || 'Pedido'].filter(Boolean).join(' · ');
  const stage = h('div', { class: 'gen-stage' });
  const bar = h('div', { class: 'gen-file', role: 'status' });
  const status = h('small', {}, order ? title(order) : 'Todos los productos');
  bar.hidden = true;
  const root = h('section', { class: 'gen', 'data-editor': '' },
    h('header', { class: 'gen-head' },
      h('a', { class: 'btn', href: order ? `#/pedidos/${order.id}` : '#/mas' }, order ? '‹ Pedido' : '‹ Más'),
      h('div', {}, h('h1', {}, 'Generador'), status)),
    stage, bar);

  const message = (text: string, ...extra: HTMLElement[]) => stage.replaceChildren(h('div', { class: 'gen-msg' }, h('p', {}, text), ...extra));

  /** Un archivo recién hecho: guardarlo en un pedido, compartirlo o descargarlo. */
  const offer = (blob: Blob, name: string) => {
    const orders = list('order').map((d) => orderOf(d.data as Partial<Order>, settings())).filter((o) => o.status !== 'cancelled' && o.status !== 'delivered').sort((a, b) => b.number - a.number);
    const clients = new Map(list('client').map((d) => { const c = clientOf(d.data); return [c.id, clientName(c)]; }));
    const pick = h('select', { 'aria-label': 'Pedido' }, h('option', { value: '' }, 'Elige un pedido…'), ...orders.map((o) => h('option', { value: o.id }, [title(o), clients.get(o.clientID ?? '')].filter(Boolean).join(' · ')))) as HTMLSelectElement;
    const saveBtn = h('button', { class: 'btn primary', type: 'button' }, 'Guardar en el pedido') as HTMLButtonElement;
    saveBtn.onclick = async () => {
      const id = order?.id ?? pick.value;
      if (!id) { pick.focus(); toast('Elige antes el pedido.', 'info'); return; }
      saveBtn.disabled = true;
      saveBtn.textContent = 'Guardando…';
      try {
        await addOrderFile(id, name, blob);
        bar.hidden = true;
        toast('Archivo guardado en el pedido', 'ok', 3500, { text: 'Ver', run: () => { location.hash = `#/pedidos/${id}`; } });
      } catch (e) {
        toast((e as Error).message, 'error');
        saveBtn.disabled = false;
        saveBtn.textContent = 'Guardar en el pedido';
      }
    };
    const touch = window.matchMedia('(pointer: coarse)').matches;
    bar.replaceChildren(
      h('div', { class: 'gen-file-name' }, h('strong', {}, name), h('small', {}, size(blob.size))),
      ...(order ? [] : [pick]),
      h('div', { class: 'gen-file-acts' }, saveBtn,
        h('button', { class: 'btn', type: 'button', onclick: () => void deliver(blob, name) }, touch ? 'Compartir' : 'Descargar'),
        h('button', { class: 'btn', type: 'button', 'aria-label': 'Cerrar', onclick: () => { bar.hidden = true; } }, '✕')));
    bar.hidden = false;
  };

  /** Recoge las descargas del generador (que no se toca) para ofrecerlas aquí. */
  const hook = (win: Window & typeof globalThis) => {
    const proto = win.HTMLAnchorElement.prototype;
    const click = proto.click;
    const take = (a: HTMLAnchorElement): boolean => {
      if (!a.download || !a.href.startsWith('blob:') || !/\.(3mf|stl|zip|svg|png|pdf)$/i.test(a.download)) return false;
      const name = a.download;
      void win.fetch(a.href).then((r) => r.blob()).then((b) => offer(new Blob([b], { type: b.type }), name)).catch(() => toast('No se ha podido recoger el archivo.', 'error'));
      return true;
    };
    proto.click = function (this: HTMLAnchorElement) { if (!take(this)) click.call(this); };
    win.document.addEventListener('click', (e) => {
      const a = (e.target as Element | null)?.closest?.('a[download]') as HTMLAnchorElement | null;
      if (a && take(a)) e.preventDefault();
    }, true);
  };

  const open = async () => {
    if (!isGeneratorReady()) {
      message('Para usar el generador aquí falta la llave de GitHub que deja leerlo. Solo hay que ponerla una vez.', h('a', { class: 'btn primary', href: '#/mas/web' }, 'Poner la llave'));
      return;
    }
    message('Preparando el generador…');
    try {
      await serviceReady();
      const state = await refresh();
      if (!root.isConnected) return; // se ha cambiado de pantalla mientras tanto
      if (state === 'sin conexión') toast('Sin conexión con GitHub: se abre la última versión descargada.', 'info');
      const codes = order ? orderCodes(order) : [];
      const frame = h('iframe', { title: 'Generador de modelos', allow: 'web-share; clipboard-write; clipboard-read' }) as HTMLIFrameElement;
      frame.addEventListener('load', () => {
        try { if (frame.contentWindow?.location.href.startsWith(BASE)) hook(frame.contentWindow as Window & typeof globalThis); } catch { /* otra web */ }
        bar.hidden = true;
      });
      frame.src = BASE + (codes.length ? `#c=${encodeURIComponent(codes.join(' '))}` : '');
      stage.replaceChildren(frame);
    } catch (e) {
      message((e as Error).message, h('button', { class: 'btn primary', type: 'button', onclick: () => void open() }, 'Reintentar'), h('a', { class: 'btn', href: '#/mas/web' }, 'Revisar la llave'));
    }
  };
  void open();
  return root;
}

