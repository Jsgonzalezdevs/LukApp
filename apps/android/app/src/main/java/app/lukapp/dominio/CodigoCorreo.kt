package app.lukapp.dominio

/** Las reglas del código de 6 dígitos que confirma el correo. Origen: `components/VerificarCorreo.tsx`. */
const val LARGO_CODIGO_CORREO = 6

/** Supabase no deja pedir otro correo antes de un minuto. */
const val ESPERA_REENVIO_MS = 60_000L

/** Solo los dígitos: al pegar pueden venir espacios o la frase completa del correo. */
fun limpiarCodigoCorreo(texto: String): String = texto.filter { it in '0'..'9' }.take(LARGO_CODIGO_CORREO)

/** Segundos que faltan para poder reenviar, hacia arriba para no mostrar «0:00» con el botón aún apagado. */
fun segundosParaReenviar(disponibleEn: Long, ahora: Long): Int = ((disponibleEn - ahora).coerceAtLeast(0) + 999).div(1000).toInt()

fun relojReenvio(segundos: Int): String = "${segundos / 60}:${(segundos % 60).toString().padStart(2, '0')}"

/** El código no coincide o venció, a diferencia de un fallo de red o del servidor (`esCodigoInvalido` de useSesion.ts). */
fun esCodigoInvalido(mensaje: String): Boolean =
    "otp_expired" in mensaje.lowercase() || "token has expired or is invalid" in mensaje.lowercase()
