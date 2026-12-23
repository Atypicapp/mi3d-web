# Mi3D web · instrucciones para quien lo modifique

Gestión de un estudio de impresión 3D. Vite + TypeScript sin framework, con Supabase.
La estructura está en `README.md`; el estado y las tareas, en `docs/ESTADO.md`.

## Relevo entre chats (obligatorio)

El trabajo sigue en chats distintos que no comparten memoria. Lo que no esté escrito aquí, se pierde.

**Al empezar:**
1. Trae lo último (`git pull`) y lee entero `docs/ESTADO.md`.
2. Mira si hay ramas sin fusionar (`git branch -r`) y si `ESTADO.md` marca algo «en curso».
3. Si ella no pide algo concreto, dile en dos o tres líneas por dónde va y cuál es el siguiente punto.

**Antes de terminar cada respuesta en la que cambies algo** (no lo dejes para el final del chat, que puede cortarse):
1. Actualiza `docs/ESTADO.md`: versión publicada, lo hecho, lo que está a medias (con la rama y el
   siguiente paso exacto), lo pendiente en orden y lo que espera respuesta de ella.
2. Lo que pida ella y no se haga en el momento, apúntalo en «Pendiente» aunque no lo diga.
3. Si cambia una regla o una decisión, escríbela aquí o en «Decisiones tomadas».
4. Súbelo a GitHub junto con el cambio. Nada a medias solo en el chat: a una rama, y apuntada.
5. No borres puntos sin hacer. Los hechos pasan a «Historial» en una línea.
6. Dile en una línea que el relevo está al día.

El repositorio es **público**: en estas notas no van datos personales, claves, nombres de archivos suyos
ni fallos de seguridad sin resolver. Si algo así está pendiente, pon solo «hay un punto que contar en el chat».

## Cómo trabajar con ella

- En español y con respuestas cortas: lo lee en el iPhone. Si hay que pegar código, archivos completos y los pasos.
- Cambia solo lo que pide. Para los puntos pendientes: **primero el plan y esperar su OK**.
- Los cambios grandes van en una rama y con una versión de prueba con datos inventados (`pruebas/demo.sh`).
  Se publica cuando ella lo dice.
- Siempre se tiene que poder volver atrás: antes de publicar un cambio grande, crea y sube una rama
  `version-X.Y.Z` con lo publicado.

## Reglas técnicas

- **Publicar es subir a `main`.** Sube la versión en `package.json` y `package-lock.json`.
- Antes de subir: `npm run build` y las pruebas de `pruebas/README.md`.
- No rompas la compatibilidad de datos con la app de iPhone (Swift, en otro repositorio): mismos nombres de
  campo y fechas ISO sin milisegundos. **Esa app no se toca**: sigue funcionando en paralelo.
- El generador de modelos está en otro repositorio y lo lleva otra persona con su propia IA. Lee su
  `CLAUDE.md` y su `README.md` antes de tocarlo, y solo si ella lo pide.
- Nunca uses la clave `service_role` ni pongas claves o contraseñas en el código, el chat o los registros.
- Los registros de GitHub Actions son públicos: ni datos, ni nombres de archivo, ni secretos.
- Las copias de seguridad van siempre cifradas y el registro de usuarios sigue cerrado.
- La usan dos personas con un único usuario, a veces a la vez. Todo guardado pasa por `src/store.ts`, que
  mezcla los cambios (`src/merge.ts`). Si guardas algo leído en ese momento, usa `fresh = true`.
- Colores desde `src/temas.css`; el del estudio lo ajusta `applyStudioColor` (`src/studios.ts`). Contraste de 4,5 o más.
- La apariencia es de cada dispositivo (`src/apariencia.ts`), no de la cuenta, porque el usuario es compartido.
