# Qué falta aplicar a mano

Supabase no aplica las migraciones solo: se pegan en el SQL Editor. Esta guía
dice cómo saber qué falta y cómo ponerlo al día.

---

## 1. Migraciones

**Saber cuáles faltan:** Supabase → tu proyecto → **SQL Editor** → *New query*.
Pega `supabase/comprobar_migraciones.sql` entero y dale *Run*. Solo lee, no
cambia nada.

- **0 filas:** están todas. No hay nada que hacer.
- **Alguna fila:** son las que faltan. Córrelas en ese mismo orden, una por
  consulta: pega el archivo de `supabase/migrations/`, dale *Run*, espera
  `Success` y solo entonces sigue con la próxima. Si pegas varias juntas y una
  falla a mitad, no vas a saber cuál fue.

Después vuelve a correr la comprobación: debe dar 0 filas.

**Al crear una migración nueva**, añade su fila en
`supabase/comprobar_migraciones.sql`. La prueba `comprobarMigraciones.test.ts`
falla si se te olvida.

**Ojo con el orden:** si corres una migración vieja después de la
`20261210120000_cerrar_permisos_perfiles_y_mantenimiento`, puede volver a abrir
las funciones de mantenimiento al público. En ese caso, repite esa última.

---

## 2. Tareas automáticas (`pg_cron`)

Cinco migraciones agendan su propia limpieza o resumen diario. Si `pg_cron` no
estaba encendido cuando las corriste, no fallaron: lo avisaron con un `NOTICE`
y siguieron sin agendar nada. Comprueba:

```sql
select jobname, schedule, active
  from cron.job
 where jobname in ('resumir-visitas', 'purgar-visitas', 'purgar-telemetria-ia',
                   'purgar-rendimiento-web', 'purgar-registro-eventos')
 order by jobname;
```

**Si salen las cinco con `active = true`, listo.**

**Si da `relation "cron.job" does not exist` o falta alguna:**

1. Supabase → **Database → Extensions** → busca `pg_cron` → enciéndelo.
2. En el SQL Editor, pega solo las líneas de las que falten:

```sql
select cron.schedule('resumir-visitas',         '30 5 * * *', 'select public.resumir_visitas()');
select cron.schedule('purgar-visitas',          '45 5 * * *', 'select public.purgar_visitas()');
select cron.schedule('purgar-telemetria-ia',    '50 5 * * *', 'select public.purgar_telemetria_ia()');
select cron.schedule('purgar-rendimiento-web',  '50 5 * * *', 'select public.purgar_rendimiento_web()');
select cron.schedule('purgar-registro-eventos', '40 5 * * *', 'select public.purgar_registro_eventos()');
```

Las horas son UTC: `05:30 UTC` son las `00:30` en Bogotá, cuando el día que se
resume ya cerró.

Sin estas tareas la app funciona igual, pero las visitas no se resumen por día
y nada se borra a los 90 días, que es lo que promete la política de privacidad.

---

## 3. `VISITAS_SAL` en Vercel

`api/visita.ts` no guarda ninguna visita sin esta variable. Falla cerrada a
propósito: un despliegue mal configurado no cuenta, en vez de contar mal.

**Comprobar:** Vercel → el proyecto → **Settings → Environment Variables**. Debe
existir `VISITAS_SAL` en *Production*.

**Si no está:** genera un valor con `openssl rand -hex 32`, créala sin prefijo
`VITE_` (ese prefijo la metería en el código público) y vuelve a desplegar:
Deployments → el último → *Redeploy*. Vercel no les pasa variables nuevas a
despliegues que ya existen.

Cambiarla más adelante solo parte en dos el conteo de visitantes de ese día.

---

## 4. Registro público encendido

Supabase → **Authentication → Sign In / Providers → Email** → *Allow new users
to sign up* tiene que estar **activado**. Es configuración del proyecto: ninguna
migración la cambia, y si está apagada el formulario de registro falla con un
error que no le dice nada a nadie.

---

## 5. Contraseña de superadmin

Si todavía no la cambiaste desde que se compartió en un chat: Supabase →
**Authentication → Users** → tu usuario → *Reset password*.

---

## Ya aplicado

- `20261210120000_cerrar_permisos_perfiles_y_mantenimiento` (v12.9.0), aplicada
  y comprobada el 2026-12-11.
