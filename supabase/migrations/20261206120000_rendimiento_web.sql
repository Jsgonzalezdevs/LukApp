-- Qué tan rápido carga LukApp en el teléfono de la gente, medido ahí mismo.
--
-- Una fila por métrica de una carga de página: LCP (cuánto tarda en verse lo
-- principal), CLS (cuánto salta), INP (cuánto tarda en responder a un toque),
-- FCP y TTFB (para explicar un LCP malo) y JS (KB comprimidos de JavaScript
-- que bajaron antes de terminar de cargar).
--
-- Lo que NO está es la decisión, igual que en `visitas`: no hay IP, ni user
-- agent, ni cuenta, ni URL completa. `vista` es un número al azar que vive lo
-- que dura la pestaña abierta; solo junta las métricas de una misma carga y no
-- permite seguir a nadie de una visita a otra.

create table if not exists public.rendimiento_web (
  id          bigint generated always as identity primary key,
  vista       text not null check (vista ~ '^[a-z0-9]{8,32}$'),
  metrica     text not null check (metrica in ('LCP', 'CLS', 'INP', 'FCP', 'TTFB', 'JS')),
  -- Los techos coinciden con los de src/lib/rendimientoWeb.ts: por encima no
  -- es una medida, es un reloj roto.
  valor       double precision not null check (
    valor >= 0 and valor <= case metrica
      when 'CLS' then 50
      when 'INP' then 60000
      when 'JS' then 50000
      else 120000
    end
  ),
  navegacion  text check (navegacion is null or navegacion in (
    'navigate', 'reload', 'back-forward', 'back-forward-cache', 'prerender', 'restore'
  )),
  superficie  text not null check (superficie in ('portada', 'app', 'blog')),
  dispositivo text not null check (dispositivo in ('movil', 'tablet', 'escritorio')),
  conexion    text check (conexion is null or conexion in ('slow-2g', '2g', '3g', '4g')),
  instalada   boolean not null default false,
  version     text not null check (version ~ '^\d{1,3}\.\d{1,3}\.\d{1,3}$'),
  -- Truncado a la hora, como las visitas: para un percentil la hora exacta sobra.
  creado_en   timestamptz not null default date_trunc('hour', now())
);

create index if not exists rendimiento_web_creado_idx on public.rendimiento_web (creado_en desc, id);

alter table public.rendimiento_web enable row level security;

-- La función del borde inserta con la clave publicable y sin sesión, o sea
-- como `anon`. Solo INSERT: no puede leer, cambiar ni borrar lo de nadie.
drop policy if exists rendimiento_web_insertar on public.rendimiento_web;
create policy rendimiento_web_insertar on public.rendimiento_web
  for insert to anon
  with check (true);

-- Leer es solo del superadmin; el panel lee además por el servidor con la
-- llave de servicio, que valida el permiso `ver_visitantes`.
drop policy if exists rendimiento_web_leer on public.rendimiento_web;
create policy rendimiento_web_leer on public.rendimiento_web
  for select to authenticated
  using (public.es_admin());

-- Noventa días alcanzan para comparar antes y después de optimizar, y es el
-- mismo plazo que se guarda el tráfico.
create or replace function public.purgar_rendimiento_web()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.rendimiento_web where creado_en < now() - interval '90 days';
$$;

revoke all on function public.purgar_rendimiento_web() from public;

do $$
begin
  perform cron.schedule('purgar-rendimiento-web', '50 5 * * *', 'select public.purgar_rendimiento_web()');
exception
  when others then
    raise notice 'pg_cron no disponible: agenda purgar_rendimiento_web() a mano.';
end $$;
