# Mi3D

Gestión del estudio de impresión 3D como **app web instalable (PWA)**. Funciona en iPhone, iPad y Mac,
sin cuenta de desarrollador de Apple y sin renovaciones.

- Web: https://atypicapp.github.io/mi3d-web/
- Datos y login: Supabase (plan gratuito)
- Publicación: GitHub Pages (automática en cada cambio en `main`)

## Instalar en el iPhone
1. Abrir la web en **Safari**.
2. Compartir › **Añadir a pantalla de inicio**.

## Estructura
- `src/` — la web (Vite + TypeScript, sin framework).
- `supabase/migrations/` — esquema de la base de datos. Se aplica solo con GitHub Actions.
- `.github/workflows/` — publicar la web, migrar la base de datos y copia de seguridad semanal.
- `assets/icono-original.png` — icono original; los tamaños de `public/icons/` salen de él.

## Secretos de GitHub necesarios
`SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_ID`, `SUPABASE_DB_PASSWORD`.

## Continuar el trabajo
Estado y tareas en `docs/ESTADO.md`; instrucciones en `CLAUDE.md`; pruebas en `pruebas/README.md`.

## Datos
Todo se guarda en una tabla `docs` (un documento JSON por filamento, impresora, pedido...) con los mismos nombres de campo que la app de iPhone.
La app guarda al momento en el móvil, envía los cambios en cuanto hay red y los recibe en tiempo real.
Los borrados son lógicos (`deleted = true`) para que lleguen al otro dispositivo.
