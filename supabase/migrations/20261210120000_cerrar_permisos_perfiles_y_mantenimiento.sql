-- Cierra dos permisos que quedaban abiertos desde el navegador (v12.9.0).
--
-- 1. perfiles
--    La política perfiles_editar_apodo dejaba a cada persona hacer UPDATE
--    directo a su fila, y solo comprobaba que no cambiara rol, email ni rol
--    personalizado. Con la clave publicable se podía poner de usuario
--    «soporte» o «lukapp», saltándose la validación de nombres reservados del
--    servidor, o reescribir su created_at y su último acceso.
--
--    Nada escribe en perfiles desde el navegador ni desde Android: el apodo va
--    por /api/mi-cuenta/apodo (service_role, que no pasa por RLS), el ranking
--    por fijar_visibilidad_ranking (security definer) y la fila nace con el
--    trigger crear_perfil. Se quitan la política y el permiso; leer sigue igual.
drop policy if exists perfiles_editar_apodo on public.perfiles;
revoke insert, update, delete on table public.perfiles from anon, authenticated;

-- 2. Funciones de mantenimiento
--    «revoke all ... from public» no quita el EXECUTE que Supabase concede por
--    defecto a anon y authenticated, así que cualquiera con la clave publicable
--    podía llamarlas por /rest/v1/rpc: rehacer resúmenes de visitas o forzar
--    purgas. Solo las corren pg_cron (como postgres) y el servidor con
--    service_role, a los que esto no afecta.
--
--    Se revisa que cada una exista: si alguna migración anterior no se aplicó,
--    esta sigue adelante en vez de fallar a mitad.
do $$
declare
  funcion text;
begin
  foreach funcion in array array[
    'public.resumir_visitas(date)',
    'public.purgar_visitas()',
    'public.purgar_telemetria_ia()',
    'public.purgar_rendimiento_web()',
    'public.purgar_registro_eventos()'
  ] loop
    if to_regprocedure(funcion) is not null then
      execute format('revoke execute on function %s from anon, authenticated', funcion);
    end if;
  end loop;
end
$$;

-- Comprobación, para correr aparte después de aplicar. Las dos deben dar 0 filas:
--
-- select policyname from pg_policies
--  where schemaname = 'public' and tablename = 'perfiles' and cmd <> 'SELECT';
--
-- select p.proname, r.rolname
--   from pg_proc p
--   join pg_namespace n on n.oid = p.pronamespace
--   cross join (values ('anon'), ('authenticated')) as r(rolname)
--  where n.nspname = 'public'
--    and p.proname in ('resumir_visitas', 'purgar_visitas', 'purgar_telemetria_ia',
--                      'purgar_rendimiento_web', 'purgar_registro_eventos')
--    and has_function_privilege(r.rolname, p.oid, 'execute');
