import {
  catalogSections, catalogTitle, cleanHandle, instagramProfile, orderHashtag, productImageRef, productsById, tiktokProfile, webAddress, whatsappNumber,
  type Catalog
} from './catalogs';
import { settings } from './data';
import { fileBlob } from './files';
import { allPromotions, appliesTo, badgeText, endMs, isFinished, promoName, promoUnitPrice, startMs, styleOf, type Promotion } from './promos';
import { volumeText } from './catalogs';
import type { Product } from './sales';

// Generador de la página web de los catálogos: mismo diseño y mismo formato de pedido que la
// app de iPhone, para que las páginas publicadas desde cualquiera de las dos convivan.

export const esc = (t: string): string =>
  String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '<br>');

// -- Imágenes ---------------------------------------------------------------------------------------

/** Reduce una imagen y la pasa a JPEG sobre el gris claro del marco (las miniaturas del 3MF son transparentes). */
export async function jpegFlat(blob: Blob, maxSide: number, quality = 0.72): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * k));
  const h = Math.max(1, Math.round(bmp.height * k));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f2f2f4';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return await new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('No se pudo preparar la imagen.'))), 'image/jpeg', quality));
}

/** Archivos que acompañan a la página (fotos). El nombre sale del contenido: solo se suben si cambian. */
export class WebAssets {
  files = new Map<string, Uint8Array>();
  constructor(public prefix: string) {}

  async add(bytes: Uint8Array, ext: string): Promise<string> {
    const digest = await crypto.subtle.digest('SHA-1', bytes as BufferSource);
    const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 20);
    const name = `assets/${hex}.${ext}`;
    this.files.set(name, bytes);
    return this.prefix + name;
  }

  /** Imagen guardada (referencia a Storage) → archivo de la web. Devuelve null si no hay imagen o no se pudo leer. */
  async image(ref: string | null | undefined, maxSide: number, quality = 0.72): Promise<string | null> {
    try {
      const blob = await fileBlob(ref);
      if (!blob) return null;
      const jpg = await jpegFlat(blob, maxSide, quality);
      return await this.add(new Uint8Array(await jpg.arrayBuffer()), 'jpg');
    } catch {
      return null;
    }
  }

  async logo(): Promise<string | null> {
    const ref = (settings() as Record<string, unknown>).logoData as string | undefined;
    try {
      const blob = await fileBlob(ref);
      if (!blob) return null;
      const bmp = await createImageBitmap(blob);
      const k = Math.min(1, 260 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bmp.width * k));
      canvas.height = Math.max(1, Math.round(bmp.height * k));
      canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      bmp.close();
      const png = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
      return png ? await this.add(new Uint8Array(await png.arrayBuffer()), 'png') : null;
    } catch {
      return null;
    }
  }
}

// -- Piezas de la página ------------------------------------------------------------------------

const S = (): Record<string, any> => settings() as unknown as Record<string, any>;

function contactButtons(): string {
  const s = S();
  let out = '';
  const ig = instagramProfile(String(s.instagram ?? ''));
  if (ig) out += `<a class="pill" href="${esc(ig)}">Instagram</a>`;
  const wa = whatsappNumber(String(s.phone ?? ''));
  if (wa) out += `<a class="pill" href="https://wa.me/${wa}">WhatsApp</a>`;
  const tt = tiktokProfile(String(s.tiktok ?? ''));
  if (tt) out += `<a class="pill" href="${esc(tt)}">TikTok</a>`;
  if (s.email) out += `<a class="pill" href="mailto:${esc(String(s.email))}">Email</a>`;
  const w = webAddress(String(s.website ?? ''));
  if (w) out += `<a class="pill" href="${esc(w)}">Web</a>`;
  return out ? `<nav class="contact">${out}</nav>` : '';
}

function orderBar(): string {
  const s = S();
  const phone = whatsappNumber(String(s.phone ?? '')) ?? '';
  const ig = cleanHandle(String(s.instagram ?? ''));
  let x =
    '<div id="bar" hidden><div class="sum"><button type="button" id="toggle" class="link"><b id="units">0 piezas</b> · ver pedido</button><span><span id="total"></span><span id="saved"></span></span></div>';
  x +=
    '<div id="panel" hidden><div id="list"></div><textarea id="notes" rows="2" placeholder="Notas para el pedido (opcional): fecha que lo necesitas, envío…"></textarea></div>';
  x += '<input id="who" type="text" placeholder="Tu nombre" autocomplete="name"><div class="send">';
  if (phone) x += '<button type="button" class="btn" data-to="wa">WhatsApp</button>';
  if (ig) x += '<button type="button" class="btn" data-to="ig">Instagram</button>';
  if (s.email) x += '<button type="button" class="btn ghost" data-to="mail">Email</button>';
  x += '<button type="button" class="btn ghost" data-to="copy">Copiar</button></div><p id="msg"></p></div>';
  x += '<div id="toast" class="toast" hidden role="status"></div>';
  return x;
}

