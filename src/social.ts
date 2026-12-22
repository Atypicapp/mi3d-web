import { cleanHandle } from './catalogs';
import { catalogue, settings } from './data';
import { fileBlob } from './files';
import type { MediaItem } from './media';
import {
  FILAMENT_FINISHES,
  FILAMENT_TYPES,
  clientOf,
  jobTotalGrams,
  label,
  nowIso,
  uuid,
  type PrintJob
} from './models';
import { productName, productOf, type Product } from './sales';
import { list, save } from './store';
import { duration, num } from './ui';

// Publicaciones para Instagram y TikTok (puerto de Social.swift). Solo datos del producto y de la
// impresión: nunca clientes, pedidos ni precios.

export type Platform = 'instagram' | 'tiktok';
export type Tone = 'friendly' | 'professional' | 'fun';
export type Format = 'square' | 'portrait' | 'story';

export const PLATFORMS: { value: Platform; label: string }[] = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'tiktok', label: 'TikTok' }
];
export const TONES: { value: Tone; label: string }[] = [
  { value: 'friendly', label: 'Cercano' },
  { value: 'professional', label: 'Profesional' },
  { value: 'fun', label: 'Divertido' }
];
export const FORMATS: { value: Format; label: string; w: number; h: number }[] = [
  { value: 'square', label: 'Cuadrado 1:1', w: 1080, h: 1080 },
  { value: 'portrait', label: 'Vertical 4:5', w: 1080, h: 1350 },
  { value: 'story', label: 'Historia / TikTok 9:16', w: 1080, h: 1920 }
];

export type { MediaItem };

export interface SocialPost {
  id: string;
  title: string;
  productID?: string | null;
  jobID?: string | null;
  productMediaIDs: string[];
  media: MediaItem[];
  platform: Platform;
  tone: Tone;
  format: Format;
  showLogo: boolean;
  showHandleBand: boolean;
  includeDetails: boolean;
  includeHashtags: boolean;
  includeCredit: boolean;
  includeLinks: boolean;
  caption: string;
  postedInstagram?: string | null;
  postedTikTok?: string | null;
  scheduledDate?: string | null;
  remind: boolean;
  createdAt: string;
  updatedAt: string;
}

export const newPost = (): SocialPost => {
  const s = settings();
  return {
    id: uuid(), title: '', productID: null, jobID: null, productMediaIDs: [], media: [],
    platform: !s.instagram && s.tiktok ? 'tiktok' : 'instagram', tone: 'friendly', format: 'portrait',
    showLogo: true, showHandleBand: false, includeDetails: true, includeHashtags: true, includeCredit: true, includeLinks: true,
    caption: '', postedInstagram: null, postedTikTok: null, scheduledDate: null, remind: true,
    createdAt: nowIso(), updatedAt: nowIso()
  };
};
export const postOf = (d: Partial<SocialPost>): SocialPost => ({ ...newPost(), ...d });
export const allPosts = (): SocialPost[] => list('post').map((d) => postOf(d.data as Partial<SocialPost>));
export const savePost = (p: SocialPost) => save('post', { ...p, updatedAt: nowIso() }, p.id);
export const isPublished = (p: SocialPost): boolean => Boolean(p.postedInstagram || p.postedTikTok);

export const allProducts = (): Product[] => list('product').map((d) => productOf(d.data as Partial<Product>));
export const productByID = (id?: string | null): Product | undefined => allProducts().find((p) => p.id === id);
export const jobByID = (id?: string | null): PrintJob | undefined => (id ? catalogue().jobs.find((j) => j.id === id) : undefined);

/** Foto principal de un producto o, si no tiene, la miniatura de su cálculo. */
export const productImage = (p?: Product): string | null => p?.photo || jobByID(p?.jobID)?.thumbnail || null;

// -- Datos que se pueden publicar ------------------------------------------------------------

