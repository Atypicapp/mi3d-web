import { settings } from '../data';
import { imageEl } from '../files';
import { catalogContact, catalogLink, catalogOf, catalogSections, catalogTitle, QR_LABELS } from '../catalogs';
import { allPromotions, appliesTo, badgeText, endMs, isLive, promoName } from '../promos';
import { productsById } from '../catalogs';
import { qrSvg } from '../qr';
import { isLoaded, list } from '../store';
import { h } from '../ui';

/** Catálogo en hojas A4: se imprime o se guarda como PDF desde el navegador (como los presupuestos). */
export function catalogPdfView(id: string): HTMLElement {
  if (!isLoaded()) return h('section', {}, h('p', { class: 'empty' }, 'Cargando…'));
  const stored = list('catalog').find((d) => d.id === id);
  const c = stored ? catalogOf(stored.data as never) : undefined;
  if (!c) return h('section', {}, h('p', { class: 'empty' }, 'No encuentro ese catálogo.'), h('a', { class: 'btn', href: '#/mas/catalogos' }, 'Volver'));
  const s = settings() as Record<string, any>;
  const studio = String(s.studioName ?? '');
  const accent = /^#[0-9a-f]{6}$/i.test(String(s.tintHex ?? '')) ? String(s.tintHex) : '#E8590C';
  const link = c.qrLink === 'none' ? '' : catalogLink(c);
  const contact = catalogContact().join('  ·  ');
  const prods = productsById();
  const live = allPromotions().filter((p) => isLive(p) && c.productIDs.some((pid) => { const pr = prods.get(pid); return pr ? appliesTo(p, pr) : false; }));
  const logoRef = typeof s.logoData === 'string' ? (s.logoData as string) : '';

  const entryCard = (e: ReturnType<typeof catalogSections>[number]['entries'][number]): HTMLElement =>
    h('article', { class: c.layout === 'grid' ? 'cp-card' : 'cp-row' },
      e.imageRef ? imageEl(e.imageRef, 'cp-img') : h('div', { class: 'cp-img' }),
      h('div', { class: 'cp-text' },
        h('strong', {}, e.name),
        e.variant ? h('span', { class: 'cp-var' }, e.variant) : null,
        e.text ? h('span', { class: 'cp-desc' }, e.text) : null,
        e.price ? h('span', { class: 'cp-price' }, e.price) : null,
        e.volumeText ? h('span', { class: 'cp-vol' }, e.volumeText) : null));

  const sections = catalogSections(c).map((sec) =>
    h('section', { class: 'cp-sec' },
      sec.title ? h('h2', {}, sec.title) : null,
      h('div', { class: c.layout === 'grid' ? 'cp-grid' : 'cp-list' }, ...sec.entries.map(entryCard))));

  const qrBox = link ? h('div', { class: 'cp-qr' }) : null;
  if (qrBox) {
    qrBox.innerHTML = qrSvg(link, 92);
    qrBox.append(h('small', {}, QR_LABELS[c.qrLink]));
  }

  return h('section', { class: 'cp-wrap', style: `--cp-accent:${accent}` },
    h('header', { class: 'page-head no-print' },
      h('a', { class: 'btn', href: `#/mas/catalogos/${c.id}` }, '‹ Catálogo'),
      h('div', { class: 'head-actions' }, h('button', { class: 'btn primary', type: 'button', onclick: () => window.print() }, 'Imprimir / guardar PDF'))),
    h('p', { class: 'muted no-print' }, 'En el cuadro de impresión elige «Guardar como PDF». Tamaño A4, sin márgenes añadidos.'),
    h('div', { class: 'cp-sheet' },
      c.coverImage ? imageEl(c.coverImage, 'cp-cover') : null,
      h('div', { class: 'cp-head' },
        logoRef ? imageEl(logoRef, 'cp-logo') : null,
        h('div', { class: 'cp-title' },
          studio ? h('small', {}, studio.toUpperCase()) : null,
          h('h1', {}, catalogTitle(c)),
          c.subtitle ? h('p', {}, c.subtitle) : null),
        qrBox),
      ...live.map((p) => h('div', { class: 'cp-offer', style: `background:${p.bgHex};color:${p.fgHex}` },
        h('div', {}, h('strong', { style: `color:${p.accentHex}` }, promoName(p).toUpperCase()), h('span', {}, p.headline), endMs(p) ? h('small', {}, 'Hasta el ' + new Date(endMs(p)).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })) : null),
        h('b', {}, badgeText(p)))),
      c.intro ? h('p', { class: 'cp-intro' }, c.intro) : null,
      ...sections,
      c.footer ? h('p', { class: 'cp-note' }, c.footer) : null,
      contact ? h('footer', { class: 'cp-foot' }, contact) : null));
}
