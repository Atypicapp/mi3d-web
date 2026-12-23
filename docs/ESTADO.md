# Mi3D web · estado y tareas

Última actualización: 23 de diciembre de 2026. Quien cambie algo, lo deja al día (ver `CLAUDE.md`).

## Ahora mismo

- **Publicada:** 0.25.0, en `main`.
- **A medias:** nada. La rama `rediseno` ya está fusionada.
- **Para volver atrás:** rama `version-0.24.2` (antes del rediseño). Los datos son compatibles.

## Espera algo de ella

- Probar la 0.25.0 en su iPhone: solo se ha probado en Chrome con tamaños de iPhone, iPad y Mac.
- Decir por qué punto pendiente seguir.

## Pendiente, en este orden

Ninguno está empezado. De cada uno: contarle el plan y esperar su OK.

1. **Acceso al generador de modelos.** Hay un punto que contar en el chat: pregúntale. Avisar antes a la otra persona.
2. **Que las tareas programadas no se paren solas** (recomendada). GitHub desactiva las de los repositorios públicos
   tras 60 días sin actividad: aquí, la copia semanal y la consulta que evita que Supabase se pause. Plan: que
   `mantener-activo.yml` las vuelva a activar con la API de GitHub (`actions: write`). Igual en TimiCal.
3. **Vista 3D de los catálogos.** Cambiarla por un giro hecho con imágenes, volver a publicar los catálogos y
   quitar los modelos ya subidos.
4. **Generador dentro de Mi3D.** Empezar por una prueba pequeña con un solo producto. Pesa unos 35 MB y el plan
   gratuito de Supabase da 1 GB para archivos: medirlo antes.
5. **Igualar con la app de iPhone.** Comparar pantalla por pantalla y hacer la lista de lo que falta (sin hacer).
6. **Pruebas con datos reales**, con ella delante.
7. **Aviso de privacidad de los catálogos:** faltan el titular y el NIF. Los tiene que poner ella.
8. **Dependencias de desarrollo:** `npm audit` avisaba de 6 vulnerabilidades en las herramientas de compilar
   (no van en la web publicada). Actualizarlas con cuidado y repetir las pruebas.

## Decisiones tomadas

- No publicar catálogos desde la app de iPhone: se perdería el aviso de privacidad.
- La apariencia se guarda en cada dispositivo, porque dos personas comparten el usuario.
- Si dos dispositivos cambian lo mismo, se mezclan los campos; en el mismo campo gana el último que guarda. Lo
  borrado en uno y cambiado en el otro se conserva.
- La copia semanal se restaura en una base de datos vacía antes de guardarse; si falla, la tarea sale en rojo.

## Historial

- **0.25.0** (23-12-2026): sincronización sin pérdidas entre dispositivos, rediseño (Liquid Glass / Normal, claro
  y oscuro), deshacer al borrar, estados con color y explicaciones. Copia con prueba de restauración, comprobada
  en GitHub ese día. Notas de relevo y pruebas en el repositorio.
- **0.24.2** (23-12-2026): aviso de privacidad en los catálogos.
