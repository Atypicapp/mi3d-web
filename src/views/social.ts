import { removeWithUndo } from '../undo';
import { settings } from '../data';
import { imageEl, uploadBlob } from '../files';
import { nowIso, uuid } from '../models';
import { productName } from '../sales';
import {
  FORMATS,
  PLATFORMS,
  TONES,
  allPosts,
  allProducts,
  calendarFile,
  caption,
  factLines,
  isPublished,
  newPost,
  postFacts,
  postFiles,
  postSources,
  productByID,
  productImage,
  renderPhoto,
  sanitize,
  savePost,
  type SocialPost
} from '../social';
import { catalogue } from '../data';
import { isLoaded, remove } from '../store';
import { toast } from '../toast';
import { h } from '../ui';

const MAX_MB = 45;

const when = (iso: string): string => new Date(iso).toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Borrador de una publicación nueva mientras no se guarda. */
let fresh: SocialPost | null = null;

function row(p: SocialPost): HTMLElement {
  const first = postSources(p).find((s) => !s.isVideo);
  const n = postSources(p).length;
  const meta = [
    p.scheduledDate && !isPublished(p) ? `📅 ${when(p.scheduledDate)}` : '',
    `${n} archivo${n === 1 ? '' : 's'}`,
    p.postedInstagram ? '✓ Instagram' : '',
    p.postedTikTok ? '✓ TikTok' : ''
  ].filter(Boolean).join(' · ');
  const late = Boolean(p.scheduledDate && !isPublished(p) && Date.parse(p.scheduledDate) < Date.now());
  return h(
    'a',
    { class: 'row', href: `#/mas/publicaciones/${p.id}` },
    first ? imageEl(first.ref, 'post-thumb') : h('span', { class: 'post-thumb empty' }),
    h('span', { class: 'row-main' }, h('strong', {}, postFacts(p).title || 'Sin título'), h('small', {}, p.caption.slice(0, 80) || 'Sin texto todavía'), h('small', { class: late ? 'warn' : 'muted' }, meta))
  );
}

export function postsView(): HTMLElement {
  const posts = allPosts().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const scheduled = posts.filter((p) => !isPublished(p) && p.scheduledDate).sort((a, b) => (a.scheduledDate as string).localeCompare(b.scheduledDate as string));
  const drafts = posts.filter((p) => !isPublished(p) && !p.scheduledDate);
  const published = posts.filter(isPublished);
  const block = (title: string, items: SocialPost[]) => (items.length ? [h('h3', {}, title), h('div', { class: 'list' }, ...items.map(row))] : []);
  return h(
    'section',
    {},
    h('header', { class: 'page-head' }, h('h1', {}, 'Publicaciones'), h('a', { class: 'btn primary', href: '#/mas/publicaciones/nueva' }, 'Nueva')),
    ...(posts.length ? [] : [h('p', { class: 'empty' }, 'Prepara publicaciones para Instagram y TikTok con las fotos de tus productos y los datos de impresión.')]),
    ...block('Calendario', scheduled),
    ...block('Borradores', drafts),
    ...block('Publicadas', published)
  );
}

