-- Bot de WhatsApp: qué WhatsApp anota en qué cuenta.
--
-- No se guarda ningún teléfono. Meta identifica a cada persona ante LukApp con
-- un id propio del negocio (BSUID, «CO.1349…»), que llega en todos los mensajes
-- aunque la persona oculte su número con un nombre de usuario. Si cambia de
-- número, Meta le da otro id: quien herede la línea no hereda la cuenta.
create table if not exists public.whatsapp_vinculos (
  -- Una cuenta de LukApp tiene un solo WhatsApp, y un WhatsApp una sola cuenta:
  -- así un mensaje nunca tiene que preguntar en cuál de las dos se anota.
  user_id       uuid primary key references auth.users (id) on delete cascade,
  wa_usuario    text not null unique,
  conectado_en  timestamptz not null default now(),
  -- La última vez que se anotó algo: deja ver en la app si de verdad funciona.
  usado_en      timestamptz
);

-- El código que la app pone en el mensaje «Conectar LukApp …». Se guarda su
-- sha256, vence pronto y se borra al usarse. Uno por cuenta: pedir otro anula
-- el anterior.
create table if not exists public.whatsapp_codigos (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  hash      text not null unique,
  vence_en  timestamptz not null
);

-- RLS encendida y SIN políticas, igual que llaves_atajo: solo entra la API de
-- Render con la llave de servicio. El navegador no lee ni escribe aquí.
alter table public.whatsapp_vinculos enable row level security;
alter table public.whatsapp_codigos enable row level security;
revoke all on public.whatsapp_vinculos, public.whatsapp_codigos from anon, authenticated;
