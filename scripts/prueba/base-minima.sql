-- Lo justo de Supabase para poder cargar las migraciones en una base de datos vacía
-- (solo para comprobar que la copia de seguridad se puede restaurar).
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema storage;
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid, bucket_id text, name text, metadata jsonb);
alter table storage.objects enable row level security;
create publication supabase_realtime;
