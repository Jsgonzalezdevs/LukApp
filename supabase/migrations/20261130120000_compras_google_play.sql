-- Premium comprado con Google Play Billing desde la app Android.
--
-- Google identifica cada suscripción por un purchaseToken que dura toda la
-- vida de la suscripción (renovaciones incluidas), mientras que cada cobro
-- trae un orderId nuevo. El token liga la compra con una sola cuenta de
-- LukApp; el orderId es la referencia idempotente que recibe
-- `activar_premium_pasarela`, así cada renovación queda como su propia fila.

create table if not exists public.compras_google_play (
  purchase_token    text primary key check (char_length(purchase_token) between 10 and 1000),
  user_id           uuid not null references public.perfiles(id) on delete cascade,
  product_id        text not null check (char_length(product_id) between 1 and 150),
  plan_base         text check (plan_base is null or plan_base in ('mensual', 'anual')),
  ultimo_order_id   text check (ultimo_order_id is null or char_length(ultimo_order_id) <= 200),
  estado            text not null check (estado in ('activa', 'pendiente', 'vencida', 'revocada', 'en_espera')),
  vence_en          timestamptz,
  reconocida        boolean not null default false,
  creada_en         timestamptz not null default now(),
  actualizada_en    timestamptz not null default now()
);

-- La reconciliación pregunta "¿esta persona tiene otra compra de Google
-- vigente?" antes de quitar Premium; sin este índice sería un barrido.
create index if not exists compras_google_play_usuario_idx
  on public.compras_google_play (user_id, estado, vence_en desc);

-- Igual que el resto de tablas de cobro: sin políticas, el navegador no ve
-- ni toca nada. Solo el servidor, con service_role, después de comprobar la
-- compra con Google.
alter table public.compras_google_play enable row level security;
revoke all on table public.compras_google_play from public, anon, authenticated;
grant all on table public.compras_google_play to service_role;

-- Un reembolso o un vencimiento en la tienda debe quitar el beneficio que
-- esa misma tienda otorgó, sin tocar una cortesía del superadmin ni un pago
-- de otra pasarela. El evento no lleva referencia externa porque el índice
-- único (pasarela, referencia_externa) ya la ocupa el evento de activación.
create or replace function public.finalizar_premium_pasarela(
  p_usuario uuid,
  p_pasarela text,
  p_motivo text
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_suscripcion public.suscripciones;
  v_total integer := 0;
  v_motivo text := left(nullif(trim(coalesce(p_motivo, '')), ''), 500);
begin
  if p_usuario is null or p_pasarela is null
    or char_length(trim(p_pasarela)) not between 2 and 60 then
    raise exception 'Faltan datos para finalizar la suscripción.' using errcode = '22023';
  end if;

  -- Mismo bloqueo que activar y otorgar: una renovación y un vencimiento que
  -- lleguen a la vez se ordenan en lugar de pisarse.
  perform 1 from public.perfiles where id = p_usuario for update;
  if not found then
    return 0;
  end if;

  for v_suscripcion in
    update public.suscripciones
       set estado = 'cancelada', finalizada_en = now()
     where user_id = p_usuario
       and estado = 'activa'
       and origen = 'pasarela'
       and pasarela = trim(p_pasarela)
    returning *
  loop
    v_total := v_total + 1;
    insert into public.eventos_facturacion (
      user_id, suscripcion_id, tipo, pasarela, detalle
    ) values (
      p_usuario, v_suscripcion.id, 'premium_cancelado', trim(p_pasarela),
      coalesce(v_motivo, 'La pasarela informó que la suscripción terminó.')
    );
  end loop;

  return v_total;
end;
$$;

revoke all on function public.finalizar_premium_pasarela(uuid, text, text) from public, anon, authenticated;
grant execute on function public.finalizar_premium_pasarela(uuid, text, text) to service_role;
