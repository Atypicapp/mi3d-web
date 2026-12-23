-- Espacio ocupado, para avisar antes de llegar al límite del plan gratuito.
-- Solo dos números; hace falta haber entrado.
create or replace function public.uso_espacio()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'archivos', coalesce((select sum((o.metadata ->> 'size')::bigint) from storage.objects o), 0),
    'base', pg_database_size(current_database())
  );
$$;

revoke all on function public.uso_espacio() from public, anon;
grant execute on function public.uso_espacio() to authenticated;
