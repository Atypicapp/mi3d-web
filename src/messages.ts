import { cleanHandle, money } from './catalogs';
import { settings } from './data';
import { clientName, nowIso, uuid, type Client } from './models';
import { DOC_TITLES, documentNumber, fmtDate, totals, validUntil, type DocKind, type Order } from './sales';
import { list, save } from './store';

// Plantillas de mensajes y envío al cliente (puerto de Messages.swift y ClientComms.swift).

export type TemplateCategory = 'firstContact' | 'prices' | 'info' | 'shipping' | 'cta' | 'thanks' | 'followUp' | 'other';

export const TEMPLATE_CATEGORIES: { value: TemplateCategory; label: string; keywords: string[] }[] = [
  { value: 'firstContact', label: 'Primer mensaje', keywords: ['hola', 'buenas', 'información', 'info', 'interesa'] },
  { value: 'prices', label: 'Precios', keywords: ['precio', 'cuánto', 'cuanto', 'cuesta', 'vale', 'coste', 'presupuesto', 'tarifa'] },
  { value: 'info', label: 'Información', keywords: ['material', 'tamaño', 'medida', 'color', 'colores', 'personaliz', 'tiempo', 'tarda', 'plazo'] },
  { value: 'shipping', label: 'Envíos', keywords: ['envío', 'envio', 'enviar', 'mandar', 'recoger', 'entrega', 'correos', 'llega'] },
  { value: 'cta', label: 'Llamada a la acción', keywords: ['quiero', 'pedido', 'encargar', 'comprar', 'reservar'] },
  { value: 'thanks', label: 'Agradecimiento', keywords: ['gracias', 'precioso', 'bonito', 'encanta', 'genial', 'chulo', '❤', '😍'] },
  { value: 'followUp', label: 'Seguimiento', keywords: ['pensar', 'pienso', 'luego', 'más adelante', 'ya te digo'] },
  { value: 'other', label: 'Otros', keywords: [] }
];

export const categoryLabel = (c: string): string => TEMPLATE_CATEGORIES.find((x) => x.value === c)?.label ?? 'Otros';

export interface MessageTemplate {
  id: string;
  category: TemplateCategory;
  title: string;
  text: string;
  uses: number;
  updatedAt: string;
}

export const newTemplate = (): MessageTemplate => ({ id: uuid(), category: 'other', title: '', text: '', uses: 0, updatedAt: nowIso() });
export const templateOf = (d: Partial<MessageTemplate>): MessageTemplate => ({ ...newTemplate(), ...d });
export const templateName = (t: MessageTemplate): string => t.title.trim() || categoryLabel(t.category);

export const PLACEHOLDERS = ['{nombre}', '{estudio}', '{instagram}', '{tiktok}', '{web}', '{email}', '{telefono}'];

const DEFAULTS: Pick<MessageTemplate, 'category' | 'title' | 'text'>[] = [
  { category: 'firstContact', title: 'Bienvenida', text: '¡Hola {nombre}! 😊 Gracias por escribirnos. Somos {estudio} y hacemos piezas impresas en 3D, también personalizadas. Cuéntanos qué tienes en mente (tamaño, colores, para cuándo lo necesitas) y te preparamos un presupuesto sin compromiso.' },
  { category: 'prices', title: 'Cómo calculamos el precio', text: '¡Hola {nombre}! El precio depende del tamaño, el material, los colores y el tiempo de impresión de cada pieza. Si nos dices medidas aproximadas y colores, te damos el precio exacto en el día. 🙌' },
  { category: 'info', title: 'Plazos de entrega', text: 'Normalmente tenemos los pedidos listos en 3-5 días laborables desde que se confirma el diseño. Si lo necesitas para una fecha concreta, dínoslo y lo intentamos ajustar. ⏱️' },
  { category: 'info', title: 'Personalización', text: 'Podemos personalizar nombres, colores y tamaños. Envíanos la idea (aunque sea un dibujo o una foto de referencia) y te enseñamos una propuesta antes de imprimir. ✨' },
  { category: 'shipping', title: 'Envíos y recogida', text: 'Hacemos envíos a toda España 📦 y también puedes recogerlo en mano. El coste del envío depende del tamaño del paquete; te lo indicamos en el presupuesto.' },
  { category: 'cta', title: 'Cerrar el pedido', text: '¡Perfecto, {nombre}! Para confirmar el pedido solo necesito tu nombre completo, dirección de envío y un teléfono. En cuanto lo tenga lo ponemos a imprimir. 🖨️' },
  { category: 'thanks', title: 'Gracias por el comentario', text: '¡Muchas gracias! 🧡 Nos alegra un montón que te guste. Si quieres uno, escríbenos por mensaje directo.' },
  { category: 'followUp', title: 'Seguimiento de presupuesto', text: '¡Hola {nombre}! ¿Pudiste ver el presupuesto que te enviamos? Si quieres cambiar algo (colores, tamaño, cantidad) lo ajustamos sin problema. 😊' },
  { category: 'thanks', title: 'Después de la entrega', text: '¡Hola {nombre}! Esperamos que te haya encantado tu pedido. Si te apetece, nos ayudaría mucho que compartieras una foto y nos etiquetaras en Instagram (@{instagram}). ¡Gracias por confiar en {estudio}! 🧡' }
];