export interface PostFacts {
  title: string;
  category: string;
  variant: string;
  designer: string;
  originName: string;
  materials: string[];
  materialTypes: string[];
  colorsCount: number;
  multiMaterialName: string;
  printer: string;
  printerBrand: string;
  layerHeight: number;
  infill: number;
  printMinutes: number;
  grams: number;
  instagram: string;
  tiktok: string;
}

const ORIGIN_LABELS: Record<string, string> = { makerWorld: 'MakerWorld', printables: 'Printables', thingiverse: 'Thingiverse', thangs: 'Thangs', cults: 'Cults3D', other: 'Otra web' };

export function postFacts(post: SocialPost): PostFacts {
  const s = settings();
  const p = productByID(post.productID);
  const j = jobByID(post.jobID) ?? jobByID(p?.jobID);
  const f: PostFacts = {
    title: post.title.trim() || (p ? productName(p) : j?.name ?? ''),
    category: p?.category ?? '', variant: p?.variant ?? '', designer: '', originName: '',
    materials: [], materialTypes: [], colorsCount: 0, multiMaterialName: '', printer: '', printerBrand: '',
    layerHeight: 0, infill: 0, printMinutes: 0, grams: 0,
    instagram: cleanHandle(s.instagram), tiktok: cleanHandle(s.tiktok)
  };
  if (p && p.origin !== 'own') {
    f.designer = p.designer;
    f.originName = ORIGIN_LABELS[p.origin] ?? '';
  }
  if (j) {
    const cat = catalogue();
    f.printMinutes = j.printMinutes;
    f.grams = jobTotalGrams(j);
    f.layerHeight = j.layerHeight;
    f.infill = j.infillPercent;
    for (const m of j.materials) {
      const fil = cat.filaments.find((x) => x.id === m.filamentID);
      let text = '';
      let type = '';
      if (fil) {
        type = label(FILAMENT_TYPES, fil.type);
        text = [type, fil.finish === 'basic' ? '' : label(FILAMENT_FINISHES, fil.finish).toLowerCase(), fil.colorName.toLowerCase()].filter(Boolean).join(' ');
      } else {
        type = m.type;
        text = m.type || m.label;
      }
      if (type && !f.materialTypes.includes(type)) f.materialTypes.push(type);
      if (text && !f.materials.includes(text)) f.materials.push(text);
    }
    f.colorsCount = new Set(j.materials.map((m) => m.colorHex.toUpperCase())).size;
    const pr = cat.printers.find((x) => x.id === j.printerID);
    if (pr) {
      f.printer = [pr.brand, pr.model].filter(Boolean).join(' ');
      f.printerBrand = pr.brand;
      if (pr.hasMultiMaterial && f.colorsCount > 1) f.multiMaterialName = pr.multiMaterialName;
    }
  }
  return f;
}

export function factLines(f: PostFacts): string[] {
  const l: string[] = [];
  if (f.title) l.push(`Pieza: ${f.title}`);
  if (f.category) l.push(`Categoría: ${f.category}`);
  if (f.variant) l.push(`Variante: ${f.variant}`);
  if (f.materials.length) l.push(`Material: ${f.materials.join(', ')}`);
  if (f.colorsCount > 1) l.push(`Colores: ${f.colorsCount}`);
  if (f.printer) l.push(`Impresora: ${f.printer}`);
  if (f.layerHeight > 0) l.push(`Altura de capa: ${num(f.layerHeight, 2)} mm`);
  if (f.infill > 0) l.push(`Relleno: ${num(f.infill, 0)} %`);
  if (f.printMinutes > 0) l.push(`Tiempo: ${duration(f.printMinutes)}`);
  if (f.grams > 0) l.push(`Peso: ${num(f.grams)} g`);
  if (f.designer || f.originName) l.push(`Diseño: ${[f.designer, f.originName].filter(Boolean).join(' · ')}`);
  return l;
}

