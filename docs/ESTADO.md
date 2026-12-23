# Mi3D web · estado y tareas

Última actualización: 24 de diciembre de 2026. Quien cambie algo, lo deja al día (ver `CLAUDE.md`).

## Ahora mismo

- **Publicada:** 0.27.0, en `main` (vista 3D de los catálogos con imágenes).
- **A medias:** rama `funciones-iphone` (0.28.0), terminada y probada con datos inventados, sin publicar: plan de
  impresión, producto desde un cálculo, paletas de colores, botones rápidos de stock, reabrir pedidos y presupuestos
  caducados, y «Queda poco» al elegir colores. Siguiente paso: cuando ella diga que sí, fusionarla en `main`.
- **Para volver atrás:** ramas `version-0.26.0`, `version-0.25.0` y `version-0.24.2`. Los datos son compatibles.

## Espera algo de ella

- Decir si se publica la 0.28.0.
- Pulsar Más → Web y publicación → «Actualizar toda la web» (si no lo ha hecho) y mirar un catálogo en el móvil.
- Decir si «Queda poco» lo debe ver también el cliente en el catálogo (ahora solo el estudio, como en el iPhone).
- Probar en su iPhone: solo se ha probado en Chrome con tamaños de iPhone, iPad y Mac.

## Pendiente, en este orden

De cada uno: contarle el plan y esperar su OK.

1. **Acceso al generador de modelos.** Hay un punto que contar en el chat: pregúntale. Avisar antes a la otra persona.
2. **Pruebas con datos reales**, con ella delante.
3. **Dependencias:** quedan 4 avisos moderados de `workbox-build` (solo al compilar, sin arreglo publicado todavía).

## Decisiones tomadas

- **Aviso de privacidad:** de momento no quiere poner titular ni NIF. No volver a pedirlo salvo que empiecen a vender.
- **Cookies:** sin ventana de aceptar o rechazar, porque los catálogos solo guardan lo técnico (el pedido y el nombre).
  Si se añade analítica o publicidad, haría falta.
- **Alojamiento:** se queda como está (GitHub Pages, repositorio público). En los bloqueos de los días de fútbol usa una
  VPN. No volver a proponer el cambio si no lo pide.
- **Giro de los catálogos** (`src/spin.ts`): 30 vistas a 4 alturas. Los canales de la imagen guardan la luz de cada grupo
  de color, no el color, y la página los pinta. Si se cambia el formato, subir `SPIN.version`.
- **Generador dentro de Mi3D** (`src/generador.ts`, `public/generador-sw.js`): no se copia ningún diseño ni aquí (es
  público) ni en Supabase. Se lee de su repositorio con una llave guardada en el documento privado `secret`, y cada
  dispositivo guarda en su caché lo que usa. El repositorio del generador no se toca: sus descargas se recogen desde fuera.
- Los archivos generados se guardan en el pedido (`generatedFiles`) y ocupan unos 200 KB cada uno. Al 95 % del límite
  de Supabase deja de guardar y avisa.
- No publicar catálogos desde la app de iPhone: se perdería el aviso de privacidad.
- La apariencia se guarda en cada dispositivo, porque dos personas comparten el usuario.
- Si dos dispositivos cambian lo mismo, se mezclan los campos; en el mismo campo gana el último que guarda. Lo
  borrado en uno y cambiado en el otro se conserva.
- La copia semanal se restaura en una base de datos vacía antes de guardarse; si falla, la tarea sale en rojo.

## Historial

- **0.27.0** (24-12-2026): catálogos en 3D con imágenes, sin publicar el modelo.
- **0.26.0** (23-12-2026): generador de modelos dentro de Mi3D, archivos en los pedidos y espacio de Supabase.
- **Sin cambio de versión** (23-12-2026): las tareas programadas de GitHub se mantienen activas solas
  (`mantener-activo.yml`: las reactiva cada día y, tras 45 días sin cambios, sube un registro vacío a `main`).
- **0.25.0** (23-12-2026): sincronización sin pérdidas entre dispositivos, rediseño (Liquid Glass / Normal, claro
  y oscuro), deshacer al borrar, estados con color y explicaciones. Copia con prueba de restauración, comprobada
  en GitHub ese día. Notas de relevo y pruebas en el repositorio.
- **0.24.2** (23-12-2026): aviso de privacidad en los catálogos.
