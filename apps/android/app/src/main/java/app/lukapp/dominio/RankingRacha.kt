package app.lukapp.dominio

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Origen: `lib/rankingRacha.ts` (`FilaRanking`). `diasSemana` solo viene en el ranking semanal. */
data class FilaRanking(
    val posicion: Int,
    val userId: String,
    val apodo: String,
    val rachaActual: Int,
    val rachaMaxima: Int,
    val soyYo: Boolean,
    val visible: Boolean,
    val diasSemana: Int? = null,
)

/** Origen: `lib/rankingRacha.ts` (`RankingRacha`). */
data class RankingRacha(val filas: List<FilaRanking>, val totalParticipantes: Int, val yo: FilaRanking?)

data class Liga(val nombre: String, val emoji: String, val desde: Int)

/** De menor a mayor. Las ligas dan algo que subir entre un hito y el siguiente. */
val LIGAS: List<Liga> = listOf(
    Liga("Chispa", "✨", 1),
    Liga("Bronce", "🥉", 3),
    Liga("Plata", "🥈", 7),
    Liga("Oro", "🥇", 14),
    Liga("Diamante", "💎", 30),
    Liga("Leyenda", "👑", 100),
)

fun ligaDeRacha(dias: Int): Liga? = LIGAS.lastOrNull { dias >= it.desde }

fun siguienteLiga(dias: Int): Liga? = LIGAS.firstOrNull { dias < it.desde }

/**
 * La frase que empuja: a cuántos días estás de pasar a quien va justo arriba.
 * Para el primer lugar, cuánta ventaja le llevas al segundo.
 */
fun mensajeRival(ranking: RankingRacha): String? {
    val yo = ranking.yo ?: return null
    if (!yo.visible) return null
    val visibles = ranking.filas.filter { it.visible }
    val indice = visibles.indexOfFirst { it.soyYo }
    if (indice == -1) return null
    if (indice == 0) {
        val segundo = visibles.getOrNull(1) ?: return "Vas de primero en LukApp. ¡No sueltes la racha! 🏆"
        val ventaja = yo.rachaActual - segundo.rachaActual
        return if (ventaja > 0) "Vas de primero con $ventaja ${if (ventaja == 1) "día" else "días"} de ventaja sobre ${segundo.apodo}. 🏆"
        else "Empatas en la cima con ${segundo.apodo}: anota hoy para desempatar. 🏆"
    }
    val rival = visibles[indice - 1]
    val falta = rival.rachaActual - yo.rachaActual + 1
    return if (falta <= 1) "Un día más y pasas a ${rival.apodo} (#${rival.posicion}). 🔥"
    else "Te faltan $falta días para pasar a ${rival.apodo} (#${rival.posicion}). 🔥"
}

enum class EstadoDia { ANOTADO, PROTEGIDO, PERDIDO, HOY_PENDIENTE }

data class DiaCalendario(val fecha: String, val estado: EstadoDia)

/** Los últimos `n` días (el último es hoy), para el calendario de la racha. */
fun ultimosDias(diasAnotados: Set<String>, hoy: String, n: Int = 28, diasProtegidos: Set<String> = emptySet()): List<DiaCalendario> =
    List(n) { i ->
        val fecha = shiftDays(hoy, i - (n - 1))
        val estado = when {
            fecha in diasAnotados -> EstadoDia.ANOTADO
            fecha in diasProtegidos -> EstadoDia.PROTEGIDO
            fecha == hoy -> EstadoDia.HOY_PENDIENTE
            else -> EstadoDia.PERDIDO
        }
        DiaCalendario(fecha, estado)
    }

/** Texto para compartir. Sin montos ni nada financiero: solo el logro. */
fun textoParaCompartir(racha: Int): String =
    if (racha > 0) "Llevo $racha ${if (racha == 1) "día" else "días"} seguidos anotando mis finanzas en LukApp 🔥 ¿Me alcanzas?"
    else "Estoy empezando mi racha financiera en LukApp 🔥 ¿Te animas?"

/**
 * La racha corre peligro: ya hay algo que perder, hoy no se ha anotado y la
 * tarde va avanzada. Es el único momento donde vale la pena insistir.
 */
fun rachaEnRiesgo(rachaActual: Int, anotadoHoy: Boolean, horaBogota: Int): Boolean =
    rachaActual >= 2 && !anotadoHoy && horaBogota >= 18

enum class AlcanceRanking(val etiqueta: String) { GLOBAL("Racha"), SEMANA("Semana"), AMIGOS("Amigos") }

/**
 * Una fila del reto entre integrantes de un espacio compartido (`FilaEspacio` en la web;
 * aquí cambia de nombre porque `FilaEspacio` ya es la fila de la tabla de espacios).
 */
data class FilaRetoEspacio(
    val posicion: Int,
    val userId: String,
    val nombre: String,
    val emoji: String,
    val rachaActual: Int,
    val rachaMaxima: Int,
    val diasSemana: Int,
    val soyYo: Boolean,
)

data class RetoEspacio(val espacioId: String, val nombre: String, val icono: String, val filas: List<FilaRetoEspacio>)

