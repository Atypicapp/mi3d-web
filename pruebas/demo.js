// Datos inventados: todo vive en memoria y nada sale de esta página.
(() => {
  const DAY = 864e5, now = Date.now(), iso = (d) => new Date(now + d * DAY).toISOString().replace(/\.\d{3}Z$/, 'Z');
  for (const k of Object.keys(localStorage)) if (k.startsWith('mi3d') && k !== 'mi3d-apariencia') localStorage.removeItem(k);
  try { indexedDB.deleteDatabase('mi3d'); } catch {}
  const b64 = (o) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const exp = Math.floor(now / 1000) + 864000;
  localStorage.setItem('mi3d-auth', JSON.stringify({ access_token: `${b64({ alg: 'HS256' })}.${b64({ exp, sub: 'u' })}.x`, refresh_token: 'r', expires_at: exp, expires_in: 864000, token_type: 'bearer', user: { id: 'u', email: 'prueba@ejemplo.com' } }));
  const db = new Map(); let n = 0;
  const stamp = () => new Date(Date.now()).toISOString().replace('Z', String(++n % 1000).padStart(3, '0') + '+00:00');
  const put = (id, kind, data) => db.set(id, { id, studio: 'manono', kind, data: kind === 'studio' ? { ...data, id: 'manono' } : { ...data, id }, deleted: false, updated_at: stamp() });

  put('studio-manono', 'studio', { legacy: true, name: 'Estudio de prueba', colorHex: '#F28C28' });
  put('settings-manono', 'settings', { studioName: 'Estudio de prueba', tintHex: '#F28C28', nextQuoteNumber: 15, quotePrefix: 'P', vatPercent: 21, instagram: 'estudio.de.prueba', ownerName: 'Persona de Prueba' });
  const fil = [['Blanco marfil', '#F3EEE2', 820, 1], ['Rosa palo', '#EDB6C3', 140, 0], ['Verde salvia', '#9DB59A', 640, 1], ['Azul cielo', '#8DB9E8', 310, 0], ['Lila', '#B9A3DB', 90, 0], ['Mostaza', '#D9A32B', 505, 2], ['Negro', '#1B1B1D', 720, 0]];
  fil.forEach(([colorName, colorHex, remainingWeight, spoolsInStock], i) => put('f' + i, 'filament', { brand: i % 2 ? 'Marca B' : 'Marca A', colorName, colorHex, type: 'pla', finish: i % 3 ? 'matte' : 'basic', remainingWeight, spoolsInStock, spoolPrice: 17.9 + i, spoolWeight: 1000, lowStockThreshold: 200, createdAt: iso(-90), updatedAt: iso(-3) }));
  put('pr0', 'printer', { name: 'Impresora 1', brand: 'Marca', model: 'Modelo', averagePowerW: 140, purchasePrice: 600, inQueue: true, hasMultiMaterial: true });
  put('s0', 'supply', { kind: 'packaging', category: 'box', name: 'Caja 20 × 15', packPrice: 14, packQuantity: 25, stock: 6, lowStockThreshold: 10, unit: 'ud' });
  put('s1', 'supply', { kind: 'hardware', category: 'magnet', name: 'Imán 6 × 2 mm', packPrice: 9, packQuantity: 100, stock: 74, lowStockThreshold: 20, unit: 'ud' });
  const cli = ['Ana Prueba', 'Luis Ejemplo', 'Marta Demo', 'Colegio Ficticio', 'Tienda Inventada'];
  cli.forEach((name, i) => put('c' + i, 'client', { name, email: `cliente${i}@ejemplo.com`, phone: '600 000 00' + i, source: ['instagram', 'whatsapp', 'referral', 'web', 'fair'][i], tags: i === 3 ? ['Colegio'] : [], nextFollowUp: i === 4 ? iso(-1) : null, createdAt: iso(-120 + i) }));
  const job = [['Letra 12 cm', 95, 0, 38], ['Bola con nombre', 70, 1, 22], ['Llavero nombre', 25, 2, 7], ['Puzzle nombre', 160, 3, 64]];
  job.forEach(([name, printMinutes, f, grams], i) => put('j' + i, 'job', { name, printMinutes, printerID: 'pr0', pieces: 1, prepMinutes: 5, postMinutes: 8, materials: [{ id: 'm' + i, filamentID: 'f' + f, grams, colorHex: fil[f][1], type: 'pla', label: fil[f][0], amsSlot: null }], extras: [], supplies: [], failurePercent: 5, profitMode: 'markup', profitPercent: 120, applyVAT: true, vatPercent: 21, rounding: 'half', createdAt: iso(-60), updatedAt: iso(-10) }));
  const prod = [['Letra para puerta', 9.5, 0, 'LETRA-01', 0], ['Bola con nombre', 8.5, 6, 'BOLA-01', 4], ['Llavero con nombre', 5, 12, 'LLAV-01', 5], ['Puzzle con nombre', 24, 2, 'PUZ-01', 2]];
  prod.forEach(([name, salePrice, stock, sku, low], i) => put('p' + i, 'product', { name, salePrice, stock, sku, lowStockThreshold: low, category: ['Decoración', 'Navidad', 'Regalos', 'Juegos'][i], jobID: 'j' + i, soldCount: 9 - i, createdAt: iso(-50), updatedAt: iso(-5) }));
  const O = [['quote', 0, 'Letras LUCÍA', 0, 5, 0, 5], ['accepted', 1, 'Bolas para la familia', 1, 8, 0, 1], ['accepted', 3, 'Llaveros fin de curso', 2, 30, 0, 9], ['printed', 2, 'Puzzle HUGO', 3, 1, 1, 0], ['delivered', 0, 'Bolas de Navidad', 1, 6, 1, null], ['delivered', 4, 'Llaveros feria', 2, 40, 1, null], ['quote', 2, 'Letras MATEO', 0, 5, 0, 12], ['delivered', 1, 'Puzzle ALMA', 3, 2, 1, null], ['cancelled', 0, 'Letras NORA', 0, 4, 0, null], ['delivered', 3, 'Letras de clase', 0, 22, 1, null]];
  const cost = [2.1, 1.7, 0.8, 5.4];
  O.forEach(([status, c, title, p, q, paid, due], i) => {
    const days = -(i * 7 + 2), done = ['accepted', 'printed', 'delivered'].includes(status);
    const unit = prod[p][1] / 1.21, total = Math.round(unit * q * 121) / 100;
    put('o' + i, 'order', { number: 14 - i, title, clientID: 'c' + c, status, priority: i === 1 ? 'urgent' : 'normal', quoteDate: iso(days - 1), acceptedDate: done ? iso(days) : null, printedDate: ['printed', 'delivered'].includes(status) ? iso(days + 1) : null, deliveredDate: status === 'delivered' ? iso(days + 1.5) : null, dueDate: due === null ? null : iso(due), validityDays: 15, discountKind: 'none', discountValue: 0, applyVAT: true, vatPercent: 21, charges: [], depositPercent: 50,
      payments: paid ? [{ id: 'pg' + i, date: iso(days + 1), amount: total, method: 'bizum', kind: 'final', note: '' }] : i === 1 ? [{ id: 'pg1', date: iso(days), amount: 20, method: 'bizum', kind: 'deposit', note: '' }] : [],
      items: [{ id: 'i' + i, kind: 'product', productID: 'p' + p, title: prod[p][0], details: '', quantity: q, unitPrice: unit, unitCost: cost[p], discountPercent: 0, fromStock: false }], notes: '', internalNotes: '', createdAt: iso(days - 1), updatedAt: iso(days + 1) });
  });
  put('e0', 'expense', { name: 'Tienda online', amount: 12, vatPercent: 21, category: 'software', period: 'monthly', startDate: iso(-200) });
  put('e1', 'expense', { name: 'Embalaje', amount: 34.5, vatPercent: 21, category: 'other', period: 'once', startDate: iso(-6) });
  put('post0', 'post', { title: 'Bolas personalizadas', productID: 'p1', platform: 'instagram', tone: 'friendly', format: 'portrait', caption: '', scheduledDate: iso(1), media: [], productMediaIDs: [] });

  const real = window.fetch.bind(window);
  const json = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  window.fetch = async (input, init) => {
    const r = new Request(input, init), u = new URL(r.url);
    if (!u.hostname.endsWith('supabase.co')) return real(input, init);
    if (!u.pathname.includes('/rest/v1/docs')) return json(u.pathname.includes('/storage/') ? { message: 'No disponible en la prueba' } : {}, u.pathname.includes('/storage/') ? 404 : 200);
    let rows = [...db.values()];
    for (const [k, v] of u.searchParams) if (['id', 'studio', 'kind', 'updated_at'].includes(k)) { const i = v.indexOf('.'), op = v.slice(0, i), x = v.slice(i + 1); rows = rows.filter((d) => (op === 'eq' ? d[k] === x : op === 'neq' ? d[k] !== x : d[k] >= x)); }
    const one = (r.headers.get('accept') || '').includes('pgrst.object');
    if (r.method === 'GET') { rows.sort((a, b) => (a.updated_at < b.updated_at ? -1 : 1)); const off = Number(u.searchParams.get('offset') || 0); return one ? (rows[0] ? json(rows[0]) : json({ code: 'PGRST116', details: '0 rows', message: '' }, 406)) : json(rows.slice(off)); }
    const body = await r.json();
    if (r.method === 'PATCH') { rows.forEach((d) => Object.assign(d, structuredClone(body), { updated_at: stamp() })); return json(rows); }
    const out = []; for (const x of [].concat(body)) { const d = { deleted: false, ...x, updated_at: stamp() }; db.set(x.id, d); out.push(d); }
    return json(out, 201);
  };
  window.WebSocket = class extends EventTarget { constructor() { super(); this.readyState = 0; } send() {} close() {} };
  window.confirm = () => true;
})();
