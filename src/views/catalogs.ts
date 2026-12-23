import { removeWithUndo } from '../undo';
import { allCatalogs, catalogOf, catalogTitle, newCatalog, productsById, type Catalog } from '../catalogs';
import { jpegFlat } from '../catalogweb';
import { imageEl, uploadBlob } from '../files';
import { isConfigured, publishCatalog, republishAll, siteURL, unpublishCatalog } from '../publish';
import { productName } from '../sales';
import { get, isLoaded, save } from '../store';
import { h, lock, norm } from '../ui';
import { catalogLink, QR_LABELS } from '../catalogs';
import { qrPng, qrSvg } from '../qr';

// -- Lista de catálogos ----------------------------------------------------------------------------

export function catalogsView(): HTMLElement {
  const all = allCatalogs();
  const state = { archived: false };
  const body = h('div', { class: 'list' });
  const status = h('p', { class: 'muted' });

  const move = async (c: Catalog, delta: number) => {
    const visible = all.filter((x) => !x.archived);
    const i = visible.findIndex((x) => x.id === c.id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= visible.length) return;
    [visible[i], visible[j]] = [visible[j], visible[i]];
    for (let k = 0; k < visible.length; k++) if (visible[k].sortIndex !== k) await save('catalog', { ...visible[k], sortIndex: k }, visible[k].id);
  };

  const paint = () => {
    body.replaceChildren();
    const items = all.filter((c) => c.archived === state.archived);
    if (!items.length) {
      body.append(h('p', { class: 'empty' }, all.length ? 'Nada por aquí.' : 'Aún no hay catálogos. Pulsa «Nuevo» o importa tus datos desde Más › Importar.'));
      return;
    }
    items.forEach((c, idx) =>
      body.append(
        h(
          'div',
          { class: 'row' },
          h('a', { class: 'row-link', href: `#/mas/catalogos/${c.id}` }, c.coverImage ? imageEl(c.coverImage, 'thumb') : h('span', { class: 'thumb empty' }, '📖')),
          h(
            'a',
            { class: 'row-main', href: `#/mas/catalogos/${c.id}` },
            h('strong', {}, catalogTitle(c)),
            h('small', {}, [c.subtitle, `${c.productIDs.length} productos`, c.publishedURL ? '🌐 Publicado' : 'Sin publicar'].filter(Boolean).join(' · '))
          ),
          state.archived
            ? null
            : h(
                'span',
                { class: 'row-side' },
                h('button', { class: 'btn small', type: 'button', disabled: idx === 0, onclick: () => void move(c, -1) }, '▲'),
                h('button', { class: 'btn small', type: 'button', disabled: idx === items.length - 1, onclick: () => void move(c, 1) }, '▼')
              )
        )
      )
    );
  };

  const republish = h('button', { class: 'btn', type: 'button' }, 'Actualizar toda la web') as HTMLButtonElement;
  republish.addEventListener('click', async () => {
    if (!isConfigured()) return alert('Primero configura la publicación en Más › Web y publicación.');
    if (!confirm('Se volverán a subir todos los catálogos publicados y la portada. ¿Seguir?')) return;
    lock.busy = true;
    republish.disabled = true;
    try {
      const n = await republishAll((t) => (status.textContent = t));
      status.textContent = `Listo: ${n} catálogos y la portada actualizados.`;
    } catch (e) {
      status.textContent = (e as Error).message;
    } finally {
      lock.busy = false;
      republish.disabled = false;
    }
  });

  const site = siteURL();
  paint();
  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas' }, '‹ Más'), h('h1', {}, 'Catálogos'), h('button', {
      class: 'btn primary',
      type: 'button',
      onclick: async () => {
        const c = newCatalog();
        c.sortIndex = all.filter((x) => !x.archived).length;
        await save('catalog', c, c.id);
        location.hash = `#/mas/catalogos/${c.id}`;
      }
    }, 'Nuevo')),
    h('div', { class: 'chips' },
      h('button', { class: state.archived ? 'chip' : 'chip active', type: 'button', onclick: (e: Event) => { state.archived = false; sel(e); paint(); } }, 'Activos'),
      h('button', { class: state.archived ? 'chip active' : 'chip', type: 'button', onclick: (e: Event) => { state.archived = true; sel(e); paint(); } }, 'Archivados')
    ),
    body,
    h('div', { class: 'card' },
      site ? h('div', { class: 'line' }, h('span', {}, 'Web del estudio'), h('a', { href: site, target: '_blank', rel: 'noopener' }, site.replace(/^https:\/\//, ''))) : h('p', { class: 'muted' }, 'La web aún no está configurada.'),
      republish,
      status,
      h('a', { class: 'btn block', href: '#/mas/web' }, 'Web y publicación')
    )
  );
}

function sel(e: Event): void {
  const chips = (e.target as HTMLElement).parentElement!;
  chips.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === e.target));
}

