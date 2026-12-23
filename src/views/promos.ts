import { removeWithUndo } from '../undo';
import { productsById } from '../catalogs';
import { jpegFlat } from '../catalogweb';
import { imageEl, uploadBlob } from '../files';
import {
  PROMO_STYLES, appliesTo, applyStyle, badgeText, datesText, isFinished, isLive, isUpcoming, newPromotion, promoName, promoOf, promoUnitPrice, setProduct, sortedPromotions, styleOf,
  type Promotion, type PromoScope, type PromoStyle
} from '../promos';
import { productName, type Product } from '../sales';
import { get, isLoaded, save } from '../store';
import { eur, h, norm, toNum } from '../ui';

const stateOf = (p: Promotion): string => (!p.enabled ? 'Desactivada' : isFinished(p) ? 'Terminada' : isLive(p) ? '🟢 En curso' : isUpcoming(p) ? '⏳ Próxima' : '');

// -- Lista -------------------------------------------------------------------------------------------

export function promosView(): HTMLElement {
  const items = sortedPromotions();
  const create = h('select', { class: 'search' }, h('option', { value: '' }, '＋ Nueva oferta…'), ...PROMO_STYLES.map((s) => h('option', { value: s.id }, `${s.emoji} ${s.label}`)));
  create.addEventListener('change', async () => {
    if (!create.value) return;
    const p = newPromotion(create.value as PromoStyle);
    await save('promotion', p, p.id);
    location.hash = `#/mas/ofertas/${p.id}`;
  });
  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas' }, '‹ Más'), h('h1', {}, 'Ofertas')),
    h('p', { class: 'muted' }, 'En los catálogos sale un banner con cuenta atrás y los productos llevan su cinta y el precio de antes tachado. Al terminar, la web vuelve sola a los precios normales (después de volver a publicarla).'),
    create,
    h(
      'div',
      { class: 'list' },
      ...(items.length
        ? items.map((p) =>
            h('a', { class: 'row', href: `#/mas/ofertas/${p.id}` },
              h('span', { class: 'swatch', style: `background:${p.bgHex};color:${p.accentHex}` }, styleOf(p.style).emoji),
              h('span', { class: 'row-main' }, h('strong', {}, `${promoName(p)} · ${badgeText(p)}`), h('small', {}, [stateOf(p), datesText(p)].filter(Boolean).join(' · '))),
              h('span', { class: 'row-side' }, '›'))
          )
        : [h('p', { class: 'empty' }, 'Aún no hay ofertas.')])
    )
  );
}

// -- Editor ----------------------------------------------------------------------------------------

