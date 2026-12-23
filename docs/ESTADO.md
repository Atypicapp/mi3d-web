# Mi3D web · estado y tareas

Última actualización: 23 de diciembre de 2026. Quien cambie algo, lo deja al día (ver `CLAUDE.md`).

## Ahora mismo

- **Publicada:** 0.26.0, en `main` (generador dentro de Mi3D).
- **A medias:** rama `giro` (0.27.0), terminada y probada, sin publicar: vista 3D de los catálogos con imágenes en lugar
  del modelo, y herramientas de compilar al día. Siguiente paso: cuando ella diga que sí, fusionarla en `main`, pulsar
  Más → Web y publicación → «Actualizar toda la web» y mirar un catálogo en el móvil. Ese botón cambia los catálogos
  publicados y quita los modelos antiguos (en el historial de GitHub de la web siguen estando).
- **Para volver atrás:** ramas `version-0.25.0` y `version-0.24.2`. Los datos son compatibles.

## Espera algo de ella

- Crear la llave de GitHub de solo lectura para el generador y ponerla en Más → Web y publicación.
- Decir si se publica la 0.27.0.
- Elegir qué funciones de la app de iPhone quiere en la web (lista de abajo).
- Probar en su iPhone: solo se ha probado en Chrome con tamaños de iPhone, iPad y Mac.

## Pendiente, en este orden

De cada uno: contarle el plan y esperar su OK.

1. **Acceso al generador de modelos.** Hay un punto que contar en el chat: pregúntale. Avisar antes a la otra persona.
2. **Lo que tiene la app de iPhone y le falta a la web** (comparado leyendo el código; que elija ella):
   - Plan de impresión: agrupar lo pendiente por colores para cambiar menos de filamento.
   - Crear un producto desde un cálculo, con su precio y su foto.
   - Crear y cambiar paletas de colores (ahora solo se usan las importadas).
   - Botones rápidos: abrir una bobina nueva, sumar o gastar 1 de un artículo, apuntar 1 vendido.
   - Reabrir un pedido como presupuesto y marcar los presupuestos caducados.
   - Marca «Queda poco» en los colores del catálogo.
   - No hacen falta: asistente inicial, carpeta compartida, Apple Intelligence y avisos del teléfono.
3. **Pruebas con datos reales**, con ella delante.
4. **Aviso de privacidad de los catálogos:** faltan el titular y el NIF. Los tiene que poner ella.
5. **Dependencias:** quedan 4 avisos moderados de `workbox-build` (solo al compilar, sin arreglo publicado todavía).

## Decisiones tomadas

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

- **0.26.0** (23-12-2026): generador de modelos dentro de Mi3D, archivos en los pedidos y espacio de Supabase.
- **Sin cambio de versión** (23-12-2026): las tareas programadas de GitHub se mantienen activas solas
  (`mantener-activo.yml`: las reactiva cada día y, tras 45 días sin cambios, sube un registro vacío a `main`).
- **0.25.0** (23-12-2026): sincronización sin pérdidas entre dispositivos, rediseño (Liquid Glass / Normal, claro
  y oscuro), deshacer al borrar, estados con color y explicaciones. Copia con prueba de restauración, comprobada
  en GitHub ese día. Notas de relevo y pruebas en el repositorio.
- **0.24.2** (23-12-2026): aviso de privacidad en los catálogos.
