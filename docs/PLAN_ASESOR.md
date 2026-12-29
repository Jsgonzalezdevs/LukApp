# Plan para mejorar a Luki, el asesor

Escrito el 2026-12-29 sobre la v12.22.0. Va por fases y cada una sale con su
propia versión. Una fase se cierra cuando se cumple **todo** su «Listo cuando»;
ahí se marcan sus casillas y se anota la versión en la tabla.

| Fase | Qué gana la persona | Dónde se toca | Estado |
| --- | --- | --- | --- |
| 1. Fecha de hoy | Luki sabe en qué día y mes está | Servidor, web, Android | Publicada, v12.23.2; falta verla con la IA real |
| 2. Datos según la pregunta | Respuestas exactas por comercio, categoría, cuenta y fechas | Servidor, web, Android | Publicada, v12.24.0; falta verla con la IA real |
| 3. Guardar 👍 y 👎 | Sabemos qué respuestas fallan y las corregimos | Servidor, web, Android, base de datos | Publicada, v12.25.0; falta probarla en un celular |
| 4. Memoria con permiso | Luki recuerda lo que la persona acepta | Servidor, web, Android | Pendiente |
| 5. Pagos que vienen | Luki avisa antes de que falte plata | Servidor | Pendiente |
| 6. Límite gratis | Decidir con datos si 5 consultas al mes bastan | Configuración del plan | Pendiente |

**Orden:** 1 → 2 → 3 → 4 → 5 → 6. Las fases 1 y 5 llegan a web y Android al
desplegar el servidor. La 2, la 3 y la 4 necesitan además publicar la app de Android.

## Reglas para todas las fases

- El servidor calcula las cifras; el modelo solo las comenta.
- Nada se guarda ni se registra sin que la persona lo confirme.
- El pedido completo respeta `PRESUPUESTO_TOKENS_ASESOR` (5.500). Lo que se
  agregue tiene que reemplazar algo, no sumarse.
- Toda lectura con `service_role` filtra por el usuario de la sesión.
- Las apps de Android ya instaladas tienen que seguir funcionando.
- Cada arreglo lleva su prueba, y la fase cierra con `npm test`, `npm run lint`
  y `npm run build` en verde.

## Fase 1. Fecha de hoy

**Problema:** las instrucciones del modelo no dicen la fecha. «¿Cuánto me queda
este mes?» se contesta adivinando.

- [x] Agregar a las instrucciones de `server_lib/rutas/asesor.ts` la fecha de
      Bogotá, el día de la semana y los días que quedan del mes (`bogotaDate`).
- [x] Hacer lo mismo en `/api/finanzas-insights-ia`, con fechas concretas porque
      esas sugerencias se guardan y se leen después.
- [x] Que el motor local de web y Android no conteste «¿cuántos días quedan del
      mes?» como si fuera un gasto.
- [x] Probar el cambio de día: a las 8 p. m. de Colombia el servidor, en UTC, ya
      está en mañana.

**Listo cuando:** «¿qué día es hoy?» y «¿cuántos días quedan del mes?» se
responden bien también de noche.

## Fase 2. Datos según la pregunta

**Problema:** todas las preguntas reciben el mismo resumen. `compactarParaIA`
deja los 8 movimientos más recientes y los 8 más viejos de la lista, y si entran
documentos de referencia el recorte puede llevarse el gasto por categoría de cada
mes. «¿Cuánto llevo en Rappi?» no se puede contestar con eso.

- [x] Crear `src/features/lukapp/lib/consultaMovimientos.ts`, que comparten la web
      y el servidor (`server_lib/consultaAsesor.ts`), y su gemelo
      `ConsultaMovimientos.kt`: detectar en la pregunta el
      comercio o texto, la categoría, la cuenta y el rango de fechas («este mes»,
      «en noviembre», «la semana pasada»), con reglas fijas y sin llamar a la IA.
- [x] Sumar sobre todo el historial: total, número de movimientos, comparación con
      el período anterior y los 5 más grandes.
- [x] Entender el seguimiento: «¿y el mes pasado?» conserva el tema anterior.
- [x] Poner ese resultado al comienzo del expediente, donde el recorte no llega.
- [x] Quitar los 8 movimientos viejos: ocupan espacio y no ayudan.
- [x] Recortar por secciones, en orden de importancia, en vez de cortar el JSON
      por la mitad.
- [x] Si no hay coincidencias, que Luki diga que no encontró movimientos.
- [x] Revisar que `src/features/lukapp/lib/asesorBot.ts` y su gemelo
      `AsesorBot.kt` no contesten antes con una cifra distinta.

> El motor local contestaba casi todas estas preguntas antes que la IA, y mal:
> «en Rappi» sumaba toda la comida y «en noviembre» respondía con el mes actual.
> Por eso el cálculo quedó en las apps y no solo en el servidor. No gasta consultas.
>
> No sabe aplicar condiciones como «sin contar el arriendo» o «antes de
> noviembre»: esas pasan a la IA sin cifra exacta.

**Listo cuando:** una batería de al menos 20 preguntas reales de ejemplo, con un
libro ficticio, da la misma cifra que muestra la app, y el expediente con
documentos conserva saldos, presupuestos y gasto por categoría del mes.

