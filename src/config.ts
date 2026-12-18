// Estas dos claves son PÚBLICAS por diseño (van en cualquier web con Supabase).
// Los datos los protegen las reglas RLS de la base de datos y el login.
// La clave secreta (service_role) NUNCA va aquí.
export const SUPABASE_URL: string =
  import.meta.env.VITE_SUPABASE_URL ?? 'https://libgqfvbpfnwelnftxdw.supabase.co';

export const SUPABASE_KEY: string =
  import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'sb_publishable_3fUPW14GbZYUPZajj4bDfg_TQuTfrlm';

// Estudio activo (la tabla admite varios estudios).
export const STUDIO = 'manono';