// -- Redactor con plantillas ----------------------------------------------------------------

const pick = (o: string[]): string => o[Math.floor(Math.random() * o.length)];

function headline(title: string, f: PostFacts, tone: Tone): string {
  const v = f.variant ? ` (${f.variant})` : '';
  if (tone === 'professional') return `${title}${v} · Impresión 3D`;
  if (tone === 'fun') return `🤩 ¡${title}${v}!`;
  return `✨ ${title}${v}`;
}

function hook(f: PostFacts, tone: Tone): string {
  const c = f.colorsCount > 1 ? ` a ${f.colorsCount} colores` : '';
  if (tone === 'professional')
    return pick([
      `Pieza impresa en 3D${c} en nuestro estudio, con acabado cuidado y control de calidad.`,
      `Diseño e impresión 3D bajo pedido${c}. Cada pieza se revisa antes de salir del estudio.`,
      `Fabricación aditiva${c} con materiales seleccionados y acabado profesional.`
    ]);
  if (tone === 'fun')
    return pick([
      `La impresora ha estado trabajando duro y ha salido esto${c} 😎`,
      `¿Magia? No: impresión 3D${c} 🪄`,
      `Spoiler: no hemos podido parar de mirarla${c} 👀`
    ]);
  return pick([
    `Recién salida de la impresora${c} y ya tiene nuestro corazón 🧡`,
    `Os enseñamos una de nuestras últimas piezas${c}, hecha capa a capa en el estudio.`,
    `Capa a capa, con mucho mimo${c}. ¿Qué os parece?`
  ]);
}

function details(f: PostFacts): string {
  const l = ['🖨️ Detalles de impresión'];
  if (f.materials.length) l.push(`• Material: ${f.materials.join(', ')}`);
  if (f.colorsCount > 1) l.push(`• ${f.colorsCount} colores${f.multiMaterialName ? ` con ${f.multiMaterialName}` : ''}`);
  const q: string[] = [];
  if (f.layerHeight > 0) q.push(`capa de ${num(f.layerHeight, 2)} mm`);
  if (f.infill > 0) q.push(`relleno del ${num(f.infill, 0)} %`);
  if (q.length) {
    const t = q.join(' · ');
    l.push('• ' + t[0].toUpperCase() + t.slice(1));
  }
  if (f.printMinutes > 0) l.push(`• Tiempo de impresión: ${duration(f.printMinutes)}`);
  if (f.grams > 0) l.push(`• Peso: ${num(f.grams)} g`);
  if (f.printer) l.push(`• Impresora: ${f.printer}`);
  return l.length > 1 ? l.join('\n') : '';
}

function shortDetails(f: PostFacts): string {
  const b: string[] = [];
  if (f.printMinutes > 0) b.push(`⏱️ ${duration(f.printMinutes)}`);
  if (f.colorsCount > 1) b.push(`🎨 ${f.colorsCount} colores`);
  if (f.materialTypes.length) b.push(`🧵 ${f.materialTypes.join('/')}`);
  if (f.printer) b.push(`🖨️ ${f.printer}`);
  return b.join(' · ');
}

function credit(f: PostFacts): string {
  if (f.designer && f.originName) return `🎨 Diseño de ${f.designer} (${f.originName})`;
  if (f.designer) return `🎨 Diseño de ${f.designer}`;
  return f.originName ? `🎨 Modelo de ${f.originName}` : '';
}

const CTA: Record<Tone, string> = {
  friendly: '📩 ¿Quieres uno? Escríbenos por mensaje y lo preparamos para ti.',
  professional: '📩 Encargos y pedidos personalizados por mensaje directo.',
  fun: '📩 Si lo quieres, ya sabes: ¡mensaje directo! 😉'
};

const plain = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