function scriptTag(catTitle: string): string {
  const s = S();
  const cfg = {
    cat: catTitle,
    cur: String(s.currencyCode ?? 'EUR'),
    phone: whatsappNumber(String(s.phone ?? '')) ?? '',
    ig: cleanHandle(String(s.instagram ?? '')),
    mail: String(s.email ?? ''),
    tag: orderHashtag(),
    cz: {},
    ph: {}
  };
  const json = JSON.stringify(cfg).replace(/<\//g, '<\\/');
  return `(function(){var CFG=${json};\n${CART_JS}\n})();`;
}

function page(title: string, accent: string, body: string, script: string): string {
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="${esc(accent)}">
<title>${esc(title)}</title>
<style>${css(accent)}</style></head>
<body><main>
${body}
</main>
<script>
${script}
</script>
</body></html>
`;
}

const accentOf = (): string => String(S().tintHex || '#F28C28');

/** Página de un catálogo. Las fotos van como archivos aparte (../assets/…). */
export async function catalogHTML(c: Catalog, assets: WebAssets, hasSite: boolean): Promise<string> {
  const s = S();
  let body = '';
  const cover = c.coverImage ? await assets.image(c.coverImage, 1400, 0.78) : null;
  if (cover) body += `<img class="cover" src="${esc(cover)}" alt="">`;
  if (hasSite) body += '<a class="back" href="../">‹ Todos los catálogos</a>';
  body += '<header class="top">';
  if (!cover) {
    const logo = await assets.logo();
    if (logo) body += `<img class="logo" src="${esc(logo)}" alt="">`;
  }
  if (s.studioName) body += `<p class="studio">${esc(String(s.studioName))}</p>`;
  body += `<h1>${esc(catalogTitle(c))}</h1>`;
  if (c.subtitle) body += `<p class="sub">${esc(c.subtitle)}</p>`;
  if (c.intro) body += `<p class="intro">${esc(c.intro)}</p>`;
  body += contactButtons();
  body += '</header>';

  const sections = catalogSections(c);
  const groupCount = new Map<string, number>();
  for (const sec of sections) for (const e of sec.entries) if (e.group) groupCount.set(e.group, (groupCount.get(e.group) ?? 0) + 1);

  const prods = productsById();
  const code = String(s.currencyCode ?? 'EUR');
  const catProducts = c.productIDs.map((id) => prods.get(id)).filter((p): p is Product => !!p);
  const promos = c.showPrices ? livePromos().filter((promo) => catProducts.some((p) => appliesTo(promo, p))) : [];
  body += await promoBanners(promos, assets, 'Ver ofertas');
  const withChips = sections.length > 1 && sections.every((x) => x.title);
  body += `<nav class="chips" id="chips"${withChips || promos.length ? '' : ' hidden'}>`;
  if (withChips) sections.forEach((sec, i) => (body += `<a href="#s${i}">${esc(sec.title)}</a>`));
  body += '</nav>';

  for (let si = 0; si < sections.length; si++) {
    const sec = sections[si];
    if (sec.title) body += `<h2 class="section" id="s${si}">${esc(sec.title)}</h2>`;
    body += `<div class="${c.layout === 'grid' ? 'grid' : 'list'}">`;
    for (const e of sec.entries) {
      const ref = e.sku ? ` (Ref. ${e.sku})` : '';
      const tiers = e.tiers.map((t) => `[${t.min},${t.unit}]`).join(',');
      body += `<article class="card" data-pid="${esc(e.id)}" data-name="${esc(e.name + (e.variant ? ' ' + e.variant : ''))}" data-ref="${esc(ref)}" data-price="${e.priceValue}" data-tiers="[${tiers}]" data-vg="${esc(e.group)}" data-offers="${esc(prods.get(e.id) && c.showPrices ? offerData(prods.get(e.id)!, promos, code) : '[]')}">`;
      const img = await assets.image(e.imageRef, 640);
      body += '<div class="frame"><span class="ribbon" hidden></span>' + (img ? `<img src="${esc(img)}" alt="${esc(e.name)}" loading="lazy">` : '<div class="ph"></div>') + '</div>';
      body += `<div class="info"><h3>${esc(e.name)}</h3>`;
      if (e.variant) body += `<p class="var">${esc(e.variant)}</p>`;
      if (e.text) body += `<p class="desc">${esc(e.text)}</p>`;
      if (e.price) body += `<p class="price"><s class="was" hidden></s><span class="now"${c.pricesFrom ? ' data-from="1"' : ''}>${esc(e.price)}</span></p><p class="save" hidden></p>`;
      if (e.volumeText) {
        const shared = e.group && (groupCount.get(e.group) ?? 0) > 1;
        body += `<span class="vol"><span class="vt">${esc(e.volumeText)}</span>${shared ? `<br>Se suma con otros modelos «${esc(e.group)}»` : ''}</span>`;
      }
      if (c.orderForm) {
        body +=
          '<div class="bottom"><div class="qty"><button type="button" class="minus" aria-label="Quitar uno">−</button><span class="n">0</span><button type="button" class="plus" aria-label="Añadir uno">+</button></div>' +
          '<input class="opt" type="text" placeholder="Color o detalle" hidden></div>';
      }
      body += '</div></article>';
    }
    body += '</div>';
  }
  if (c.footer) body += `<footer class="note">${esc(c.footer)}</footer>`;
  let script = '';
  if (c.orderForm) body += orderBar();
  if (c.orderForm || promos.length) script = scriptTag(catalogTitle(c));
  return page(catalogTitle(c) + (s.studioName ? ` · ${s.studioName}` : ''), accentOf(), body, script);
}

/** Portada del estudio con todos los catálogos publicados. */
export async function siteHTML(catalogs: Catalog[], assets: WebAssets): Promise<string> {
  const s = S();
  let body = '<header class="top">';
  const logo = await assets.logo();
  if (logo) body += `<img class="logo" src="${esc(logo)}" alt="">`;
  body += `<h1>${esc(String(s.studioName || 'Catálogos'))}</h1>`;
  if (s.webIntro) body += `<p class="sub">${esc(String(s.webIntro))}</p>`;
  body += contactButtons();
  body += '</header>';
  const prodsAll = productsById();
  const siteIds = new Set(catalogs.flatMap((c) => c.productIDs));
  const sitePromos = livePromos().filter((promo) => [...prodsAll.values()].some((p) => siteIds.has(p.id) && !p.archived && appliesTo(promo, p)));
  body += await promoBanners(sitePromos, assets, 'Ver catálogos');
  if (!catalogs.length) {
    body += '<p class="empty">Muy pronto, nuevos catálogos.</p>';
  } else {
    body += '<h2 class="section">Catálogos</h2><div class="cats">';
    const prods = prodsAll;
    for (const c of catalogs) {
      let ref: string | null | undefined = c.coverImage;
      if (!ref) for (const id of c.productIDs) {
        const p = prods.get(id);
        const r = p ? productImageRef(p) : null;
        if (r) {
          ref = r;
          break;
        }
      }
      const img = await assets.image(ref, 720, 0.7);
      const ids = new Set(c.productIDs);
      const windows = sitePromos.filter((promo) => [...prodsAll.values()].some((p) => ids.has(p.id) && appliesTo(promo, p))).map((promo) => [startMs(promo), endMs(promo)]);
      body += `<a class="cat card" href="${esc(c.webSlug)}/" data-promo="${esc(JSON.stringify(windows))}"><div class="frame"><span class="ribbon" hidden>Ofertas</span>${img ? `<img src="${esc(img)}" alt="">` : '<div class="ph"></div>'}</div>`;
      body += `<div class="info"><h3>${esc(catalogTitle(c))}</h3>`;
      if (c.subtitle) body += `<p class="var">${esc(c.subtitle)}</p>`;
      body += `<p class="go">${c.productIDs.length} productos · Ver catálogo →</p></div></a>`;
    }
    body += '</div>';
  }
  let script = '';
  if (catalogs.some((c) => c.orderForm)) body += orderBar();
  if (catalogs.some((c) => c.orderForm) || sitePromos.length) script = scriptTag('');
  return page(String(s.studioName || 'Catálogos'), accentOf(), body, script);
}


// -- Ofertas -----------------------------------------------------------------------------------------

/** Ofertas de un producto para la página (la página elige la que está en fechas). */
function offerData(p: Product, promos: Promotion[], code: string): string {
  const out: Record<string, unknown>[] = [];
  for (const promo of promos) {
    const price = promoUnitPrice(promo, p, 1);
    if (price === null) continue;
    const tiers = p.volumePrices.filter((t) => t.price > 0).sort((a, b) => a.minQuantity - b.minQuantity);
    const offerTiers: number[][] = [];
    const offered: Product = { ...p, volumePrices: [] };
    for (const t of tiers) {
      const unit = t.isPack ? t.price / Math.max(t.minQuantity, 1) : t.price;
      const u = promoUnitPrice(promo, p, t.minQuantity) ?? unit;
      offerTiers.push([t.minQuantity, u]);
      offered.volumePrices.push({ id: t.id, minQuantity: t.minQuantity, price: t.isPack ? u * t.minQuantity : u, isPack: t.isPack });
    }
    out.push({ s: startMs(promo), e: endMs(promo), p: price, t: offerTiers, b: badgeText(promo), n: promoName(promo), v: volumeText(offered, code), bg: promo.bgHex, fg: promo.fgHex, f: promo.offersFirst });
  }
  return out.length ? JSON.stringify(out) : '[]';
}

/** Banners de las ofertas (ocultos: la página muestra «Muy pronto» o la oferta según la fecha). */
async function promoBanners(promos: Promotion[], assets: WebAssets, cta: string): Promise<string> {
  let x = '';
  for (const promo of [...promos].sort((a, b) => startMs(a) - startMs(b))) {
    const teaser = startMs(promo) - Math.max(0, promo.teaserDays) * 86400000;
    x += `<section class="promo" hidden data-s="${startMs(promo)}" data-e="${endMs(promo)}" data-t="${teaser}" data-cd="${promo.showCountdown ? 1 : 0}" style="--pbg:${esc(promo.bgHex)};--pfg:${esc(promo.fgHex)};--pacc:${esc(promo.accentHex)}">`;
    const src = promo.image ? await assets.image(promo.image, 1600, 0.78) : null;
    x += src ? `<img class="promo-img" src="${esc(src)}" alt="">` : `<span class="promo-e" aria-hidden="true">${styleOf(promo.style).emoji}</span>`;
    x += `<div class="promo-in"><p class="promo-k">${esc(promoName(promo))}<span class="promo-soon">Muy pronto</span></p>`;
    x += `<p class="promo-b">${esc(badgeText(promo))}</p>`;
    if (promo.headline) x += `<p class="promo-h">${esc(promo.headline)}</p>`;
    x += `<p class="promo-c"></p><button type="button" class="promo-go">${esc(cta)}</button>`;
    x += `<p class="promo-d">${esc(promo.details)}</p></div></section>`;
  }
  return x;
}

const livePromos = (): Promotion[] => allPromotions().filter((p) => p.enabled && !isFinished(p));

// -- Diseño ---------------------------------------------------------------------------------------

function css(accent: string): string {
  return `:root{--a:${accent};--a-soft:color-mix(in srgb,var(--a) 12%,transparent);
  --bg:#f5f5f7;--fg:#1d1d1f;--muted:#6e6e73;--card:#ffffff;--line:rgba(0,0,0,.08);--frame:#f2f2f4;
  --shadow:0 1px 2px rgba(0,0,0,.04),0 8px 24px rgba(0,0,0,.06);color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--bg:#101013;--fg:#f5f5f7;--muted:#98989f;--card:#1c1c21;--line:rgba(255,255,255,.08);--frame:#f2f2f4;
  --shadow:0 1px 2px rgba(0,0,0,.3),0 10px 30px rgba(0,0,0,.35)}}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
body{margin:0;font-family:-apple-system,BlinkMacSystemFont,system-ui,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--fg);line-height:1.45;
  background-image:radial-gradient(60rem 26rem at 50% -8rem,var(--a-soft),transparent 70%);background-repeat:no-repeat;min-height:100vh}