export function postEditorView(id: string): HTMLElement {
  if (!isLoaded()) return h('section', {}, h('p', { class: 'empty' }, 'Cargando…'));
  const stored = allPosts().find((p) => p.id === id);
  if (id !== 'nueva' && !stored && fresh?.id !== id) {
    return h('section', {}, h('p', { class: 'empty' }, 'No encuentro esa publicación.'), h('a', { class: 'btn', href: '#/mas/publicaciones' }, 'Volver'));
  }
  if (id === 'nueva') fresh = newPost();
  const post: SocialPost = structuredClone(stored ?? (fresh as SocialPost));

  const persist = async () => {
    await savePost(post);
    fresh = null;
  };

  // -- Texto ------------------------------------------------------------------------------------
  const area = h('textarea', { rows: 12 });
  area.value = post.caption;
  const counter = h('small', { class: 'muted' });
  const count = () => {
    const limit = post.platform === 'instagram' ? 2200 : 4000;
    counter.textContent = `${area.value.length} / ${limit}`;
    counter.className = area.value.length > limit ? 'warn' : 'muted';
  };
  area.addEventListener('input', () => {
    post.caption = area.value;
    count();
  });
  const clean = (text: string): string => {
    const r = sanitize(text);
    if (r.removed) toast('Se han quitado líneas con precios o datos de clientes.');
    return r.text;
  };
  const generate = () => {
    post.caption = clean(caption(postFacts(post), post));
    area.value = post.caption;
    count();
  };

  const facts = h('div', { class: 'card' });
  const paintFacts = () => {
    const lines = factLines(postFacts(post));
    facts.replaceChildren(
      ...(lines.length ? lines.map((l) => h('div', {}, l)) : [h('p', { class: 'muted' }, 'Elige un producto o un cálculo para añadir datos de impresión.')]),
      h('small', { class: 'muted' }, '🔒 Nunca se usan clientes, pedidos ni precios. Si el texto los incluyera, se quitan al generar y al compartir.')
    );
  };

  // -- Fotos y archivos preparados ---------------------------------------------------------------
  const media = h('div', { class: 'post-media' });
  const preview = h('div', { class: 'post-preview' });
  let files: File[] = [];
  let version = 0;
  const shareBtn = h('button', { class: 'btn primary block', type: 'button', disabled: true }, 'Preparando…');
  const downloadBtn = h('button', { class: 'btn block', type: 'button', disabled: true }, 'Descargar fotos y vídeos');

  // Safari solo deja compartir dentro del toque: los archivos se preparan antes.
  const prepare = async () => {
    const v = ++version;
    files = [];
    shareBtn.disabled = downloadBtn.disabled = true;
    shareBtn.textContent = 'Preparando…';
    const sources = postSources(post);
    const firstPhoto = sources.find((s) => !s.isVideo);
    if (firstPhoto) {
      const b = await renderPhoto(firstPhoto.ref, post);
      if (v !== version) return;
      preview.replaceChildren(b ? h('img', { src: URL.createObjectURL(b), alt: 'Vista previa' }) : h('p', { class: 'muted' }, 'No se puede cargar la foto (¿sin conexión?).'));
    } else preview.replaceChildren();
    const out = await postFiles(post);
    if (v !== version) return;
    files = out;
    shareBtn.textContent = 'Compartir (Instagram, TikTok…)';
    shareBtn.disabled = downloadBtn.disabled = !files.length;
  };

  const paintMedia = () => {
    const p = productByID(post.productID);
    const main = productImage(p);
    const items: HTMLElement[] = [];
    if (p && main) {
      const on = post.productMediaIDs.includes(p.id);
      items.push(
        h('button', { class: on ? 'post-pick on' : 'post-pick', type: 'button', title: 'Foto del producto', onclick: () => {
          post.productMediaIDs = on ? post.productMediaIDs.filter((x) => x !== p.id) : [...post.productMediaIDs, p.id];
          paintMedia();
          void prepare();
        } }, imageEl(main), h('span', {}, on ? '✓ Producto' : 'Producto'))
      );
    }
    for (const m of p?.media ?? []) {
      if (m.fileName === main) continue;
      const on = post.productMediaIDs.includes(m.id);
      const small = m.thumbName || (m.isVideo ? '' : m.fileName);
      items.push(
        h('button', { class: on ? 'post-pick on' : 'post-pick', type: 'button', onclick: () => {
          post.productMediaIDs = on ? post.productMediaIDs.filter((x) => x !== m.id) : [...post.productMediaIDs, m.id];
          paintMedia();
          void prepare();
        } }, small ? imageEl(small) : h('span', { class: 'post-video' }, '▶︎'), h('span', {}, on ? '✓ Galería' : 'Galería'))
      );
    }
    for (const m of post.media) {
      items.push(
        h('div', { class: 'post-pick on' }, m.isVideo ? h('span', { class: 'post-video' }, '▶︎') : imageEl(m.fileName), h('button', { type: 'button', class: 'post-del', onclick: () => {
          post.media = post.media.filter((x) => x.id !== m.id);
          paintMedia();
          void prepare();
        } }, 'Quitar'))
      );
    }
    media.replaceChildren(...items);
  };

  const fileInput = h('input', { type: 'file', accept: 'image/*,video/mp4,video/quicktime', multiple: true, class: 'hidden' });
  fileInput.addEventListener('change', async () => {
    const chosen = Array.from(fileInput.files ?? []);
    fileInput.value = '';
    for (const f of chosen) {
      if (f.size > MAX_MB * 1024 * 1024) {
        toast(`«${f.name}» pesa más de ${MAX_MB} MB y no se puede subir.`, 'error');
        continue;
      }
      const isVideo = f.type.startsWith('video/');
      const mid = uuid();
      const ext = isVideo ? (f.type === 'video/quicktime' ? 'mov' : 'mp4') : f.type === 'image/png' ? 'png' : 'jpg';
      try {
        toast('Subiendo…');
        const ref = await uploadBlob(`posts/${post.id}/${mid}.${ext}`, f);
        post.media = [...post.media, { id: mid, fileName: ref, thumbName: '', isVideo, createdAt: nowIso() }];
        paintMedia();
      } catch (err) {
        toast(`No se pudo subir: ${(err as Error).message}`, 'error');
      }
    }
    void prepare();
  });

  const copy = () => {
    post.caption = clean(area.value);
    area.value = post.caption;
    count();
    navigator.clipboard.writeText(post.caption).catch(() => prompt('Copia el texto:', post.caption));
  };
  shareBtn.addEventListener('click', () => {
    copy();
    if (navigator.canShare?.({ files })) {
      toast('Texto copiado: pégalo al publicar.');
      navigator.share({ files }).catch(() => { /* cancelado */ });
    } else toast('Este navegador no puede compartir archivos: usa «Descargar».', 'error');
    void persist();
  });
  downloadBtn.addEventListener('click', () => {
    for (const f of files) {
      const a = h('a', { href: URL.createObjectURL(f), download: f.name });
      document.body.append(a);
      a.click();
      a.remove();
    }
  });

  // -- Formulario ---------------------------------------------------------------------------------
  const select = (label: string, choices: { value: string; label: string }[], value: string, onChange: (v: string) => void) => {
    const sel = h('select', {}, ...choices.map((c) => h('option', { value: c.value }, c.label)));
    sel.value = value;
    sel.addEventListener('change', () => onChange(sel.value));
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), sel);
  };
  const check = (label: string, value: boolean, onChange: (v: boolean) => void) => {
    const box = h('input', { type: 'checkbox', checked: value });
    box.addEventListener('change', () => onChange(box.checked));
    return h('label', { class: 'field check' }, box, h('span', {}, label));
  };

  const title = h('input', { type: 'text', value: post.title, placeholder: 'Título de la pieza (si no, el del producto)' });
  title.addEventListener('input', () => {
    post.title = title.value;
    paintFacts();
  });
  const products = allProducts().filter((p) => !p.archived).sort((a, b) => productName(a).localeCompare(productName(b), 'es'));
  const jobs = [...catalogue().jobs].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const jobBox = h('div', {});
  const paintJob = () =>
    jobBox.replaceChildren(select('Datos de impresión', [{ value: '', label: 'Ninguno' }, ...jobs.map((j) => ({ value: j.id, label: j.name || 'Sin nombre' }))], post.jobID ?? '', (v) => {
      post.jobID = v || null;
      paintFacts();
    }));

  const dateInput = h('input', { type: 'datetime-local' });
  const toLocal = (iso: string) => {
    const d = new Date(iso);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  const schedule = h('div', {});
  const paintSchedule = () => {
    if (post.scheduledDate) dateInput.value = toLocal(post.scheduledDate);
    schedule.replaceChildren(
      check('Programar publicación', Boolean(post.scheduledDate), (v) => {
        const t = new Date();
        t.setDate(t.getDate() + 1);
        t.setHours(19, 0, 0, 0);
        post.scheduledDate = v ? t.toISOString().replace(/\.\d{3}Z$/, 'Z') : null;
        paintSchedule();
      }),
      ...(post.scheduledDate
        ? [
            h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Fecha y hora'), dateInput),
            check('Con aviso a esa hora', post.remind, (v) => (post.remind = v)),
            h('button', { class: 'btn block', type: 'button', onclick: () => {
              const blob = new Blob([calendarFile(post, postFacts(post).title)], { type: 'text/calendar' });
              const a = h('a', { href: URL.createObjectURL(blob), download: 'publicacion.ics' });
              document.body.append(a);
              a.click();
              a.remove();
              void persist();
            } }, 'Añadir al calendario del móvil')
          ]
        : [])
    );
  };
  dateInput.addEventListener('change', () => {
    if (dateInput.value) post.scheduledDate = new Date(dateInput.value).toISOString().replace(/\.\d{3}Z$/, 'Z');
  });

  paintJob();
  paintMedia();
  paintFacts();
  paintSchedule();
  if (!post.caption && (post.productID || post.jobID)) generate();
  count();
  void prepare();

  const hasLogo = Boolean((settings() as unknown as { logoData?: string }).logoData);

  return h(
    'section',
    { 'data-editor': '1' },
    h(
      'header',
      { class: 'page-head' },
      h('a', { class: 'btn', href: '#/mas/publicaciones' }, '‹ Publicaciones'),
      h(
        'div',
        { class: 'head-actions' },
        h('button', { class: 'btn primary', type: 'button', onclick: async () => {
          post.caption = clean(area.value);
          await persist();
          location.hash = '#/mas/publicaciones';
        } }, 'Guardar'),
        stored ? h('button', { class: 'btn danger', type: 'button', onclick: async () => {
          if (!confirm('¿Borrar esta publicación? Las fotos del producto no se borran.')) return;
          await removeWithUndo(post.id, 'Publicación borrada');
          location.hash = '#/mas/publicaciones';
        } }, 'Borrar') : null
      )
    ),
    h('h1', { class: 'solo' }, stored ? 'Publicación' : 'Nueva publicación'),
    h('h3', {}, 'Qué se publica'),
    h(
      'div',
      { class: 'card form' },
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Título'), title),
      select('Producto', [{ value: '', label: 'Ninguno' }, ...products.map((p) => ({ value: p.id, label: [productName(p), p.variant].filter(Boolean).join(' · ') }))], post.productID ?? '', (v) => {
        post.productID = v || null;
        const p = productByID(v);
        post.productMediaIDs = p ? [p.id, ...p.media.map((m) => m.id)] : [];
        if (p?.jobID) post.jobID = p.jobID;
        paintJob();
        paintMedia();
        paintFacts();
        if (!area.value) generate();
        void prepare();
      }),
      jobBox
    ),
    h('h3', {}, 'Fotos y vídeos'),
    h('div', { class: 'card form' }, media, h('label', { class: 'btn block filebtn' }, 'Añadir fotos o vídeos…', fileInput), preview),
    h('h3', {}, 'Formato'),
    h(
      'div',
      { class: 'card form' },
      select('Red', PLATFORMS, post.platform, (v) => {
        post.platform = v as SocialPost['platform'];
        count();
        void prepare();
      }),
      select('Formato de las fotos', FORMATS, post.format, (v) => {
        post.format = v as SocialPost['format'];
        void prepare();
      }),
      hasLogo
        ? check('Poner el logo del estudio', post.showLogo, (v) => {
            post.showLogo = v;
            void prepare();
          })
        : h('p', { class: 'muted' }, 'Para poner el logo, impórtalo con tus datos de I3D.'),
      check('Banda con el usuario', post.showHandleBand, (v) => {
        post.showHandleBand = v;
        void prepare();
      })
    ),
    h('h3', {}, 'Texto'),
    h(
      'div',
      { class: 'card form' },
      select('Tono', TONES, post.tone, (v) => (post.tone = v as SocialPost['tone'])),
      check('Detalles de impresión', post.includeDetails, (v) => (post.includeDetails = v)),
      check('Mencionar al diseñador', post.includeCredit, (v) => (post.includeCredit = v)),
      check('Enlace a la otra red', post.includeLinks, (v) => (post.includeLinks = v)),
      check('Hashtags', post.includeHashtags, (v) => (post.includeHashtags = v)),
      h('button', { class: 'btn block', type: 'button', onclick: generate }, 'Generar texto'),
      h('label', { class: 'field' }, area, counter)
    ),
    h('h3', {}, 'Datos que se usan'),
    facts,
    h('h3', {}, 'Calendario'),
    h('div', { class: 'card form' }, schedule),
    h('h3', {}, 'Publicar'),
    h(
      'div',
      { class: 'card form' },
      h('button', { class: 'btn block', type: 'button', onclick: () => { copy(); toast('Texto copiado.'); } }, 'Copiar texto'),
      shareBtn,
      downloadBtn,
      h('small', { class: 'muted' }, 'Al compartir se copia el texto: elige Instagram o TikTok, pégalo y añade la música en la propia app.'),
      check('Publicado en Instagram', Boolean(post.postedInstagram), (v) => (post.postedInstagram = v ? nowIso() : null)),
      check('Publicado en TikTok', Boolean(post.postedTikTok), (v) => (post.postedTikTok = v ? nowIso() : null))
    )
  );
}