function hashtags(f: PostFacts, platform: Platform): string {
  const tags = ['impresion3d', '3dprinting', '3dprinted', 'hechoamano', 'maker', ...f.materialTypes.map(plain), plain(f.printerBrand)];
  if (f.colorsCount > 1) tags.push('multicolor');
  tags.push(plain(f.originName));
  for (const w of f.category.split(/[ ,]+/)) if (plain(w).length > 3) tags.push(plain(w));
  if (platform === 'tiktok') tags.push('fyp', 'parati');
  else tags.push('regalospersonalizados');
  return [...new Set(tags.filter(Boolean))].slice(0, platform === 'tiktok' ? 8 : 15).map((t) => '#' + t).join(' ');
}

export function caption(f: PostFacts, post: SocialPost): string {
  const title = f.title || 'Nueva pieza';
  const parts: string[] = [];
  if (post.platform === 'instagram') {
    parts.push(headline(title, f, post.tone), hook(f, post.tone));
    if (post.includeDetails) parts.push(details(f));
    if (post.includeCredit) parts.push(credit(f));
    parts.push(CTA[post.tone]);
  } else {
    let line = post.tone === 'professional' ? `${title} · impresión 3D bajo pedido` : post.tone === 'fun' ? `POV: tu impresora 3D haciendo ${title.toLowerCase()} 🤯` : `${title} impreso en 3D en nuestro estudio 🧡`;
    if (post.includeDetails && shortDetails(f)) line += '\n' + shortDetails(f);
    parts.push(line);
    if (post.includeCredit) parts.push(credit(f));
  }
  if (post.includeLinks) {
    if (post.platform === 'instagram' && f.tiktok) parts.push(`🎵 También en TikTok: @${f.tiktok}`);
    if (post.platform === 'tiktok' && f.instagram) parts.push(`📸 Más en Instagram: @${f.instagram}`);
  }
  if (post.includeHashtags) parts.push(hashtags(f, post.platform));
  return parts.filter(Boolean).join('\n\n');
}

/** Red de seguridad: quita cualquier línea con importes o datos de clientes. */
export function sanitize(text: string): { text: string; removed: boolean } {
  const forbidden: string[] = [];
  for (const d of list('client')) {
    const c = clientOf(d.data as object);
    for (const w of [c.name, c.company, c.email, c.phone]) if (w.trim().length >= 3) forbidden.push(w.trim().toLowerCase());
  }
  const hasWord = (line: string, word: string): boolean =>
    /[ @0-9]/.test(word) ? line.includes(word) : line.split(/[^\p{L}\p{N}]+/u).includes(word);
  let removed = false;
  const kept = text.split('\n').filter((line) => {
    const l = line.toLowerCase();
    const bad = /[€$£]/.test(l) || / eur\b/.test(l) || l.includes('precio') || forbidden.some((w) => hasWord(l, w));
    if (bad) removed = true;
    return !bad;
  });
  return { text: kept.join('\n'), removed };
}

// -- Fotos ------------------------------------------------------------------------------------

export interface PostSource {
  key: string;
  ref: string;
  isVideo: boolean;
}

/** Fotos y vídeos que entran en la publicación: la del producto (si se elige) y las añadidas. */
export function postSources(post: SocialPost): PostSource[] {
  const p = productByID(post.productID);
  const out: PostSource[] = [];
  const main = productImage(p);
  if (main && p && post.productMediaIDs.includes(p.id)) out.push({ key: p.id, ref: main, isVideo: false });
  for (const m of p?.media ?? []) {
    if (m.fileName !== main && post.productMediaIDs.includes(m.id) && m.fileName.startsWith('@file:')) out.push({ key: m.id, ref: m.fileName, isVideo: m.isVideo });
  }
  for (const m of post.media) if (m.fileName.startsWith('@file:')) out.push({ key: m.id, ref: m.fileName, isVideo: m.isVideo });
  return out;
}

async function bitmapOf(ref: string): Promise<ImageBitmap | null> {
  const blob = await fileBlob(ref);
  if (!blob) return null;
  try {
    return await createImageBitmap(blob);
  } catch {
    return null;
  }
}

