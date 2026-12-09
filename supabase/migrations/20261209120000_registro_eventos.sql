-- Registro de eventos: lo que hace la gente en LukApp y lo que falla.
--
-- Complementa a registro_auditoria (acciones sensibles de administradores, que
-- se guardan para siempre). Aquí cae todo lo demás, con caducidad:
--
--   * tipo 'actividad': guardó, editó o eliminó algo; entró o salió.
--   * tipo 'error':     una petición que falló, un error de JavaScript, una
--                       pantalla que se cayó, un 500 de la API.
--
-- Qué NO se guarda: montos, descripciones, notas ni el cuerpo de ninguna
-- petición. Solo el tipo de acción, la tabla o ruta y el código de respuesta.
--
-- Escriben dos orígenes:
--   * 'servidor': la API de Render, con service_role.
--   * 'app':      el navegador, con la clave publicable. La política de abajo
--                 solo le deja insertar filas a su propio nombre (y errores
--                 anónimos, para los fallos de antes de iniciar sesión). Nadie
--                 fuera de service_role puede leer.

create table if not exists public.registro_eventos (
  id uuid primary key default gen_random_uuid(),
  creado_en timestamptz not null default now(),
  tipo text not null check (tipo in ('actividad', 'error')),
  origen text not null check (origen in ('app', 'servidor')),
  usuario_id uuid null references auth.users(id) on delete set null,
  usuario_email text null check (char_length(usuario_email) <= 320),
  accion text not null check (char_length(accion) between 1 and 160),
  ruta text null check (char_length(ruta) <= 300),
  estado integer null check (estado between 0 and 999),
  duracion_ms integer null check (duracion_ms >= 0),
  veces integer not null default 1 check (veces between 1 and 10000),
  detalle text null check (char_length(detalle) <= 1000),
  version_app text null check (char_length(version_app) <= 20),
  dispositivo text null check (char_length(dispositivo) <= 40)
);

create index if not exists registro_eventos_tipo_fecha_idx
  on public.registro_eventos (tipo, creado_en desc);
create index if not exists registro_eventos_usuario_fecha_idx
  on public.registro_eventos (usuario_id, creado_en desc);

alter table public.registro_eventos enable row level security;
revoke all on table public.registro_eventos from public, anon, authenticated;
grant insert on table public.registro_eventos to anon, authenticated;

drop policy if exists registro_eventos_insertar on public.registro_eventos;
create policy registro_eventos_insertar on public.registro_eventos
  for insert to anon, authenticated
  with check (
    origen = 'app'
    and (
      usuario_id = auth.uid()
      or (usuario_id is null and tipo = 'error')
    )
  );

-- El navegador no decide ni la hora ni el correo: la hora es la del servidor y
-- el correo sale de auth.users. Así una fila no se puede fechar hacia atrás ni
-- firmar con el correo de otra persona.
create or replace function public.completar_registro_evento()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.origen = 'app' then
    new.creado_en := now();
    new.usuario_email := null;
  end if;
  if new.usuario_id is not null then
    select u.email into new.usuario_email from auth.users u where u.id = new.usuario_id;
  end if;
  return new;
end;
$$;

revoke all on function public.completar_registro_evento() from public;

drop trigger if exists registro_eventos_completar on public.registro_eventos;
create trigger registro_eventos_completar
  before insert on public.registro_eventos
  for each row execute function public.completar_registro_evento();

-- ---------------------------------------------------------------------------
-- Caducidad: la actividad dura 30 días y los errores 90. Es lo que mantiene la
-- tabla pequeña aunque la app crezca.
create or replace function public.purgar_registro_eventos()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.registro_eventos
  where (tipo = 'actividad' and creado_en < now() - interval '30 days')
     or (tipo = 'error' and creado_en < now() - interval '90 days');
$$;

revoke all on function public.purgar_registro_eventos() from public;

do $$
begin
  perform cron.schedule('purgar-registro-eventos', '40 5 * * *', 'select public.purgar_registro_eventos()');
exception
  when others then
    raise notice 'pg_cron no está disponible: ejecuta "select public.purgar_registro_eventos();" a mano de vez en cuando, o activa pg_cron y vuelve a correr este bloque.';
end;
$$;
