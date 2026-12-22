// Estas dos claves son PÚBLICAS por diseño (van en cualquier web con Supabase).
// Los datos los protegen las reglas RLS de la base de datos y el login.
// La clave secreta (service_role) NUNCA va aquí.
export const SUPABASE_URL: string =
  import.meta.env.VITE_SUPABASE_URL ?? 'https://libgqfvbpfnwelnftxdw.supabase.co';

export const SUPABASE_KEY: string =
  import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable_3fUPW14GbZYUPZajj4bDfg_TQuTfrlm';

// Estudio activo. La tabla guarda varios estudios (columna `studio`); cada dispositivo elige el suyo
// y, al cambiar, la app se recarga para que nada se mezcle. El primero conserva los nombres de siempre.
export const LEGACY_STUDIO = 'manono';
const LS_STUDIO = 'mi3d-studio';

function readStudio(): string {
  try {
    return localStorage.getItem(LS_STUDIO) || LEGACY_STUDIO;
  } catch {
    return LEGACY_STUDIO;
  }
}

export const STUDIO: string = readStudio();
export const setCurrentStudio = (id: string): void => {
  try {
    localStorage.setItem(LS_STUDIO, id);
  } catch {
    /* sin almacenamiento: se queda en el estudio actual */
  }
};
export const forgetCurrentStudio = (): void => {
  try {
    localStorage.removeItem(LS_STUDIO);
  } catch {
    /* nada */
  }
};

// Identificadores que dependen del estudio (el primero mantiene los de la versión anterior).
export const settingsIdFor = (id: string): string => (id === LEGACY_STUDIO ? 'settings-manono' : `settings-${id}`);
export const secretIdFor = (id: string): string => (id === LEGACY_STUDIO ? 'secret-web' : `secret-${id}`);
export const dbNameFor = (id: string): string => (id === LEGACY_STUDIO ? 'mi3d' : `mi3d-${id}`);
export const settingsId = (): string => settingsIdFor(STUDIO);
export const secretId = (): string => secretIdFor(STUDIO);