const toLocal = (iso: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocal = (v: string): string | null => (v ? new Date(v).toISOString().replace(/\.\d{3}Z$/, 'Z') : null);

export function promoEditorView(id: string): HTMLElement {
  if (!isLoaded()) return h('section', { 'data-editor': '' }, h('p', { class: 'empty' }, 'Cargando…'));
  const doc = get(id);
  if (!doc) return h('section', { 'data-editor': '' }, h('a', { class: 'btn', href: '#/mas/ofertas' }, '‹ Ofertas'), h('p', { class: 'empty' }, 'No encuentro esa oferta.'));
  const p: Promotion = promoOf(doc.data as Partial<Promotion>);
  const prods = [...productsById().values()].filter((x) => !x.archived).sort((a, b) => productName(a).localeCompare(productName(b), 'es'));
  const label = (x: Product) => productName(x) + (x.variant ? ` · ${x.variant}` : '');
  const msg = h('p', { class: 'muted' });

  const form = h('div', { class: 'card form' });
  const preview = h('div', {});
  const productsBox = h('div', {});

  const paintPreview = () => {
    preview.replaceChildren(
      h('div', { class: 'promo-prev', style: `background:${p.bgHex};color:${p.fgHex}` },
        h('small', { style: `color:${p.accentHex};font-weight:800;letter-spacing:.12em;text-transform:uppercase` }, `${styleOf(p.style).emoji} ${promoName(p)}`),
        h('div', { style: 'font-size:34px;font-weight:900;line-height:1' }, badgeText(p)),
        h('div', { style: 'opacity:.9' }, p.headline))
    );
  };

  const text = (lbl: string, key: 'name' | 'headline' | 'details' | 'badge', area = false, hint?: string): HTMLElement => {
    const input = area ? h('textarea', { rows: 2 }) : h('input', { type: 'text' });
    input.value = String(p[key] ?? '');
    input.addEventListener('input', () => {
      (p[key] as string) = input.value;
      paintPreview();
    });
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, lbl), input, hint ? h('small', { class: 'muted' }, hint) : null);
  };
  const check = (lbl: string, key: 'enabled' | 'showCountdown' | 'offersFirst'): HTMLElement =>
    h('label', { class: 'field check' }, h('input', { type: 'checkbox', checked: p[key], onchange: (e: Event) => ((p[key] as boolean) = (e.target as HTMLInputElement).checked) }), h('span', {}, lbl));
  const color = (lbl: string, key: 'bgHex' | 'fgHex' | 'accentHex'): HTMLElement =>
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, lbl), h('input', { type: 'color', value: p[key].slice(0, 7), oninput: (e: Event) => { (p[key] as string) = (e.target as HTMLInputElement).value.toUpperCase(); paintPreview(); } }));

  const paintForm = () => {
    const style = h('select', {}, ...PROMO_STYLES.map((s) => h('option', { value: s.id }, `${s.emoji} ${s.label}`)));
    style.value = p.style;
    style.addEventListener('change', () => {
      applyStyle(p, style.value as PromoStyle);
      paintForm();
    });
    const scope = h('select', {}, ...([['all', 'Toda la tienda'], ['categories', 'Categorías'], ['products', 'Productos elegidos']] as [PromoScope, string][]).map(([v, t]) => h('option', { value: v }, t)));
    scope.value = p.scope;
    scope.addEventListener('change', () => {
      p.scope = scope.value as PromoScope;
      paintForm();
    });
    const start = h('input', { type: 'datetime-local', value: toLocal(p.start), oninput: (e: Event) => { p.start = fromLocal((e.target as HTMLInputElement).value) ?? p.start; } });
    const end = h('input', { type: 'datetime-local', value: toLocal(p.end), disabled: p.end === null, oninput: (e: Event) => { p.end = fromLocal((e.target as HTMLInputElement).value); } });
    const noEnd = h('input', {
      type: 'checkbox',
      checked: p.end === null,
      onchange: (e: Event) => {
        const on = (e.target as HTMLInputElement).checked;
        if (on) p.end = null;
        else {
          const d = new Date(p.start);
          d.setDate(d.getDate() + 7);
          p.end = d.toISOString().replace(/\.\d{3}Z$/, 'Z');
        }
        paintForm();
      }
    });
    const percent = h('input', { type: 'text', inputmode: 'decimal', value: String(p.percent), oninput: (e: Event) => { p.percent = toNum((e.target as HTMLInputElement).value); paintPreview(); paintProducts(); } });

    const cats = [...new Set(prods.map((x) => x.category.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
    const catBox = p.scope === 'categories'
      ? h('div', { class: 'chips' }, ...(cats.length ? cats : ['(sin categorías en tus productos)']).map((c) =>
          h('button', { class: p.categories.includes(c) ? 'chip active' : 'chip', type: 'button', onclick: () => {
            p.categories = p.categories.includes(c) ? p.categories.filter((x) => x !== c) : [...p.categories, c];
            paintForm();
          } }, c)))
      : null;

    form.replaceChildren(
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Estilo'), style),
      preview,
      text('Nombre', 'name'), text('Titular', 'headline'), text('Condiciones (letra pequeña)', 'details', true),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Descuento (%)'), percent),
      text('Texto de la cinta', 'badge', false, 'Vacío: «-20 %».'),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Empieza'), start),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Termina'), end),
      h('label', { class: 'field check' }, noEnd, h('span', {}, 'Sin fecha de fin')),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Días antes con «Muy pronto»'), h('input', { type: 'text', inputmode: 'numeric', value: String(p.teaserDays), oninput: (e: Event) => { p.teaserDays = Math.max(0, Math.round(toNum((e.target as HTMLInputElement).value))); } })),
      check('Activada', 'enabled'), check('Mostrar cuenta atrás', 'showCountdown'), check('Productos en oferta primero', 'offersFirst'),
      h('div', { class: 'three' }, color('Fondo', 'bgHex'), color('Texto', 'fgHex'), color('Realce', 'accentHex')),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Se aplica a'), scope),
      ...(catBox ? [catBox] : [])
    );
    paintPreview();
    paintProducts();
  };

  // Imagen
  const imgBox = h('div', {});
  const paintImg = () => {
    imgBox.replaceChildren(
      p.image ? imageEl(p.image, 'cover-prev') : h('p', { class: 'muted' }, 'Sin imagen: se usa el icono del estilo.'),
      h('div', { class: 'toolbar' },
        h('label', { class: 'btn small' }, 'Elegir imagen', h('input', {
          type: 'file', accept: 'image/*', hidden: true,
          onchange: async (e: Event) => {
            const f = (e.target as HTMLInputElement).files?.[0];
            if (!f) return;
            msg.textContent = 'Subiendo imagen…';
            try {
              p.image = await uploadBlob(`img/promos/${p.id}.jpg`, await jpegFlat(f, 1600, 0.8));
              await save('promotion', p, p.id);
              msg.textContent = '';
              paintImg();
            } catch (err) {
              msg.textContent = `No se pudo subir la imagen: ${(err as Error).message}`;
            }
          }
        })),
        p.image ? h('button', { class: 'btn small danger', type: 'button', onclick: () => { p.image = null; paintImg(); } }, 'Quitar') : null)
    );
  };

  // Productos
  const search = { q: '' };
  const paintProducts = () => {
    const inside = prods.filter((x) => appliesTo(p, x));
    productsBox.replaceChildren(
      h('h3', {}, `Productos en oferta (${inside.length})`),
      ...(inside.length ? inside.map((x) => {
        const offer = promoUnitPrice(p, x, 1);
        const over = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'Precio propio', value: p.priceOverrides[x.id] ? String(p.priceOverrides[x.id]) : '',
          onchange: (e: Event) => {
            const v = toNum((e.target as HTMLInputElement).value);
            if (v > 0) p.priceOverrides[x.id] = v;
            else delete p.priceOverrides[x.id];
            paintProducts();
          } });
        return h('div', { class: 'card' },
          h('div', { class: 'line' }, h('strong', {}, label(x)), h('button', { class: 'btn small danger', type: 'button', onclick: () => { setProduct(p, x, false); paintProducts(); } }, 'Quitar')),
          h('div', { class: 'line' }, h('span', {}, eur(x.salePrice) + ' →'), h('strong', {}, offer !== null ? eur(offer) : 'sin rebaja')),
          h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Precio de oferta propio (con IVA, opcional)'), over));
      }) : [h('p', { class: 'empty' }, 'Ningún producto entra en esta oferta.')]),
      h('h3', {}, 'Añadir producto'),
      h('input', { type: 'search', class: 'search', placeholder: 'Buscar…', value: search.q, oninput: (e: Event) => { search.q = (e.target as HTMLInputElement).value; paintProductsList(); } }),
      outsideList
    );
    paintProductsList();
    function paintProductsList() {
      outsideList.replaceChildren(...outside2().slice(0, 40).map((x) =>
        h('button', { class: 'row', type: 'button', onclick: () => { setProduct(p, x, true); paintProducts(); } },
          h('span', { class: 'row-main' }, h('strong', {}, label(x)), h('small', {}, eur(x.salePrice))), h('span', { class: 'row-side' }, '＋'))));
    }
    function outside2() {
      return prods.filter((x) => !appliesTo(p, x) && norm(label(x)).includes(norm(search.q)));
    }
  };
  const outsideList = h('div', { class: 'list' });

  paintForm();
  paintImg();

  const saveBtn = h('button', { class: 'btn primary', type: 'button' }, 'Guardar') as HTMLButtonElement;
  saveBtn.addEventListener('click', async () => {
    saveBtn.disabled = true;
    await save('promotion', p, p.id);
    msg.textContent = 'Guardado. Para que se vea en la web, vuelve a publicar los catálogos (Más › Catálogos › Actualizar toda la web).';
    saveBtn.disabled = false;
  });

  return h(
    'section',
    { 'data-editor': '' },
    h('header', { class: 'page-head' }, h('a', { class: 'btn', href: '#/mas/ofertas' }, '‹ Ofertas'), h('h1', {}, 'Oferta')),
    form,
    h('h3', {}, 'Imagen del banner'), h('div', { class: 'card' }, imgBox),
    productsBox,
    h('div', { class: 'card' }, msg, h('div', { class: 'sheet-actions' }, saveBtn),
      h('button', {
        class: 'btn danger block', type: 'button',
        onclick: async () => {
          if (!confirm('¿Borrar esta oferta?')) return;
          await removeWithUndo(p.id, 'Oferta borrada');
          location.hash = '#/mas/ofertas';
        }
      }, 'Borrar oferta'))
  );
}
