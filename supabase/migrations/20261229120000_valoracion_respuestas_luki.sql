-- 👍 y 👎 de las respuestas de Luki.
--
-- Va en el propio mensaje y no en otra tabla: hay una valoración por respuesta,
-- vuelve con la conversación al reabrirla y se borra con ella o con la cuenta
-- (on delete cascade). registro_eventos no servía: borra la actividad a los 30
-- días y no deja cambiar de opinión.
--
-- Solo agrega columnas opcionales: las apps ya instaladas siguen igual. La
-- política ia_mensajes_propios ya limita cada fila a su dueño.
alter table public.ia_mensajes
  add column if not exists util boolean,
  add column if not exists motivo_valoracion text,
  add column if not exists valorado_en timestamptz;

alter table public.ia_mensajes
  drop constraint if exists ia_mensajes_valoracion_valida;
-- `is true` y no solo la expresión: con `util` en blanco daría null, y un check
-- que da null se acepta.
alter table public.ia_mensajes
  add constraint ia_mensajes_valoracion_valida check (
    (util is null or rol = 'assistant')
    and (util is null) = (valorado_en is null)
    and (
      motivo_valoracion is null
      or (util is false and motivo_valoracion in ('cifras', 'no_responde', 'ofensiva', 'otro')) is true
    )
  );

-- Para el porcentaje del panel. Casi ningún mensaje se valora: el índice es mínimo.
create index if not exists ia_mensajes_valorados_idx
  on public.ia_mensajes (valorado_en desc) where util is not null;