main{max-width:980px;margin:0 auto;padding:max(28px,env(safe-area-inset-top)) 16px 150px}
header.top{text-align:center;margin:0 auto 22px;max-width:640px}
.cover{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:22px;display:block;margin:0 0 22px;box-shadow:var(--shadow)}
.logo{width:84px;height:84px;object-fit:contain;display:block;margin:0 auto 12px;border-radius:50%}
.studio{color:var(--a);font-weight:700;letter-spacing:.14em;text-transform:uppercase;font-size:.74rem;margin:0 0 4px}
h1{font-size:clamp(1.7rem,6vw,2.4rem);line-height:1.12;margin:0;letter-spacing:-.02em;font-weight:800}
.sub{color:var(--muted);margin:6px 0 0;font-size:1.02rem}
.intro{max-width:600px;margin:14px auto 0;color:var(--fg);opacity:.85}
.contact{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin:18px 0 6px}
.pill{display:inline-flex;align-items:center;gap:6px;text-decoration:none;color:var(--a);border:1.5px solid color-mix(in srgb,var(--a) 45%,transparent);
  padding:7px 15px;border-radius:999px;font-weight:600;font-size:.88rem;background:var(--card)}
h2.section{font-size:.8rem;text-transform:uppercase;letter-spacing:.12em;color:var(--muted);margin:30px 2px 12px;display:flex;align-items:center;gap:12px;scroll-margin-top:64px}
h2.section::after{content:"";flex:1;height:1px;background:var(--line)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px}
.list{display:flex;flex-direction:column;gap:12px}
.card{background:var(--card);border-radius:20px;box-shadow:var(--shadow);border:1px solid var(--line);display:flex;flex-direction:column;overflow:hidden}
.list .card{flex-direction:row}
.frame{margin:8px 8px 0;border-radius:14px;overflow:hidden;background:var(--frame);aspect-ratio:1}
.list .frame{width:118px;flex:none;margin:8px 0 8px 8px}
.frame img,.frame .ph{width:100%;height:100%;object-fit:cover;display:block}
.ph{background:linear-gradient(135deg,var(--frame),color-mix(in srgb,var(--a) 18%,var(--frame)))}
.info{padding:10px 12px 12px;display:flex;flex-direction:column;flex:1;min-width:0}
h3{font-size:.98rem;line-height:1.25;margin:0;font-weight:650;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:2.5em}
.var{color:var(--muted);font-size:.82rem;margin:2px 0 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.desc{font-size:.85rem;margin:6px 0 0;color:var(--muted)}
.price{color:var(--fg);font-weight:800;font-size:1.08rem;margin:8px 0 0}
.vol{font-size:.74rem;font-weight:600;color:var(--a);background:var(--a-soft);padding:4px 8px;border-radius:8px;margin-top:6px;line-height:1.3;align-self:flex-start}
.bottom{margin-top:auto;padding-top:10px}
.qty{display:flex;align-items:center;justify-content:space-between;border:1px solid var(--line);border-radius:999px;padding:3px;background:var(--bg)}
.qty button{width:34px;height:34px;border-radius:50%;border:0;background:transparent;color:var(--fg);font-size:1.2rem;font-weight:600;font-family:inherit;line-height:1}
.qty .plus{background:var(--a);color:#fff}
.qty .n{min-width:24px;text-align:center;font-weight:700;font-variant-numeric:tabular-nums}
.card.on{border-color:var(--a);box-shadow:0 0 0 1.5px var(--a),var(--shadow)}
.card.on .qty{border-color:color-mix(in srgb,var(--a) 40%,transparent)}
.opt{width:100%;margin-top:8px;padding:9px 11px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--fg);font:inherit;font-size:16px}
footer.note{margin:28px auto 0;max-width:640px;text-align:center;color:var(--muted);font-size:.9rem}
#bar{position:fixed;left:50%;transform:translateX(-50%);bottom:max(12px,env(safe-area-inset-bottom));width:min(540px,calc(100% - 20px));
  padding:12px;border-radius:22px;background:color-mix(in srgb,var(--card) 88%,transparent);-webkit-backdrop-filter:blur(20px) saturate(160%);backdrop-filter:blur(20px) saturate(160%);
  border:1px solid var(--line);box-shadow:0 12px 40px rgba(0,0,0,.18);z-index:10}
