# Mi3D web · estado y tareas

Última actualización: 23 de diciembre de 2026. Quien cambie algo, lo deja al día (ver `CLAUDE.md`).

## Ahora mismo

- **Publicada:** 0.25.0, en `main`.
- **A medias:** rama `generador` (0.26.0), terminada y probada, sin publicar. Siguiente paso: cuando ella diga que sí,
  fusionarla en `main` (aplica también la migración `uso_espacio`) y que ponga la llave en Más → Web y publicación.
- **Para volver atrás:** rama `version-0.24.2` (antes del rediseño). Los datos son compatibles.

## Espera algo de ella

- Probar la 0.25.0 en su iPhone: solo se ha probado en Chrome con tamaños de iPhone, iPad y Mac.
- Decir si se publica la 0.26.0 y crear la llave de GitHub de solo lectura para el generador.
- Decir si se prepara el cambio de alojamiento.

## Pendiente, en este orden

De cada uno: contarle el plan y esperar su OK.

1. **Acceso al generador de modelos.** Hay un punto que contar en el chat: pregúntale. Avisar antes a la otra persona.
2. **Vista 3D de los catálogos.** Cambiarla por un giro hecho con imágenes, volver a publicar los catálogos y
   quitar los modelos ya subidos.
3. **Alojamiento.** Hacer privado este repositorio y servir la web fuera de GitHub Pages y de Cloudflare, para que no
   la corten los bloqueos de los días de fútbol. Ojo: Supabase también va por Cloudflare, así que hay que pasar sus
   llamadas por el alojamiento nuevo. Propuesta: Netlify. Primero publicar allí y probar; después, hacerlo privado.
4. **Igualar con la app de iPhone.** Comparar pantalla por pantalla y hacer la lista de lo que falta (sin hacer).
5. **Pruebas con datos reales**, con ella delante.
6. **Aviso de privacidad de los catálogos:** faltan el titular y el NIF. Los tiene que poner ella.
7. **Dependencias de desarrollo:** `npm audit` avisaba de 6 vulnerabilidades en las herramientas de compilar
   (no van en la web publicada). Actualizarlas con cuidado y repetir las pruebas.

## Decisiones tomadas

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

- **Sin cambio de versión** (23-12-2026): las tareas programadas de GitHub se mantienen activas solas
  (`mantener-activo.yml`: las reactiva cada día y, tras 45 días sin cambios, sube un registro vacío a `main`).
- **0.25.0** (23-12-2026): sincronización sin pérdidas entre dispositivos, rediseño (Liquid Glass / Normal, claro
  y oscuro), deshacer al borrar, estados con color y explicaciones. Copia con prueba de restauración, comprobada
  en GitHub ese día. Notas de relevo y pruebas en el repositorio.
- **0.24.2** (23-12-2026): aviso de privacidad en los catálogos.
