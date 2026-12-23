# Mi3D web · estado y tareas

Última actualización: 24 de diciembre de 2026. Quien cambie algo, lo deja al día (ver `CLAUDE.md`).

## Ahora mismo

- **Publicada:** 0.28.0, en `main` (funciones que faltaban del iPhone, «Queda poco» por producto y Google Fonts en
  el aviso de privacidad).
- **A medias:** nada.
- **Para volver atrás:** ramas `version-0.27.0`, `version-0.26.0` y `version-0.25.0`. Los datos son compatibles.

## Espera algo de ella

- Pulsar Más → Web y publicación → «Actualizar toda la web» y mirar un catálogo en el móvil.
- Probar en su iPhone las funciones nuevas: solo se han probado en Chrome con datos inventados.

## Pendiente, en este orden

De cada uno: contarle el plan y esperar su OK.

1. **Acceso al generador de modelos.** Hay un punto que contar en el chat: pregúntale. Avisar antes a la otra persona.
2. **Pruebas con datos reales**, con ella delante.
3. **Dependencias:** quedan 4 avisos moderados de `workbox-build` (solo al compilar, sin arreglo publicado todavía).

## Decisiones tomadas

- **«Queda poco»:** se marca a mano en cada producto (`fewLeft`) y lo ve el cliente en el catálogo; pensado para
  artículos de temporada o sin personalizar. En los colores solo lo ve el estudio.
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

- **0.28.0** (24-12-2026): plan de impresión, producto desde un cálculo, paletas, botones rápidos, reabrir pedidos,
  presupuestos caducados, «Queda poco» y Google Fonts en el aviso de privacidad.
- **0.27.0** (24-12-2026): catálogos en 3D con imágenes, sin publicar el modelo.
- **0.26.0** (23-12-2026): generador de modelos dentro de Mi3D, archivos en los pedidos y espacio de Supabase.
- **Sin cambio de versión** (23-12-2026): las tareas programadas de GitHub se mantienen activas solas
  (`mantener-activo.yml`: las reactiva cada día y, tras 45 días sin cambios, sube un registro vacío a `main`).
- **0.25.0** (23-12-2026): sincronización sin pérdidas entre dispositivos, rediseño (Liquid Glass / Normal, claro
  y oscuro), deshacer al borrar, estados con color y explicaciones. Copia con prueba de restauración, comprobada
  en GitHub ese día. Notas de relevo y pruebas en el repositorio.
- **0.24.2** (23-12-2026): aviso de privacidad en los catálogos.