#bar[hidden]{display:none}
#bar .sum{display:flex;justify-content:space-between;align-items:baseline;margin:0 4px 8px}
#bar .sum span{font-weight:800}
#who{width:100%;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--fg);font:inherit;font-size:16px;margin-bottom:8px}
#bar .send{display:flex;gap:8px}
.btn{flex:1;padding:11px 8px;border:0;border-radius:12px;background:var(--a);color:#fff;font:inherit;font-weight:700;font-size:.9rem;cursor:pointer}
.btn.ghost{background:var(--a-soft);color:var(--a)}
#msg{margin:6px 0 0;font-size:.82rem;color:var(--muted);text-align:center}
#msg:empty{display:none}
.cats{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:16px}
a.cat{text-decoration:none;color:inherit}
a.cat .frame{aspect-ratio:16/10}
a.cat h3{min-height:0}
a.cat .go{color:var(--a);font-weight:700;font-size:.88rem;margin:6px 0 0}
.empty{text-align:center;color:var(--muted);padding:24px}
.back{display:inline-flex;align-items:center;gap:4px;text-decoration:none;color:var(--a);font-weight:600;font-size:.92rem;margin:0 0 10px;padding:6px 2px}
.link{background:none;border:0;padding:0;color:inherit;font:inherit;cursor:pointer;text-align:left}
#toggle{color:var(--fg)}
#list{max-height:38vh;overflow:auto;margin:0 0 10px;border-top:1px solid var(--line);border-bottom:1px solid var(--line);padding:6px 0}
#list .row{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:6px 4px;font-size:.9rem}
#list .row small{color:var(--muted)}
#list .row button{border:0;background:var(--a-soft);color:var(--a);width:28px;height:28px;border-radius:50%;flex:none;font-size:.8rem}
#list .rtxt{min-width:0}
#list .sub{display:block;color:var(--muted);font-size:.8rem;line-height:1.35;margin-top:2px}
#list .racts{display:flex;gap:6px;flex:none}
#clear{color:var(--muted);font-size:.85rem;margin:6px 4px 0}
.chips{position:sticky;top:0;z-index:5;display:flex;gap:8px;overflow-x:auto;padding:10px 2px;margin:0 -2px;scrollbar-width:none;
  background:color-mix(in srgb,var(--bg) 82%,transparent);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
.chips[hidden]{display:none}
.chips::-webkit-scrollbar{display:none}
.chips a{flex:none;text-decoration:none;color:var(--fg);background:var(--card);border:1px solid var(--line);padding:7px 14px;border-radius:999px;font-weight:600;font-size:.85rem}
#panel[hidden]{display:none}
#notes{width:100%;padding:10px 12px;border-radius:12px;border:1px solid var(--line);background:var(--bg);color:var(--fg);font:inherit;font-size:16px;margin:0 0 10px;resize:vertical}
.toast{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(max(12px,env(safe-area-inset-bottom)) + 150px);background:var(--fg);color:var(--bg);padding:9px 16px;border-radius:999px;font-weight:600;font-size:.88rem;z-index:40}
.toast[hidden]{display:none}
.promo{position:relative;border-radius:22px;overflow:hidden;margin:0 0 18px;background:var(--pbg);color:var(--pfg);box-shadow:var(--shadow);min-height:180px;display:flex;align-items:center}
.promo[hidden]{display:none}
.promo-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.promo-img+.promo-in{background:linear-gradient(90deg,color-mix(in srgb,var(--pbg) 92%,transparent) 35%,color-mix(in srgb,var(--pbg) 20%,transparent))}
.promo-e{position:absolute;right:12px;top:50%;transform:translateY(-50%);font-size:120px;opacity:.2;line-height:1;pointer-events:none}
.promo-in{position:relative;padding:22px 22px 20px;width:100%}
.promo-k{margin:0;color:var(--pacc);font-weight:800;letter-spacing:.14em;text-transform:uppercase;font-size:.78rem}
.promo-soon{display:none;margin-left:8px;background:var(--pacc);color:var(--pbg);padding:2px 7px;border-radius:6px;letter-spacing:.06em}
.promo.soon .promo-soon{display:inline-block}
.promo-b{margin:4px 0 0;font-size:clamp(2.6rem,13vw,3.8rem);font-weight:900;line-height:.95;letter-spacing:-.03em}
.promo-h{margin:8px 0 0;font-weight:650;opacity:.92;max-width:30ch;line-height:1.3}
.promo-c{display:inline-block;margin:14px 8px 0 0;padding:7px 12px;border-radius:999px;background:color-mix(in srgb,var(--pfg) 15%,transparent);font-weight:750;font-size:.86rem;font-variant-numeric:tabular-nums}
.promo-c:empty{display:none}
.promo-go{display:inline-block;margin:14px 0 0;padding:9px 18px;border:0;border-radius:999px;background:var(--pacc);color:var(--pbg);font:inherit;font-weight:800;font-size:.92rem;cursor:pointer;box-shadow:0 6px 18px rgba(0,0,0,.25)}
.promo.soon .promo-go{display:none}
.promo-d{margin:12px 0 0;font-size:.72rem;opacity:.75}
.promo-d:empty{display:none}
.frame{position:relative}
.ribbon{position:absolute;left:8px;top:8px;z-index:1;background:#E5484D;color:#fff;font-weight:900;font-size:.8rem;padding:4px 9px;border-radius:9px;box-shadow:0 4px 12px rgba(0,0,0,.25);letter-spacing:.01em}
.ribbon[hidden]{display:none}
.was{color:var(--muted);font-weight:500;font-size:.82em;margin-right:6px}
.was[hidden]{display:none}
.card.deal .now{color:#E5484D}
@media (prefers-color-scheme:dark){.card.deal .now{color:#FF6B6F}}
.save{margin:2px 0 0;font-size:.76rem;font-weight:750;color:#1F9D55}
@media (prefers-color-scheme:dark){.save,#saved{color:#3DD68C}}
.save[hidden]{display:none}
.chips a.chip-deal{background:#E5484D;color:#fff;border-color:#E5484D}
body.only-deals .chips a.chip-deal{box-shadow:0 0 0 2px var(--bg),0 0 0 4px #E5484D}
body.only-deals article.card:not(.deal),body.only-deals .nodeals{display:none}`;
}

// Pedido: se guarda en el navegador del cliente (claves y formato del mensaje idénticos a los de la app de iPhone).
const CART_JS = String.raw`var cat=CFG.cat,cur=CFG.cur,phone=CFG.phone,ig=CFG.ig,mail=CFG.mail,tag=CFG.tag;
var KEY='pedido:'+tag,WHO='pedido-nombre:'+tag,NOTES='pedido-notas:'+tag;
function $(id){return document.getElementById(id);}
function each(sel,fn,root){[].slice.call((root||document).querySelectorAll(sel)).forEach(fn);}
function load(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch(e){return {};}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(cart));}catch(e){}}
function getv(k){try{return localStorage.getItem(k)||'';}catch(e){return '';}}
function putv(k,v){try{localStorage.setItem(k,v);}catch(e){}}
var cart=load();
var items=[].slice.call(document.querySelectorAll('article[data-name]'));
var bar=$('bar'),panel=$('panel'),list=$('list'),who=$('who'),notes=$('notes'),msg=$('msg');
function fmt(v){try{return v.toLocaleString('es-ES',{style:'currency',currency:cur});}catch(e){return v.toFixed(2)+' '+cur;}}
function esc(t){return String(t==null?'':t).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function pkey(e){return e.name+'|'+e.ref;}
function gkey(e){return e.vg?'g:'+e.vg:'p:'+pkey(e);}
function qtyBy(fn,k,skip){var q=0;Object.keys(cart).forEach(function(x){var e=cart[x];if(x!==skip&&e&&e.n>0&&fn(e)===k)q+=e.n;});return q;}
function unitFor(price,tiers,q){var u=price||0;(tiers||[]).forEach(function(t){if(q>=t[0])u=t[1];});return u;}
function unit(e){return unitFor(e.price,e.tiers,qtyBy(gkey,gkey(e)));}
function entries(){return Object.keys(cart).map(function(k){var e=cart[k];if(e)e.k=k;return e;}).filter(function(e){return e&&e.n>0;});}
function readCard(a){var t=[];try{t=JSON.parse(a.dataset.tiers||'[]');}catch(x){}var base=+a.dataset.price||0,o=a._offer;
  return {name:a.dataset.name,ref:a.dataset.ref,price:o?o.p:base,base:base,tiers:o?o.t:t,vg:a.dataset.vg||'',promo:o?o.n:''};}
/* ---------- Ofertas (la página decide según la fecha) ---------- */
var NOW=Date.now();
function liveOffer(a){var list=[],best=null;try{list=JSON.parse(a.dataset.offers||'[]');}catch(x){}
  list.forEach(function(o){if(NOW>=o.s&&(!o.e||NOW<o.e)&&(!best||o.p<best.p))best=o;});return best;}
function countdown(ms){var m=Math.max(0,Math.ceil(ms/60000)),d=Math.floor(m/1440),h=Math.floor(m%1440/60),mi=m%60;
  return d>0?d+' d '+h+' h':(h>0?h+' h '+mi+' min':mi+' min');}
var deals=0,first=false;
items.forEach(function(a){
  var o=liveOffer(a);a._offer=o;if(!o)return;
  deals++;if(o.f)first=true;a.classList.add('deal');
  var r=a.querySelector('.ribbon');if(r){r.textContent=o.b;r.style.background=o.bg;r.style.color=o.fg;r.hidden=false;}
  var base=+a.dataset.price||0,w=a.querySelector('.was'),n=a.querySelector('.now'),sv=a.querySelector('.save'),vt=a.querySelector('.vt');
  if(w&&base>0){w.textContent=fmt(base);w.hidden=false;}
  if(n)n.textContent=(n.dataset.from?'Desde ':'')+fmt(o.p);
  if(sv&&base>o.p){sv.textContent='Ahorras '+fmt(base-o.p);sv.hidden=false;}
  if(vt&&o.v)vt.textContent=o.v;
});
if(first)each('.grid,.list',function(g){[].slice.call(g.children).filter(function(c){return c.classList.contains('deal');}).reverse().forEach(function(c){g.insertBefore(c,g.firstChild);});});
each('h2.section',function(h){var g=h.nextElementSibling;if(g&&!g.querySelector('.deal')){h.classList.add('nodeals');g.classList.add('nodeals');}});
function onlyDeals(on){document.body.classList.toggle('only-deals',on);var c=document.querySelector('.chip-deal');if(c)c.setAttribute('aria-pressed',on);}
var chips=$('chips');
if(chips&&deals>0){
  var chip=document.createElement('a');chip.href='#';chip.className='chip-deal';chip.textContent='🔥 Ofertas ('+deals+')';chip.setAttribute('role','button');
  chip.onclick=function(ev){ev.preventDefault();onlyDeals(!document.body.classList.contains('only-deals'));};
  chips.insertBefore(chip,chips.firstChild);chips.hidden=false;
}
function paintPromos(){
  NOW=Date.now();
  each('.promo',function(b){
    var s=+b.dataset.s,e=+b.dataset.e||0,t=+b.dataset.t||s,state=NOW<s?(NOW>=t?'soon':''):(e&&NOW>=e?'':'live');
    if(b.dataset.state&&b.dataset.state!==state&&b.dataset.state!=='')location.reload();
    b.dataset.state=state;b.hidden=!state;b.classList.toggle('soon',state==='soon');
    var c=b.querySelector('.promo-c');
    if(c)c.textContent=!state||b.dataset.cd!=='1'||(state==='live'&&!e)?'':(state==='soon'?'⏳ Empieza en '+countdown(s-NOW):'⏳ Termina en '+countdown(e-NOW));
  });
}
paintPromos();setInterval(paintPromos,30000);
each('.promo-go',function(btn){btn.onclick=function(){
  var d=document.querySelector('article.deal');
  if(d){onlyDeals(true);d.scrollIntoView({behavior:'smooth',block:'center'});}
  else{var cats=document.querySelector('.cats');if(cats)cats.scrollIntoView({behavior:'smooth'});}
};});
each('a.cat[data-promo]',function(a){var w=[];try{w=JSON.parse(a.dataset.promo||'[]');}catch(x){}
  if(w.some(function(x){return NOW>=x[0]&&(!x[1]||NOW<x[1]);})){var r=a.querySelector('.ribbon');if(r)r.hidden=false;}});
function text(){
  var es=entries(),groups={},order=[],total=0,units=0,saved=0;
  es.forEach(function(e){units+=e.n;total+=e.n*unit(e);var g=e.cat||'';if(!groups[g]){groups[g]=[];order.push(g);}
    if(e.base>e.price)saved+=e.n*(e.base-e.price);
    var l='- '+e.n+' × '+e.name+e.ref+(e.promo&&e.base>e.price?' (oferta '+e.promo+')':'')+(e.opt?' — '+e.opt:'');
    (e.lines||[]).forEach(function(x){l+='\n   ↳ '+x;});
    if(e.notes)l+='\n   ↳ Notas: '+e.notes;
    (e.codes||[]).forEach(function(c){if(c)l+='\n   ↳ Código: '+c;});
    groups[g].push(l);});
  var t='¡Hola! Quiero hacer este pedido:';
  order.forEach(function(g){t+='\n'+(order.length>1&&g?'\nCatálogo «'+g+'»:\n':'\n')+groups[g].join('\n');});
  if(total>0)t+='\n\nTotal aproximado: '+fmt(total);
  if(saved>0.004)t+='\nAhorro con las ofertas: '+fmt(saved);
  var nt=notes?notes.value.trim():'';if(nt)t+='\nNotas del pedido: '+nt;
  var w=who?who.value.trim():'';if(w)t+='\nNombre: '+w;
  t+='\n'+tag;
  return {t:t,units:units,total:total,saved:saved};
}
function paintCards(){
  items.forEach(function(a){
    var info=readCard(a),nEl=a.querySelector('.n');if(!nEl)return;
    var e=cart[pkey(info)],n=e?e.n:0,opt=a.querySelector('.opt');
    nEl.textContent=n;
    if(opt){opt.hidden=n===0;if(e&&document.activeElement!==opt)opt.value=e.opt||'';}
    a.classList.toggle('on',n>0);
  });
}
function paintList(){
  var h='';
  entries().forEach(function(e){
    var u=unit(e);
    h+='<div class="row"><div class="rtxt"><b>'+e.n+' ×</b> '+esc(e.name)+(e.opt?' <i>('+esc(e.opt)+')</i>':'')+(e.cat&&e.cat!==cat?' <small>· '+esc(e.cat)+'</small>':'');
    if(u>0)h+='<span class="sub">'+fmt(u)+' c/u'+(u<e.price-0.001?' (precio por volumen'+(e.vg?' «'+esc(e.vg)+'»':'')+')':'')+'</span>';
    (e.lines||[]).forEach(function(x){h+='<span class="sub">'+esc(x)+'</span>';});
    if(e.notes)h+='<span class="sub">Notas: '+esc(e.notes)+'</span>';
    h+='</div><div class="racts"><button type="button" data-k="'+esc(e.k)+'" aria-label="Quitar">✕</button></div></div>';
  });
  h+='<button type="button" id="clear" class="link">Vaciar el pedido</button>';
  list.innerHTML=h;
  each('button[data-k]',function(b){b.onclick=function(){delete cart[b.dataset.k];save();update();};},list);
  $('clear').onclick=function(){cart={};save();update();panel.hidden=true;};
}
function update(){
  if(!bar)return;
  var r=text();bar.hidden=r.units===0;
  $('units').textContent=r.units+(r.units===1?' pieza':' piezas');
  $('total').textContent=r.total>0?fmt(r.total):'';
  var sv=$('saved');if(sv){sv.textContent=r.saved>0.004?'Ahorras '+fmt(r.saved):'';}
  paintCards();if(!panel.hidden)paintList();
}
function change(a,delta){
  var info=readCard(a),k=pkey(info),e=cart[k]||{name:info.name,ref:info.ref,n:0,opt:''};
  e.price=info.price;e.base=info.base;e.promo=info.promo;e.tiers=info.tiers;e.vg=info.vg;e.cat=cat;e.n=Math.max(0,(e.n||0)+delta);
  var o=a.querySelector('.opt');e.opt=o?o.value.trim():'';
  if(e.n>0)cart[k]=e;else delete cart[k];save();update();
}
function copy(t){
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(t).then(function(){msg.textContent='Pedido copiado: pégalo en el mensaje.';},function(){msg.textContent='No se pudo copiar.';});}
  else{msg.textContent='No se pudo copiar.';}}
if(bar){
  who.value=getv(WHO);notes.value=getv(NOTES);
  items.forEach(function(a){
    var p=a.querySelector('.plus'),m=a.querySelector('.minus'),o=a.querySelector('.opt');
    if(p)p.onclick=function(){change(a,1);};
    if(m)m.onclick=function(){change(a,-1);};
    if(o)o.oninput=function(){var e=cart[pkey(readCard(a))];if(e){e.opt=this.value.trim();save();}};
  });
  who.oninput=function(){putv(WHO,who.value);};
  notes.oninput=function(){putv(NOTES,notes.value);};
  $('toggle').onclick=function(){panel.hidden=!panel.hidden;if(!panel.hidden)paintList();};
  window.addEventListener('pageshow',function(){cart=load();update();});
  window.addEventListener('storage',function(){cart=load();update();});
  each('#bar .send button',function(b){
    b.onclick=function(){
      var t=text().t,to=b.dataset.to;
      if(to==='wa'){location.href='https://wa.me/'+phone+'?text='+encodeURIComponent(t);}
      else if(to==='ig'){copy(t);setTimeout(function(){location.href='https://ig.me/m/'+ig;},700);}
      else if(to==='mail'){location.href='mailto:'+mail+'?subject='+encodeURIComponent('Pedido')+'&body='+encodeURIComponent(t);}
      else{copy(t);}
    };
  });
}
update();`;
