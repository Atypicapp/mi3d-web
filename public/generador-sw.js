// Sirve el generador dentro de Mi3D (lo carga el service worker de la app; ver src/generador.ts).
// Los archivos salen de la caché del dispositivo. El que falta se le pide a la pantalla de Mi3D,
// que es la que tiene la llave: aquí no se guarda ninguna clave.
(() => {
  const BASE = new URL('generador/', self.registration.scope).href;
  const CACHE = 'mi3d-generador';
  const LIBS = 'mi3d-generador-libs';
  const MAPA = BASE + '__mapa.json';
  const TIPOS = { html: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', wasm: 'application/wasm', woff2: 'font/woff2' };

  const respuesta = (cuerpo, ruta, status = 200) => {
    const tipo = TIPOS[ruta.split('.').pop().toLowerCase()] || 'text/plain';
    return new Response(cuerpo, { status, headers: { 'Content-Type': /^(text|application\/json)/.test(tipo) ? `${tipo}; charset=utf-8` : tipo, 'Cache-Control': 'no-store' } });
  };

  /** Pide un archivo a la ventana de Mi3D y espera a que lo deje en la caché. */
  async function pedir(sha) {
    const ventanas = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => !c.url.startsWith(BASE) && c.frameType === 'top-level');
    if (!ventanas.length) return false;
    return Promise.any(ventanas.map((v) => new Promise((bien, mal) => {
      const canal = new MessageChannel();
      const reloj = setTimeout(() => mal(new Error('tarda')), 45000);
      canal.port1.onmessage = (e) => { clearTimeout(reloj); if (e.data === true) bien(true); else mal(new Error('no')); };
      v.postMessage({ tipo: 'mi3d-generador', sha }, [canal.port2]);
    }))).catch(() => false);
  }

  async function servir(url) {
    let ruta = decodeURIComponent(url.pathname.slice(new URL(BASE).pathname.length));
    const cache = await caches.open(CACHE);
    const guardado = await cache.match(MAPA);
    const mapa = guardado ? (await guardado.json()).archivos : null;
    if (!mapa) return respuesta('Abre el generador desde Mi3D.', 'x.txt', 503);
    if (ruta === '' || ruta.endsWith('/')) ruta += 'index.html';
    else if (!mapa[ruta] && mapa[`${ruta}/index.html`]) return Response.redirect(`${BASE}${ruta}/`, 302);
    const sha = mapa[ruta];
    if (!sha) return respuesta('No existe en el generador.', 'x.txt', 404);
    const clave = `${BASE}__b/${sha}`;
    let r = await cache.match(clave);
    if (!r && (await pedir(sha))) r = await cache.match(clave);
    return r ? respuesta(await r.arrayBuffer(), ruta) : respuesta('No se ha podido descargar. Comprueba la conexión.', 'x.txt', 504);
  }

  /** Librerías con versión fija (OpenSCAD, visor 3D, zip…): se descargan una vez y quedan en el dispositivo. */
  async function libreria(peticion) {
    const cache = await caches.open(LIBS);
    const hay = await cache.match(peticion.url);
    if (hay) return hay;
    const r = await fetch(peticion.url, { mode: 'cors', credentials: 'omit' });
    if (r.ok) await cache.put(peticion.url, r.clone());
    return r;
  }

  self.addEventListener('fetch', (e) => {
    if (e.request.method !== 'GET') return;
    const url = new URL(e.request.url);
    if (url.href.startsWith(BASE)) e.respondWith(servir(url));
    else if (url.hostname === 'cdn.jsdelivr.net' && /^\/npm\/[\w.-]+@\d+\.\d+\.\d+\//.test(url.pathname)) e.respondWith(libreria(e.request));
  });
})();
