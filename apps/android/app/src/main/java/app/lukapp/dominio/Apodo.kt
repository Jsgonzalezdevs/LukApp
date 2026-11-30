package app.lukapp.dominio

import java.text.Normalizer
import java.util.Locale
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put

/**
 * Reglas del apodo de una cuenta, idénticas a `src/lib/apodo.ts`. El servidor es
 * quien decide; aquí se repiten para avisar antes de enviar. El apodo se ve en el
 * ranking de racha, así que no puede hacerse pasar por el equipo de LukApp.
 */
const val LARGO_MINIMO_APODO = 3
const val LARGO_MAXIMO_APODO = 24

private val RESERVADOS = setOf(
    "admin", "administrador", "superadmin", "soporte", "ayuda", "lukapp", "luki", "equipo", "oficial", "moderador", "sistema",
)

// El `\s` de JavaScript incluye los espacios Unicode (el de no separación, por ejemplo); el de Java no.
private val ESPACIOS = Regex("[\\s\\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]+")
private val PERMITIDOS = Regex("^[\\p{L}\\p{N} ._-]+$")
private val UNA_LETRA = Regex("\\p{L}")
private val SEPARADORES = Regex("[\\s._-]+")
private val PREFIJO_RESERVADO = Regex("^(lukapp|luki|admin|soporte)")
private val MARCAS = Regex("[\\u0300-\\u036f]")
private val LOCALE_CO = Locale.forLanguageTag("es-CO")

sealed interface ResultadoApodo {
    data class Valido(val apodo: String) : ResultadoApodo
    data class Invalido(val error: String) : ResultadoApodo
}

private fun sinTildesApodo(texto: String): String =
    MARCAS.replace(Normalizer.normalize(texto, Normalizer.Form.NFD), "").lowercase(LOCALE_CO)

fun validarApodo(entrada: String?): ResultadoApodo {
    if (entrada == null) return ResultadoApodo.Invalido("Escribe tu nuevo nombre.")
    val apodo = ESPACIOS.replace(Normalizer.normalize(entrada, Normalizer.Form.NFC), " ").trim()
    if (apodo.length < LARGO_MINIMO_APODO) return ResultadoApodo.Invalido("Usa al menos $LARGO_MINIMO_APODO letras.")
    if (apodo.length > LARGO_MAXIMO_APODO) return ResultadoApodo.Invalido("Usa máximo $LARGO_MAXIMO_APODO caracteres.")
    if (!PERMITIDOS.matches(apodo)) return ResultadoApodo.Invalido("Usa solo letras, números, espacios, punto, guion o guion bajo.")
    if (!UNA_LETRA.containsMatchIn(apodo)) return ResultadoApodo.Invalido("Tu nombre necesita al menos una letra.")
    val base = SEPARADORES.replace(sinTildesApodo(apodo), "")
    if (base in RESERVADOS || PREFIJO_RESERVADO.containsMatchIn(base)) {
        return ResultadoApodo.Invalido("Ese nombre está reservado para el equipo de LukApp.")
    }
    return ResultadoApodo.Valido(apodo)
}

/** El cuerpo de `POST /api/mi-cuenta/apodo`. */
fun cuerpoPeticionApodo(apodo: String): String = buildJsonObject { put("apodo", apodo) }.toString()

/** Lo que respondió el servidor, sin depender de Ktor, para poder probar el flujo completo. */
data class RespuestaServidor(val codigo: Int, val cuerpo: String)

sealed interface ResultadoCambioApodo {
    data class Guardado(val apodo: String) : ResultadoCambioApodo
    data class Fallo(val error: String, val llegoAlServidor: Boolean) : ResultadoCambioApodo
}

const val ERROR_CAMBIAR_APODO = "No se pudo cambiar tu nombre."

/**
 * `guardarApodo` de CuentaView.tsx: si el nombre no cumple las reglas se avisa
 * sin llamar al servidor; si el servidor lo rechaza (ocupado, reservado) se
 * muestra su motivo tal cual. `enviar` lanza con el mensaje si no hubo red.
 */
suspend fun cambiarApodo(entrada: String, enviar: suspend (cuerpo: String) -> RespuestaServidor): ResultadoCambioApodo {
    val validacion = validarApodo(entrada)
    if (validacion is ResultadoApodo.Invalido) return ResultadoCambioApodo.Fallo(validacion.error, llegoAlServidor = false)
    val apodo = (validacion as ResultadoApodo.Valido).apodo
    val respuesta = try { enviar(cuerpoPeticionApodo(apodo)) } catch (e: kotlinx.coroutines.CancellationException) { throw e } catch (e: Exception) {
        return ResultadoCambioApodo.Fallo(e.message ?: ERROR_CAMBIAR_APODO, llegoAlServidor = false)
    }
    val cuerpo = runCatching { Json.parseToJsonElement(respuesta.cuerpo) as? JsonObject }.getOrNull()
    fun texto(clave: String) = (cuerpo?.get(clave) as? JsonPrimitive)?.contentOrNull?.takeIf { it.isNotEmpty() }
    if (respuesta.codigo !in 200..299) return ResultadoCambioApodo.Fallo(texto("error") ?: ERROR_CAMBIAR_APODO, llegoAlServidor = true)
    return ResultadoCambioApodo.Guardado(texto("apodo") ?: apodo)
}
