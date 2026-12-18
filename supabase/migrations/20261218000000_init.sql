-- Mi3D · esquema inicial
-- Un único almacén de documentos JSON (igual que la sincronización genérica de la app de iPhone):
-- cada fila es un filamento, impresora, pedido, cliente, ajuste... según "kind".
-- Así se pueden añadir campos o funciones nuevas sin tocar la base de datos.

create table if not exists public.docs (
  id          text primary key,
  studio      text not null default 'manono',
  kind        text not null,
  data        jsonb not null default '{}'::jsonb,
  deleted     boolean not null default false,
  updated_at  timestamptz not null default now(),
  updated_by  uuid default auth.uid()
);

create index if not exists docs_studio_updated_idx on public.docs (studio, updated_at);
create index if not exists docs_studio_kind_idx on public.docs (studio, kind) where not deleted;

-- La fecha de modificación la pone siempre el servidor (evita relojes mal puestos).
create or replace function public.docs_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

drop trigger if exists docs_touch_trg on public.docs;
create trigger docs_touch_trg
  before insert or update on public.docs
  for each row execute function public.docs_touch();

-- Seguridad: solo usuarios con sesión (el registro público está desactivado).
alter table public.docs enable row level security;

drop policy if exists "equipo lee" on public.docs;
create policy "equipo lee" on public.docs
  for select to authenticated using (true);

drop policy if exists "equipo inserta" on public.docs;
create policy "equipo inserta" on public.docs
  for insert to authenticated with check (true);

drop policy if exists "equipo modifica" on public.docs;
create policy "equipo modifica" on public.docs
  for update to authenticated using (true) with check (true);

-- No se borran filas: se marca deleted = true (necesario para sincronizar borrados).

-- Cambios en tiempo real entre el iPhone de uno y el del otro.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'docs'
  ) then
    alter publication supabase_realtime add table public.docs;
  end if;
end;
$$;

-- Archivos (fotos de pedidos, .3mf, logos). Privado.
insert into storage.buckets (id, name, public)
values ('archivos', 'archivos', false)
on conflict (id) do nothing;

drop policy if exists "equipo lee archivos" on storage.objects;
create policy "equipo lee archivos" on storage.objects
  for select to authenticated using (bucket_id = 'archivos');

drop policy if exists "equipo sube archivos" on storage.objects;
create policy "equipo sube archivos" on storage.objects
  for insert to authenticated with check (bucket_id = 'archivos');

drop policy if exists "equipo actualiza archivos" on storage.objects;
create policy "equipo actualiza archivos" on storage.objects
  for update to authenticated using (bucket_id = 'archivos') with check (bucket_id = 'archivos');

drop policy if exists "equipo borra archivos" on storage.objects;
create policy "equipo borra archivos" on storage.objects
  for delete to authenticated using (bucket_id = 'archivos');

-- Latido para que Supabase no pause el proyecto por inactividad.
-- No devuelve datos, solo la hora; se puede llamar sin sesión.
create or replace function public.ping()
returns timestamptz
language sql
security definer
set search_path = ''
as $$
  select now();
$$;

revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