/** Premios en Premium por hito. Espejo de la base: es quien manda, esto solo enseña qué se gana. */
data class PremioHito(val hito: Int, val diasPremium: Int)

val PREMIOS_RACHA: List<PremioHito> = listOf(PremioHito(30, 7), PremioHito(100, 30), PremioHito(365, 90))

/** Origen: `useRachaServidor.ts` (`PremioRacha`). */
data class PremioRacha(
    val hito: Int,
    val diasPremium: Int,
    val alcanzado: Boolean,
    val reclamado: Boolean,
    /** Tiene Premium pagado vigente: el premio espera a que se le acabe. */
    val bloqueadoPorPago: Boolean,
) {
    val puedeReclamar: Boolean get() = alcanzado && !reclamado && !bloqueadoPorPago
}

/** Origen: `useRachaServidor.ts` (`EstadoServidor`): protectores, días protegidos y premios. */
data class EstadoServidorRacha(
    val usuario: String? = null,
    val protectores: Int = 0,
    val diasProtegidos: List<String> = emptyList(),
    val premios: List<PremioRacha> = emptyList(),
    val protectorUsado: String? = null,
    val protectorGanado: Boolean = false,
)

/** Sin respuesta del servidor (sin conexión) los premios se enseñan igual, pero sin botón. */
fun premiosParaMostrar(servidor: List<PremioRacha>): List<PremioRacha> =
    servidor.ifEmpty { PREMIOS_RACHA.map { PremioRacha(it.hito, it.diasPremium, alcanzado = false, reclamado = false, bloqueadoPorPago = false) } }

/** El texto bajo cada premio en la hoja de racha, en el mismo orden de casos que la web. */
fun detallePremio(premio: PremioRacha, racha: Int): String {
    val faltan = premio.hito - racha
    return when {
        premio.reclamado -> "Activado · premio de ${premio.hito} días"
        premio.alcanzado && premio.bloqueadoPorPago -> "Ganado. Actívalo cuando termine tu Premium actual"
        premio.alcanzado -> "Ganado con ${premio.hito} días de racha"
        faltan > 0 -> "Al llegar a ${premio.hito} días · te faltan $faltan"
        else -> "Al llegar a ${premio.hito} días anotados a tiempo"
    }
}

const val CLAVE_HITOS_CELEBRADOS = "finanzas:racha:hitos-celebrados"

data class HitoPorCelebrar(val celebrar: Int?, val marcar: List<Int>)

/**
 * El hito más alto alcanzado que aún no se celebró. Los inferiores sin
 * celebrar se dan por vistos: quien ya lleva 45 días celebra el de 30 una vez,
 * no cuatro tarjetas seguidas.
 */
fun hitoPorCelebrar(rachaActual: Int, hitos: List<Int>, celebrados: Set<Int>): HitoPorCelebrar {
    val pendientes = hitos.filter { rachaActual >= it && it !in celebrados }
    if (pendientes.isEmpty()) return HitoPorCelebrar(null, emptyList())
    return HitoPorCelebrar(pendientes.max(), pendientes)
}

/** Lo que devuelve `reclamar_premio_racha`. */
sealed interface ResultadoReclamo {
    data class Ok(val venceEn: String?) : ResultadoReclamo
    data class Fallo(val motivo: String) : ResultadoReclamo
}

private val MENSAJES_RECLAMO = mapOf(
    "tiene_premium_pagado" to "Ya tienes Premium pagado. Guarda este premio para cuando se termine.",
    "no_alcanzado" to "Aún no: para los premios solo cuentan los días anotados a tiempo.",
    "ya_reclamado" to "Este premio ya lo activaste.",
)

private val FECHA_CORTA: DateTimeFormatter = DateTimeFormatter.ofPattern("d 'de' MMMM", Locale.forLanguageTag("es-CO"))

/** El aviso que queda bajo el premio después de tocar «Reclamar». */
fun textoReclamo(resultado: ResultadoReclamo): String = when (resultado) {
    is ResultadoReclamo.Ok -> resultado.venceEn
        ?.let { runCatching { OffsetDateTime.parse(it).atZoneSameInstant(ZONA_BOGOTA).format(FECHA_CORTA) }.getOrNull() }
        ?.let { "¡Listo! Tienes Premium hasta el $it. 🎉" }
        ?: "¡Listo! Tu Premium ya está activo. 🎉"
    is ResultadoReclamo.Fallo -> MENSAJES_RECLAMO[resultado.motivo] ?: "No pudimos activarlo. Revisa tu conexión e inténtalo de nuevo."
}

// ── Lectura de lo que devuelven las RPC. Un cuerpo raro da null (o una lista vacía), nunca una excepción. ──

