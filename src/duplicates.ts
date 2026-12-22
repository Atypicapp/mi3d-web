// Clientes duplicados (port de Duplicates.swift de I3D).
import { allClients, instagramHandle, type ClientNote } from './crm';
import { clientName, nowIso, uuid, type Client } from './models';
import { list, remove, save } from './store';
import { norm } from './ui';

const handle = (s: string): string => instagramHandle(s).toLowerCase();

function keys(c: Client): [string, string][] {
  const out: [string, string][] = [];
  const digits = c.phone.replace(/\D/g, '');
  if (digits.length >= 9) out.push([`tel:${digits.slice(-9)}`, 'mismo teléfono']);
  const mail = c.email.trim().toLowerCase();
  if (mail.includes('@')) out.push([`mail:${mail}`, 'mismo correo']);
  if (handle(c.instagram)) out.push([`ig:${handle(c.instagram)}`, 'mismo Instagram']);
  if (handle(c.tiktok)) out.push([`tt:${handle(c.tiktok)}`, 'mismo TikTok']);
  // Solo nombre y apellido: «Ana» sola es demasiado común para avisar.
  const words = norm(c.name).split(/[^a-zñ]+/).filter(Boolean);
  if (words.length >= 2) out.push([`name:${words.join(' ')}`, 'mismo nombre']);
  return out;
}

export interface DuplicateMatch { client: Client; reason: string }

/** Clientes que parecen la misma persona que `c`. */
export function duplicateMatches(c: Client, all = allClients()): DuplicateMatch[] {
  const mine = keys(c);
  const out: DuplicateMatch[] = [];
  for (const other of all) {
    if (other.id === c.id || other.archived) continue;
    const theirs = new Set(keys(other).map((k) => k[0]));
    const hit = mine.find((k) => theirs.has(k[0]));
    if (hit) out.push({ client: other, reason: hit[1] });
  }
  return out;
}

/** Grupos de clientes que parecen duplicados. */
export function duplicateGroups(all = allClients()): Client[][] {
  const clients = all.filter((c) => !c.archived);
  const parent = clients.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const seen = new Map<string, number>();
  clients.forEach((c, i) => {
    for (const [k] of keys(c)) {
      const j = seen.get(k);
      if (j === undefined) seen.set(k, i);
      else parent[find(i)] = find(j);
    }
  });
  const groups = new Map<number, Client[]>();
  clients.forEach((c, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), c]));
  return [...groups.values()].filter((g) => g.length > 1).sort((a, b) => clientName(a[0]).localeCompare(clientName(b[0]), 'es'));
}

/** Junta los datos de `other` en `base` sin perder nada: lo que falta se completa. */
export function mergedClient(base: Client, other: Client): Client {
  const c = { ...base } as Client & { photo?: unknown };
  for (const k of ['name', 'company', 'taxID', 'email', 'phone', 'address', 'instagram', 'tiktok'] as const) {
    if (!c[k].trim()) c[k] = other[k];
  }
  c.photo ??= (other as { photo?: unknown }).photo;
  if (c.source === 'unknown') c.source = other.source;
  const extra = other.notes.trim();
  if (extra && !c.notes.includes(extra)) c.notes = c.notes ? `${c.notes}\n${extra}` : extra;
  c.tags = [...c.tags, ...other.tags.filter((t) => !c.tags.some((x) => x.toLowerCase() === t.toLowerCase()))];
  const known = new Set((c.interactions as ClientNote[]).map((n) => n.id));
  c.interactions = [...(c.interactions as ClientNote[]), ...(other.interactions as ClientNote[]).filter((n) => !known.has(n.id))]
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  if (other.nextFollowUp && (!c.nextFollowUp || Date.parse(other.nextFollowUp) < Date.parse(c.nextFollowUp))) c.nextFollowUp = other.nextFollowUp;
  if (Date.parse(other.createdAt) < Date.parse(c.createdAt)) c.createdAt = other.createdAt;
  return c;
}

/** Une `drop` dentro de `keep`: sus pedidos pasan a `keep` y la ficha sobrante desaparece. */
export async function mergeClients(keep: Client, drop: Client): Promise<Client> {
  if (keep.id === drop.id) return keep;
  const merged = mergedClient(keep, drop);
  const note: ClientNote = { id: uuid(), date: nowIso(), kind: 'note', text: `Unido con «${clientName(drop)}» (ficha duplicada)` };
  merged.interactions = [note, ...merged.interactions];
  merged.updatedAt = nowIso();
  // El orden importa: la ficha sobrante solo se borra cuando ya está todo a salvo en la otra.
  await save('client', merged, merged.id);
  for (const d of list('order')) {
    if (d.data.clientID === drop.id) await save('order', { ...d.data, clientID: keep.id, updatedAt: nowIso() }, d.id);
  }
  await remove(drop.id);
  return merged;
}