// -- Editor ----------------------------------------------------------------------------------------

export function catalogEditorView(id: string): HTMLElement {
  if (!isLoaded()) return h('section', { 'data-editor': '' }, h('p', { class: 'empty' }, 'Cargando…'));
  const doc = get(id);
  if (!doc) return h('section', { 'data-editor': '' }, h('a', { class: 'btn', href: '#/mas/catalogos' }, '‹ Catálogos'), h('p', { class: 'empty' }, 'No encuentro ese catálogo.'));
  const c: Catalog = catalogOf(doc.data as Partial<Catalog>);
  const prods = productsById();
  const msg = h('p', { class: 'muted' });

  const text = (label: string, key: 'title' | 'subtitle' | 'intro' | 'footer', area = false): HTMLElement => {
    const input = area ? h('textarea', { rows: 3 }) : h('input', { type: 'text' });
    input.value = String(c[key] ?? '');
    input.addEventListener('input', () => ((c[key] as string) = input.value));
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input);
  };
  const check = (label: string, key: 'showPrices' | 'pricesFrom' | 'groupByCategory' | 'orderForm'): HTMLElement =>
    h('label', { class: 'field check' }, h('input', { type: 'checkbox', checked: c[key], onchange: (e: Event) => ((c[key] as boolean) = (e.target as HTMLInputElement).checked) }), h('span', {}, label));
  let repaintQr: () => void = () => {};
  const select = (label: string, key: 'layout' | 'qrLink', choices: [string, string][]): HTMLElement => {
    const s = h('select', {}, ...choices.map(([v, t]) => h('option', { value: v }, t)));
    s.value = String(c[key]);
    s.addEventListener('change', () => { (c[key] as string) = s.value; if (key === 'qrLink') repaintQr(); });
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), s);
  };

  // Portada
  const coverBox = h('div', {});
  const paintCover = () => {
    coverBox.replaceChildren(
      c.coverImage ? imageEl(c.coverImage, 'cover-prev') : h('p', { class: 'muted' }, 'Sin portada: se usa el logo del estudio.'),
      h('div', { class: 'toolbar' },
        h('label', { class: 'btn small' }, 'Elegir imagen', h('input', {
          type: 'file',
          accept: 'image/*',
          hidden: true,
          onchange: async (e: Event) => {
            const f = (e.target as HTMLInputElement).files?.[0];
            if (!f) return;
            msg.textContent = 'Subiendo portada…';
            try {
              const jpg = await jpegFlat(f, 1400, 0.8);
              c.coverImage = await uploadBlob(`img/catalogs/${c.id}.jpg`, jpg);
              await save('catalog', c, c.id);
              msg.textContent = '';
              paintCover();
            } catch (err) {
              msg.textContent = `No se pudo subir la imagen: ${(err as Error).message}`;
            }
          }
        })),
        c.coverImage ? h('button', { class: 'btn small danger', type: 'button', onclick: () => { c.coverImage = null; paintCover(); } }, 'Quitar') : null
      )
    );
  };
  paintCover();

  // Productos
  const chosen = h('div', { class: 'list' });
  const picker = h('div', { class: 'list' });
  const q = { text: '' };
  const paintChosen = () => {
    chosen.replaceChildren();
    if (!c.productIDs.length) chosen.append(h('p', { class: 'empty' }, 'Aún no has elegido productos.'));
    c.productIDs.forEach((pid, i) => {
      const p = prods.get(pid);
      if (!p) return;
      const desc = h('textarea', { rows: 2, placeholder: 'Texto para el cliente (opcional)' });
      desc.value = c.descriptions[pid] ?? '';
      desc.addEventListener('input', () => {
        if (desc.value.trim()) c.descriptions[pid] = desc.value;
        else delete c.descriptions[pid];
      });
      const swap = (d: number) => {
        const j = i + d;
        if (j < 0 || j >= c.productIDs.length) return;
        [c.productIDs[i], c.productIDs[j]] = [c.productIDs[j], c.productIDs[i]];
        paintChosen();
      };
      chosen.append(
        h('div', { class: 'card' },
          h('div', { class: 'line' },
            h('strong', {}, productName(p) + (p.variant ? ` · ${p.variant}` : '')),
            h('span', { class: 'row-side' },
              h('button', { class: 'btn small', type: 'button', onclick: () => swap(-1) }, '▲'),
              h('button', { class: 'btn small', type: 'button', onclick: () => swap(1) }, '▼'),
              h('button', { class: 'btn small danger', type: 'button', onclick: () => { c.productIDs.splice(i, 1); paintChosen(); paintPicker(); } }, '✕'))),
          desc)
      );
    });
  };
  const paintPicker = () => {
    picker.replaceChildren();
    const t = norm(q.text);
    const items = [...prods.values()]
      .filter((p) => !p.archived && !c.productIDs.includes(p.id) && (!t || norm(`${p.name} ${p.sku} ${p.category} ${p.variant}`).includes(t)))
      .sort((a, b) => productName(a).localeCompare(productName(b), 'es'));
    if (!items.length) picker.append(h('p', { class: 'empty' }, prods.size ? 'No hay más productos.' : 'Aún no hay productos.'));
    for (const p of items.slice(0, 60))
      picker.append(
        h('button', { class: 'row', type: 'button', onclick: () => { c.productIDs.push(p.id); paintChosen(); paintPicker(); } },
          h('span', { class: 'row-main' }, h('strong', {}, productName(p) + (p.variant ? ` · ${p.variant}` : '')), h('small', {}, [p.sku, p.category].filter(Boolean).join(' · '))),
          h('span', { class: 'row-side' }, '＋'))
      );
  };
  paintChosen();
  paintPicker();

  const flush = async (): Promise<void> => {
    c.webSlug = c.webSlug.trim();
    await save('catalog', c, c.id);
  };

  const saveBtn = h('button', { class: 'btn primary', type: 'button' }, 'Guardar') as HTMLButtonElement;
  const pubBtn = h('button', { class: 'btn', type: 'button' }, c.publishedURL ? 'Guardar y actualizar en la web' : 'Guardar y publicar') as HTMLButtonElement;
  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    await flush();
    msg.textContent = 'Guardado.';
    saveBtn.disabled = false;
  });
  pubBtn.addEventListener('click', async () => {
    if (!isConfigured()) return alert('Primero configura la publicación en Más › Web y publicación.');
    if (!c.productIDs.length && !confirm('Este catálogo no tiene productos. ¿Publicarlo igualmente?')) return;
    lock.busy = true;
    pubBtn.disabled = saveBtn.disabled = true;
    try {
      const done = await publishCatalog(c, (t) => (msg.textContent = t));
      Object.assign(c, done);
      msg.textContent = 'Publicado ✓ (GitHub tarda un minuto en mostrar los cambios).';
      paintLink();
    } catch (e) {
      msg.textContent = (e as Error).message;
    } finally {
      lock.busy = false;
      pubBtn.disabled = saveBtn.disabled = false;
    }
  });

  const linkBox = h('div', {});
  const paintLink = () => {
    linkBox.replaceChildren();
    if (!c.publishedURL) return;
    linkBox.append(
      h('div', { class: 'line' }, h('span', {}, 'Enlace'), h('a', { href: c.publishedURL, target: '_blank', rel: 'noopener' }, c.publishedURL.replace(/^https:\/\//, ''))),
      h('button', { class: 'btn small', type: 'button', onclick: () => void navigator.clipboard?.writeText(c.publishedURL).then(() => (msg.textContent = 'Enlace copiado.')) }, 'Copiar enlace'),
      h('button', {
        class: 'btn small danger',
        type: 'button',
        onclick: async () => {
          if (!confirm('Se quitará este catálogo de la web (no se borra de Mi3D). ¿Seguir?')) return;
          try {
            Object.assign(c, await unpublishCatalog(c));
            msg.textContent = 'Retirado de la web.';
            paintLink();
          } catch (e) {
            msg.textContent = (e as Error).message;
          }
        }
      }, 'Retirar de la web')
    );
  };
  paintLink();

  const search = h('input', { type: 'search', class: 'search', placeholder: 'Buscar producto para añadir…', oninput: (e: Event) => { q.text = (e.target as HTMLInputElement).value; paintPicker(); } });

  const qrBox = h('div', { class: 'card' });
  const paintQr = () => {
    const link = c.qrLink === 'none' ? '' : catalogLink(c);
    const svg = h('div', { class: 'qr-prev' });
    if (link) svg.innerHTML = qrSvg(link, 140);
    qrBox.replaceChildren(
      h('p', { class: 'muted' }, link ? `El código lleva a: ${link}` : c.qrLink === 'none' ? 'Sin código QR.' : `No hay dato para «${QR_LABELS[c.qrLink]}»: rellénalo en Ajustes${c.qrLink === 'page' ? ' o publica el catálogo' : ''}.`),
      ...(link ? [svg] : []),
      h('div', { class: 'toolbar' },
        h('a', { class: 'btn', href: `#/mas/catalogo-pdf/${c.id}` }, 'Ver PDF imprimible'),
        link ? h('button', { class: 'btn', type: 'button', onclick: async () => {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(await qrPng(link));
          a.download = `QR ${c.title || 'catalogo'}.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        } }, 'Descargar QR') : null),
      h('small', { class: 'muted' }, 'El PDF usa lo último que hayas guardado.'));
  };
  paintQr();
  repaintQr = paintQr;
  return h(
    'section',
    { 'data-editor': '' },
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas/catalogos' }, '‹ Catálogos'), h('h1', {}, catalogTitle(c))),
    h('div', { class: 'card form' },
      text('Título', 'title'), text('Subtítulo (p. ej. Navidad 2026)', 'subtitle'), text('Texto de presentación', 'intro', true), text('Nota al final', 'footer', true),
      select('Diseño', 'layout', [['grid', 'Cuadrícula'], ['list', 'Lista']]),
      check('Mostrar precios', 'showPrices'), check('Precio «desde»', 'pricesFrom'), check('Agrupar por categoría', 'groupByCategory'), check('Hoja de pedido en la web', 'orderForm'),
      select('Código QR del PDF', 'qrLink', [['page', 'Enlace del catálogo'], ['instagram', 'Instagram'], ['whatsapp', 'WhatsApp'], ['website', 'Web'], ['tiktok', 'TikTok'], ['none', 'Sin código QR']])),
    h('h3', {}, 'Portada'), h('div', { class: 'card' }, coverBox),
    h('h3', {}, 'PDF y código QR'), qrBox,
    h('h3', {}, 'Productos del catálogo'), chosen,
    h('h3', {}, 'Añadir productos'), search, picker,
    h('div', { class: 'card' }, linkBox, msg, h('div', { class: 'sheet-actions' }, saveBtn, pubBtn),
      h('button', {
        class: 'btn danger block',
        type: 'button',
        onclick: async () => {
          if (!confirm('¿Borrar este catálogo de Mi3D? Si está publicado, primero retíralo de la web.')) return;
          await removeWithUndo(c.id, 'Catálogo borrado');
          location.hash = '#/mas/catalogos';
        }
      }, 'Borrar catálogo'),
      h('button', {
        class: 'btn block',
        type: 'button',
        onclick: async () => {
          c.archived = !c.archived;
          await flush();
          location.hash = '#/mas/catalogos';
        }
      }, c.archived ? 'Sacar del archivo' : 'Archivar'))
  );
}