function handleFor(post: SocialPost): string {
  const s = settings();
  const ig = cleanHandle(s.instagram);
  const tk = cleanHandle(s.tiktok);
  const h = post.platform === 'tiktok' ? tk || ig : ig || tk;
  return h ? '@' + h : s.studioName;
}

/** Monta la foto en el formato elegido, con banda de usuario y logo. */
export async function renderPhoto(ref: string, post: SocialPost): Promise<Blob | null> {
  const img = await bitmapOf(ref);
  if (!img) return null;
  const fmt = FORMATS.find((f) => f.value === post.format) ?? FORMATS[1];
  const canvas = document.createElement('canvas');
  canvas.width = fmt.w;
  canvas.height = fmt.h;
  const g = canvas.getContext('2d');
  if (!g) return null;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, fmt.w, fmt.h);
  const scale = Math.max(fmt.w / img.width, fmt.h / img.height);
  g.drawImage(img, (fmt.w - img.width * scale) / 2, (fmt.h - img.height * scale) / 2, img.width * scale, img.height * scale);

  let bottom = 0;
  if (post.showHandleBand) {
    const handle = handleFor(post);
    if (handle) {
      g.fillStyle = 'rgba(0,0,0,.45)';
      g.fillRect(0, fmt.h - 110, fmt.w, 110);
      g.fillStyle = '#fff';
      g.font = '600 40px system-ui, -apple-system, sans-serif';
      g.textBaseline = 'middle';
      g.fillText(handle, 48, fmt.h - 55, fmt.w - 360);
      bottom = 110;
    }
  }
  const logoRef = (settings() as unknown as { logoData?: string }).logoData;
  if (post.showLogo && logoRef) {
    const logo = await bitmapOf(logoRef);
    if (logo) {
      const s = Math.min(220 / logo.width, 140 / logo.height);
      const w = logo.width * s;
      const h = logo.height * s;
      const x = fmt.w - w - 84;
      const y = fmt.h - bottom - h - 76;
      g.fillStyle = 'rgba(255,255,255,.85)';
      g.beginPath();
      if (g.roundRect) g.roundRect(x, y, w + 36, h + 36, 24);
      else g.rect(x, y, w + 36, h + 36);
      g.fill();
      g.drawImage(logo, x + 18, y + 18, w, h);
    }
  }
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9));
}

/** Archivos listos para compartir: fotos ya montadas y vídeos originales. */
export async function postFiles(post: SocialPost): Promise<File[]> {
  const files: File[] = [];
  let n = 0;
  for (const src of postSources(post)) {
    n++;
    if (src.isVideo) {
      const b = await fileBlob(src.ref);
      if (b) {
        const ext = src.ref.split('.').pop() || 'mp4';
        files.push(new File([b], `video-${n}.${ext}`, { type: ext === 'mov' ? 'video/quicktime' : 'video/mp4' }));
      }
    } else {
      const b = await renderPhoto(src.ref, post);
      if (b) files.push(new File([b], `foto-${n}.jpg`, { type: 'image/jpeg' }));
    }
  }
  return files;
}

/** Evento de calendario (.ics) con aviso, en lugar de la notificación de la app de iPhone. */
export function calendarFile(post: SocialPost, title: string): string {
  const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const start = new Date(post.scheduledDate as string);
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mi3D//ES', 'BEGIN:VEVENT',
    `UID:${post.id}@mi3d`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(new Date(start.getTime() + 15 * 60000))}`,
    `SUMMARY:${esc(`Publicar: ${title || 'publicación'}`)}`, `DESCRIPTION:${esc(post.caption)}`,
    ...(post.remind ? ['BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:Publicar', 'END:VALARM'] : []),
    'END:VEVENT', 'END:VCALENDAR'
  ].join('\r\n');
}