/** Las plantillas guardadas. Si aún no hay ninguna (ni importada ni propia), se crean las de serie. */
export async function ensureDefaultTemplates(): Promise<void> {
  if (list('template').length) return;
  for (const d of DEFAULTS) {
    const t = templateOf(d);
    await save('template', t, t.id);
  }
}

export const allTemplates = (): MessageTemplate[] => list('template').map((d) => templateOf(d.data as Partial<MessageTemplate>));

/** Sustituye {nombre}, {estudio}… por los datos del estudio y del cliente. */
export function fillTemplate(text: string, client?: Client | null): string {
  const s = settings();
  const firstName = client ? clientName(client).split(/\s+/)[0] : '';
  const values: Record<string, string> = {
    '{nombre}': client?.name.trim() ? firstName : '',
    '{estudio}': s.studioName.trim() || 'nuestro estudio',
    '{instagram}': cleanHandle(s.instagram),
    '{tiktok}': cleanHandle(s.tiktok),
    '{web}': s.website,
    '{email}': s.email,
    '{telefono}': s.phone
  };
  let out = text;
  for (const [k, v] of Object.entries(values)) out = out.split(k).join(v);
  // Arreglos si falta el nombre: «¡Hola !» → «¡Hola!»
  return out.split(' !').join('!').split(' ,').join(',').split('  ').join(' ');
}

/** Plantillas que encajan con lo que pregunta un cliente (por palabras clave). */
export function suggestedTemplates(message: string, templates: MessageTemplate[]): MessageTemplate[] {
  const lower = message.toLowerCase();
  return templates
    .map((t) => ({ t, hits: (TEMPLATE_CATEGORIES.find((c) => c.value === t.category)?.keywords ?? []).filter((k) => lower.includes(k)).length }))
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .map((x) => x.t);
}

// -- Enlaces de contacto ---------------------------------------------------------------------

export const instagramMessage = (u: string): string | null => (cleanHandle(u) ? `https://ig.me/m/${cleanHandle(u)}` : null);

/** Teléfono en formato internacional sin símbolos (con 9 cifras se supone España). */
export function whatsappNumber(phone: string): string | null {
  let digits = phone.replace(/\D/g, '');
  if (phone.trim().startsWith('00')) digits = digits.slice(2);
  if (digits.length === 9) digits = '34' + digits;
  return digits.length >= 10 ? digits : null;
}

export function whatsappUrl(phone: string, text: string): string {
  const n = whatsappNumber(phone);
  return `https://wa.me/${n ?? ''}?text=${encodeURIComponent(text)}`;
}

export const mailtoUrl = (to: string, subject: string, body: string): string =>
  `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

// -- Historial del cliente ------------------------------------------------------------------

/** Apunta «Enviado: …» en las interacciones del cliente (mismo formato que I3D). */
export async function logMessage(client: Client, text: string): Promise<void> {
  const note = { id: uuid().toUpperCase(), date: nowIso(), kind: 'message', text };
  const updated: Client = { ...client, interactions: [note, ...client.interactions], updatedAt: nowIso() };
  await save('client', updated, client.id);
}

export async function markTemplateUsed(t: MessageTemplate): Promise<void> {
  await save('template', { ...t, uses: t.uses + 1 }, t.id);
}

// -- Mensaje por defecto al enviar un documento del pedido ---------------------------------

export function defaultOrderMessage(kind: DocKind, o: Order, client: Client | null): string {
  const s = settings();
  const studio = s.studioName.trim() || 'nuestro estudio';
  const firstName = client?.name.trim() ? clientName(client).split(/\s+/)[0] : '';
  const t = totals(o);
  const eur = (v: number) => money(v, s.currencyCode);
  const lines = [`Hola${firstName ? ' ' + firstName : ''}:`, ''];
  if (kind === 'quote') {
    lines.push(`Te envío el presupuesto de ${studio}${o.title ? ` para «${o.title}»` : ''}.`, `Total: ${eur(t.total)}.`, `Es válido hasta el ${fmtDate(validUntil(o))}.`);
  } else if (kind === 'deliveryNote') {
    lines.push(`Te envío el albarán de tu pedido de ${studio}.`);
  } else {
    lines.push(`Te envío la factura proforma de tu pedido de ${studio}.`, `Total: ${eur(t.total)}.`);
    if (t.paid > 0) lines.push(`Pendiente de pago: ${eur(t.pending)}.`);
  }
  if (o.dueDate && kind !== 'deliveryNote') lines.push(`Entrega prevista: ${fmtDate(o.dueDate)}.`);
  lines.push('', 'Cualquier duda, aquí estamos. ¡Gracias!', studio);
  return lines.join('\n');
}

export const documentSubject = (kind: DocKind, o: Order): string => {
  const s = settings();
  return `${DOC_TITLES[kind]} ${documentNumber(kind, o, s)} · ${s.studioName.trim() || 'nuestro estudio'}`;
};
