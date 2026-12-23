// Descarga las fotos y los archivos 3D del almacén privado para la copia de seguridad.
// Entra con el usuario de Mi3D (nunca con la clave service_role).
import { createClient } from '@supabase/supabase-js';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';

const URL_ = process.env.SUPABASE_URL ?? 'https://libgqfvbpfnwelnftxdw.supabase.co';
const KEY = 'sb_publishable_3fUPW14GbZYUPZajj4bDfg_TQuTfrlm';
const { MI3D_EMAIL: email, MI3D_PASSWORD: password } = process.env;

if (!email || !password) {
  console.log('::warning::La copia NO incluye fotos ni archivos 3D: faltan los secretos MI3D_EMAIL y MI3D_PASSWORD.');
  process.exit(0);
}

const db = createClient(URL_, KEY, { auth: { persistSession: false } });
const { error } = await db.auth.signInWithPassword({ email, password });
if (error) {
  console.error('::error::No se pudo entrar en Mi3D. Revisa los secretos MI3D_EMAIL y MI3D_PASSWORD.');
  process.exit(1);
}
const bucket = db.storage.from('archivos');
const root = resolve('copia/archivos');
let files = 0;
let bytes = 0;

async function walk(prefix) {
  for (let offset = 0; ; offset += 100) {
    const { data, error: e } = await bucket.list(prefix, { limit: 100, offset, sortBy: { column: 'name', order: 'asc' } });
    if (e) throw e;
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (!item.id) {
        await walk(path);
        continue;
      }
      const target = resolve(root, path);
      if (!target.startsWith(root + sep)) throw new Error('Ruta de archivo no válida en el almacén.');
      const { data: blob, error: d } = await bucket.download(path);
      if (d) throw d;
      const buf = Buffer.from(await blob.arrayBuffer());
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, buf);
      files += 1;
      bytes += buf.length;
    }
    if (data.length < 100) return;
  }
}

await walk('');
// El registro es público: solo números, sin nombres de archivo.
console.log(`Archivos copiados: ${files} (${(bytes / 1048576).toFixed(1)} MB)`);