## Fase 3. Guardar 👍 y 👎

**Problema:** la valoración vive en la memoria de la pantalla y se pierde al
cerrarla, en `AsesorView.tsx` y en `ModeloAsesor.kt`.

> La v12.23.0 ya guarda el 👎 con su motivo en `registro_eventos` y se lee en la
> Auditoría. Falta el 👍, que la valoración siga ahí al reabrir el chat y el
> porcentaje útil. No alcanzaba: borra la actividad a los 30 días y no deja
> cambiar de opinión.

- [x] Migración: en vez de otra tabla, tres columnas en `ia_mensajes` (útil o no,
      motivo y fecha). Ya tiene RLS por dueño, hay una por respuesta y vive lo
      mismo que la conversación.
- [x] Borrado de cuenta: los mensajes ya se van en cascada, y la valoración con
      ellos.
- [x] Ruta para guardar, cambiar y quitar la valoración.
- [x] En el 👎, preguntar el motivo con botones (v12.23.0, `src/lib/reporteAsesor.ts`).
- [x] Conectar web y Android.
- [x] Mostrar en el superadmin el porcentaje útil y los motivos.

**Listo cuando:** una valoración hecha en web y otra en Android aparecen en el
superadmin y siguen ahí al reabrir la conversación.

## Fase 4. Memoria con permiso

**Problema:** `ia_memoria_usuario` se lee y se puede olvidar, pero nada la
escribe.

- [ ] Ruta para guardar un dato, con máximo de 20 por persona.
- [ ] Que el modelo pueda proponer un `recuerdo` corto (día de pago, objetivo,
      personas a cargo) y la app lo muestre con «Recordar» y «No, gracias».
- [ ] No proponer nunca claves, números de cuenta, documentos ni datos de salud.
- [ ] Que el servidor lea la memoria de la base en vez de confiar en la que manda
      el navegador.
- [ ] Pantalla «Lo que Luki recuerda» para ver y borrar, en web y Android.
- [ ] Revisar si la política de privacidad debe mencionarla.

**Listo cuando:** un dato aceptado se usa en una conversación nueva, uno
rechazado no se guarda y uno borrado deja de usarse.

## Fase 5. Pagos que vienen

**Problema:** `detectarHallazgos` mira presupuestos, gastos y metas, pero no lo
que está por pagarse.

- [ ] Hallazgo de recurrentes que vencen en los próximos 7 días.
- [ ] Hallazgo de tarjetas con deuda y día de pago cercano.
- [ ] Avisar cuánto falta si los saldos no alcanzan para esos pagos.
- [ ] Cuidar los bordes: día 31 en meses cortos, cambio de mes y pagos ya
      registrados, que no se avisan otra vez.

**Listo cuando:** el resumen que sale al abrir el Asesor muestra el pago correcto
con su fecha y monto, y deja de mostrarlo al registrarlo.

## Fase 6. Límite gratis

**Problema:** el plan Normal da 5 consultas al mes. Todavía no sabemos si
ese tope espanta a la gente.

- [ ] Esperar 30 días con las fases 1 a 3 publicadas.
- [ ] Mirar cuántas personas llegan al tope, cuántas vuelven otro día y qué
      porcentaje de respuestas es útil.
- [ ] Decidir: dejarlo, subirlo o dar más consultas el primer mes. **La decisión
      es del dueño del producto.**

**Listo cuando:** la decisión queda escrita aquí, sin cifras de uso.

## Cómo sabremos que funcionó

Se mide solo con totales, sin leer conversaciones. Se compara el 2026-12-29 con
30 días después de publicar la fase 3. Las cifras **no se escriben aquí**, porque
este repositorio es público: se consultan en Supabase filtrando por `creado_en`.

- [ ] Personas que han abierto conversación (`ia_conversaciones`).
- [ ] Personas que preguntaron en más de un día (`ia_mensajes`).
- [ ] Preguntas en total (`ia_mensajes`).
- [ ] Porcentaje de respuestas valoradas como útiles (fase 3).
- [ ] Datos guardados en memoria (`ia_memoria_usuario`).

## Bitácora

Una línea por fase cerrada: fecha, versión, qué se comprobó y qué quedó pendiente.

- **2026-12-29, v12.23.2, fase 1:** pruebas de noche en Colombia, último día del
  mes, cambio de año y febrero bisiesto. Pendiente: preguntarle a Luki en
  producción. En Android, el arreglo del motor local llega con la próxima
  versión de Google Play; la fecha para la IA ya les llega desde el servidor.
- **2026-12-29, v12.24.0, fase 2:** la misma batería de 45 preguntas y 9
  seguimientos da las mismas cifras en la web y en Android, y una prueba de la ruta
  completa revisa lo que recibe el modelo, con y sin documentos. Pendiente:
  preguntarle a Luki en producción y publicar la app de Android.
- **2026-12-29, v12.25.0, fase 3:** pruebas de la ruta (respuestas ajenas, cambiar,
  quitar, apps viejas), de la web (orden de los toques, fallo, reabrir el chat) y
  del panel. En Android solo se comprobó que compila y que pasan sus pruebas: falta
  tocarlo en un celular. Lo que se habla sin cuenta no se guarda y no cuenta.