private fun arreglo(texto: String): JsonArray? = runCatching { Json.parseToJsonElement(texto) as? JsonArray }.getOrNull()
private fun JsonObject.texto(clave: String): String? = (this[clave] as? JsonPrimitive)?.contentOrNull
// Postgres manda los bigint como número, pero un proxy podría pasarlos a texto: se aceptan los dos.
private fun JsonObject.entero(clave: String): Int? = (this[clave] as? JsonPrimitive)?.let { it.intOrNull ?: it.contentOrNull?.toDoubleOrNull()?.toInt() }
private fun JsonObject.booleano(clave: String): Boolean = (this[clave] as? JsonPrimitive)?.booleanOrNull == true
private fun objetos(texto: String): List<JsonObject>? = arreglo(texto)?.mapNotNull { it as? JsonObject }

/** `ranking_racha` y `ranking_semanal` (`armarRanking` de la web). */
fun leerRanking(texto: String): RankingRacha? {
    val crudas = objetos(texto) ?: return null
    val filas = crudas.mapNotNull { f ->
        val userId = f.texto("user_id") ?: return@mapNotNull null
        val actual = f.entero("racha_actual") ?: 0
        FilaRanking(
            posicion = f.entero("posicion") ?: 0,
            userId = userId,
            apodo = f.texto("apodo") ?: "Lukero anónimo",
            rachaActual = actual,
            rachaMaxima = f.entero("racha_maxima") ?: actual,
            soyYo = f.booleano("soy_yo"),
            visible = f.booleano("visible"),
            diasSemana = f.entero("dias_semana"),
        )
    }
    return RankingRacha(filas, crudas.firstOrNull()?.entero("total_participantes") ?: 0, filas.firstOrNull { it.soyYo })
}

/** `ranking_racha_espacio` (`armarFilasEspacio`). */
fun leerFilasRetoEspacio(texto: String): List<FilaRetoEspacio>? = objetos(texto)?.mapNotNull { f ->
    FilaRetoEspacio(
        posicion = f.entero("posicion") ?: 0,
        userId = f.texto("user_id") ?: return@mapNotNull null,
        nombre = f.texto("nombre") ?: "",
        emoji = f.texto("emoji") ?: "🙂",
        rachaActual = f.entero("racha_actual") ?: 0,
        rachaMaxima = f.entero("racha_maxima") ?: 0,
        diasSemana = f.entero("dias_semana") ?: 0,
        soyYo = f.booleano("soy_yo"),
    )
}

/** `estado_premios_racha`. */
fun leerPremiosRacha(texto: String): List<PremioRacha>? = objetos(texto)?.mapNotNull { f ->
    PremioRacha(
        hito = f.entero("premio_hito") ?: return@mapNotNull null,
        diasPremium = f.entero("premio_dias") ?: return@mapNotNull null,
        alcanzado = f.booleano("alcanzado"),
        reclamado = f.booleano("reclamado"),
        bloqueadoPorPago = f.booleano("bloqueado_por_pago"),
    )
}

/** La primera fila de `sincronizar_racha`. */
data class FilaSincronizacion(val protectores: Int, val diasProtegidos: List<String>, val protectorUsado: String?, val protectorGanado: Boolean)

fun leerSincronizacionRacha(texto: String): FilaSincronizacion? {
    val fila = objetos(texto)?.firstOrNull() ?: return null
    val dias = (fila["dias_protegidos"] as? JsonArray).orEmpty().mapNotNull { (it as? JsonPrimitive)?.contentOrNull?.take(10) }
    return FilaSincronizacion(fila.entero("protectores") ?: 0, dias, fila.texto("protector_usado"), fila.booleano("protector_ganado"))
}

/** Como `sincronizar` de la web: lo nuevo manda, pero un protector usado o ganado no se olvida en la sesión. */
fun aplicarSincronizacion(previo: EstadoServidorRacha, usuario: String, fila: FilaSincronizacion, premios: List<PremioRacha>?): EstadoServidorRacha =
    EstadoServidorRacha(
        usuario = usuario,
        protectores = fila.protectores,
        diasProtegidos = fila.diasProtegidos,
        premios = premios ?: previo.premios,
        protectorUsado = fila.protectorUsado ?: previo.protectorUsado,
        protectorGanado = fila.protectorGanado || previo.protectorGanado,
    )

/** La primera fila de `reclamar_premio_racha`; null si no llegó nada (se trata como sin conexión). */
fun leerReclamo(texto: String): ResultadoReclamo? {
    val fila = objetos(texto)?.firstOrNull() ?: return null
    return if (fila.booleano("otorgado")) ResultadoReclamo.Ok(fila.texto("vence_en"))
    else ResultadoReclamo.Fallo(fila.texto("motivo") ?: "desconocido")
}

/** Los espacios del usuario tal como los devuelve `espacios_integrantes` con su espacio embebido. */
fun leerEspaciosDeReto(texto: String): List<Triple<String, String, String>> = objetos(texto).orEmpty().mapNotNull { f ->
    val e: JsonElement? = f["espacios_compartidos"]
    val espacio = (e as? JsonObject) ?: (e as? JsonArray)?.firstOrNull() as? JsonObject ?: return@mapNotNull null
    Triple(espacio.texto("id") ?: return@mapNotNull null, espacio.texto("nombre") ?: "", espacio.texto("icono") ?: "")
}
