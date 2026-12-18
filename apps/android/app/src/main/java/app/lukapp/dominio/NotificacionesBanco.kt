package app.lukapp.dominio

import java.security.MessageDigest
import java.text.Normalizer
import java.time.Instant
import java.time.LocalDate
import kotlinx.serialization.Serializable

/**
 * Registro automático: lee las notificaciones que las apps de los bancos muestran en el celular y propone el gasto o
 * ingreso para que la persona lo confirme. Todo se decide aquí, en el aparato, sin red:
 *
 * 1. Solo se mira una notificación si la publicó la app de un banco de [APPS_DE_BANCOS] (por el paquete, nunca por el
 *    texto). Lo demás —WhatsApp, correo, SMS— se descarta sin leerlo.
 * 2. Del texto del banco se saca el tipo, el monto y con quién fue. Si no es claramente un movimiento hecho (un código,
 *    publicidad, un recordatorio, una compra rechazada) no se propone nada.
 * 3. Lo detectado queda pendiente en el celular (cifrado) hasta que la persona lo confirme o lo descarte.
 */

/** Paquete de la app en Google Play → nombre de la entidad en [ENTIDADES_FINANCIERAS]. */
val APPS_DE_BANCOS: Map<String, String> = mapOf(
    "co.com.bancolombia.personas.superapp" to "Bancolombia", // Mi Bancolombia
    "com.todo1.mobile" to "Bancolombia", // Bancolombia App Personas, la anterior
    "com.nequi.MobileApp" to "Nequi",
    "com.davivienda.daviplataapp" to "DaviPlata",
    "com.davivienda.daviviendaapp" to "Davivienda",
    "com.todo1.davivienda.mobileapp" to "Davivienda",
    "com.nu.production" to "Nu",
)

/**
 * Las notificaciones que `adb shell cmd notification post` publica salen del paquete de la consola. Solo en la versión
 * de depuración se aceptan, y el banco se toma del título: así se prueba sin tener la app del banco en el emulador.
 */
const val PAQUETE_PRUEBAS = "com.android.shell"

/** Lo que el servicio entrega de una notificación: quién la publicó, su título y su texto. */
data class NotificacionRecibida(val paquete: String, val titulo: String, val texto: String, val publicadaEn: Instant)

/** Un movimiento leído de una notificación del banco, esperando que la persona lo confirme. */
@Serializable
data class MovimientoDetectado(
    val id: String,
    val entidad: String,
    /** 'gasto' | 'ingreso' */
    val tipo: String,
    val montoCop: Long,
    val descripcion: String,
    /** 'YYYY-MM-DD' */
    val fecha: String,
    /** La notificación habla de una tarjeta de crédito: se propone esa tarjeta y no la cuenta. */
    val conTarjetaCredito: Boolean,
    /** El texto del banco, para que la persona reconozca el movimiento. Nunca sale del celular. */
    val texto: String,
    val detectadoEn: Long,
)

/** El banco de una notificación, o null si no la publicó la app de un banco conocido. */
fun entidadDeNotificacion(paquete: String, titulo: String, aceptarPruebas: Boolean = false, texto: String = ""): String? {
    APPS_DE_BANCOS[paquete]?.let { return it }
    if (aceptarPruebas && paquete == PAQUETE_PRUEBAS) {
        // El título, o lo que va antes de «:» al empezar el texto («Nequi: JUAN te envió…»).
        val nombre = (reconocerEntidad(titulo) ?: texto.substringBefore(':', "").takeIf { it.length in 2..30 }?.let(::reconocerEntidad))?.nombre ?: return null
        return nombre.takeIf { it in APPS_DE_BANCOS.values }
    }
    return null
}

private fun sinTildesNotificacion(s: String): String =
    Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "")

private fun limpiar(s: String): String =
    sinTildesNotificacion(s).replace('\u00A0', ' ').replace(Regex("[¡!¿?]"), ". ").replace(Regex("\\s+"), " ").trim()

private val OPCIONES = setOf(RegexOption.IGNORE_CASE)

/** Un monto colombiano: `$45.000`, `$45.000,00`, `$45,000.00`, `COP 45.000`, `$ 1.250.000`. */
private val MONTO = Regex("""(?:\$|\bcop\b|\bcol\$)\s*([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{1,2})?|[0-9]+(?:[.,][0-9]{1,2})?)""", OPCIONES)

/** El texto del monto a pesos enteros, entendiendo puntos y comas de miles o de decimales. */
internal fun leerMontoCop(cifra: String): Long? {
    val separadores = cifra.filter { it == '.' || it == ',' }
    val decimalAl = Regex("[.,]([0-9]{1,2})$").find(cifra)
    // Termina en 1 o 2 cifras tras el último separador: son centavos (45.000,00 · 45,000.50 · 12000,5).
    val (entero, centavos) = if (decimalAl != null && (separadores.length == 1 || separadores.first() != separadores.last())) {
        cifra.substring(0, decimalAl.range.first) to decimalAl.groupValues[1]
    } else {
        cifra to ""
    }
    val pesos = entero.filter(Char::isDigit).toLongOrNull() ?: return null
    val redondeo = if (centavos.padEnd(2, '0').toInt() >= 50) 1 else 0
    return (pesos + redondeo).takeIf { it > 0 }
}

/** No es un movimiento hecho: códigos, ingresos a la app, rechazos, recordatorios y cosas por venir. */
private val NO_ES_MOVIMIENTO = Regex(
    """\b(?:codigo(?!\s+qr)|clave|contrasena|otp|token|inicio de sesion|iniciaste sesion|ingresaste a|rechazad[ao]s?|declinad[ao]s?|fallid[ao]|no fue (?:exitos|aprobad|posible)|no se pudo|no pudimos|reversad[ao]|recuerda|vence|vencimiento|programaste|programad[ao]|te pidio|te solicito|solicitud de)\b""",
    OPCIONES,
)

private data class Regla(val patron: Regex, val tipo: String, val accion: Accion)

/** Qué clase de movimiento es: decide cómo se escribe la descripción. */
private enum class Accion { COMPRA, PAGO, ENVIO, RETIRO, COBRO, RECIBO, NOMINA }

private val REGLAS = listOf(
    // Ingresos primero: a igual posición, «Pago de nómina» es un ingreso y no un pago.
    Regla(Regex("""\b(?:pago|abono)\s+(?:de\s+)?nomina\b""", OPCIONES), "ingreso", Accion.NOMINA),
    Regla(Regex("""\b(?:recibiste|te\s+llego|te\s+llegaron|te\s+consignaron|te\s+enviaron|te\s+envio|te\s+transfirio|te\s+consigno|te\s+abonaron|te\s+depositaron)\b""", OPCIONES), "ingreso", Accion.RECIBO),
    Regla(Regex("""\b(?:transferencia|consignacion|abono|deposito|pago)\s+recibid[ao]\b""", OPCIONES), "ingreso", Accion.RECIBO),
    Regla(Regex("""\b(?:abono|consignacion|deposito)\s+(?:por|de)\s+(?=\$|cop)""", OPCIONES), "ingreso", Accion.RECIBO),
    Regla(Regex("""\b(?:compraste|compra\s+(?:aprobada\s+|exitosa\s+|realizada\s+)?(?:por|de)\s+(?=\$|cop))""", OPCIONES), "gasto", Accion.COMPRA),
    Regla(Regex("""\b(?:pagaste|pago\s+(?:aprobado\s+|exitoso\s+|realizado\s+)?(?:por|de)\s+(?=\$|cop))""", OPCIONES), "gasto", Accion.PAGO),
    Regla(Regex("""\b(?:transferiste|enviaste|le\s+enviaste|giraste|transferencia\s+(?:exitosa\s+|realizada\s+)?(?:por|de)\s+(?=\$|cop)|envio\s+(?:exitoso\s+)?(?:por|de)\s+(?=\$|cop))""", OPCIONES), "gasto", Accion.ENVIO),
    Regla(Regex("""\b(?:retiraste|sacaste|retiro\s+(?:exitoso\s+)?(?:por|de)\s+(?=\$|cop))""", OPCIONES), "gasto", Accion.RETIRO),
    Regla(Regex("""\b(?:te\s+cobramos|cobro\s+(?:de|por)\s+(?=\$|cop)|debito\s+(?:automatico\s+)?(?:por|de)\s+(?=\$|cop))""", OPCIONES), "gasto", Accion.COBRO),
)

/** Donde se corta un nombre: lo que sigue ya es la cuenta, la fecha o la hora. */
private const val CORTE = """(?=\s+(?:con|desde|el|a\s+las|por|de\s+tu|en\s+tu|en\s+su|a\s+tu|a\s+su|hoy|exitosamente)\b|\s+\d{1,2}[/:]|\s+\*|[.,;:]|$)"""
private val EN_COMERCIO = Regex("""^\s*(?:[^.]{0,40}?\s)?en\s+(?!tu\b|su\b|el\s+cajero\b|cajero\b)([^.,;:]+?)$CORTE""", OPCIONES)
private val A_DESTINO = Regex("""^\s*(?:[^.]{0,40}?\s)?a\s+(?!la\s+cuenta\b|tu\b|su\b|las\b|la\s+llave\b)([^.,;:]+?)$CORTE""", OPCIONES)
private val DE_ORIGEN = Regex("""^\s*(?:[^.]{0,40}?\s)?de\s+(?!tu\b|su\b|la\s+cuenta\b)([^.,;:]+?)$CORTE""", OPCIONES)
private val QUIEN_ENVIA = Regex("""(?:^|[.:]\s*)([^.:]+?)\s+te\s+(?:envio|enviaron|transfirio|consigno)\b""", OPCIONES)
private val NOMINA_DE = Regex("""nomina\s+de\s+([^.,;:$]+?)\s+(?:por|de)\s+(?=\$|cop)""", OPCIONES)
private val FECHA = Regex("""\b(\d{1,2})/(\d{1,2})/(\d{4}|\d{2})\b""")
private val TARJETA_CREDITO = Regex("""\bt\.?\s?cred\b|\btarjeta\s+de\s+credito\b|\btc\b|\bcredito\b""", OPCIONES)

private val PALABRAS_MENORES = setOf("de", "del", "la", "las", "el", "los", "y")

/** «EXITO COLOMBIA S.A.S» → «Exito Colombia». Fuera números de cuenta y siglas de sociedad. */
internal fun nombrePropio(crudo: String): String? {
    val limpio = crudo.replace(Regex("""\*+\s?\d+"""), " ")
        .replace(Regex("""\b(?:s\.?\s?a\.?\s?s|s\.?\s?a|ltda)\.?$""", OPCIONES), " ")
        .replace(Regex("""\s+"""), " ").trim().trimEnd('.', '-')
    if (limpio.length < 2 || limpio.none(Char::isLetter)) return null
    return limpio.split(' ').joinToString(" ") { palabra ->
        when {
            palabra.any(Char::isDigit) -> palabra.uppercase()
            palabra.lowercase() in PALABRAS_MENORES -> palabra.lowercase()
            else -> palabra.lowercase().replaceFirstChar { it.titlecase() }
        }
    }.take(40).trim()
}

private fun hasta(texto: String, desde: Int, largo: Int) = texto.substring(desde, minOf(texto.length, desde + largo))

/**
 * Lee una notificación del banco. Devuelve null si no es un movimiento claro: es preferible no proponer nada a proponer
 * un monto equivocado.
 */
fun leerNotificacionBanco(n: NotificacionRecibida, aceptarPruebas: Boolean = false): MovimientoDetectado? {
    val entidad = entidadDeNotificacion(n.paquete, n.titulo, aceptarPruebas, n.texto) ?: return null
    // El título suele ser el nombre del banco, que el texto ya repite («Bancolombia: Compraste…»).
    val original = if (n.titulo.isBlank() || n.texto.contains(n.titulo.trim(), ignoreCase = true)) n.texto
        else listOf(n.titulo, n.texto).filter { it.isNotBlank() }.joinToString(". ")
    val t = limpiar(original)
    if (t.isBlank() || NO_ES_MOVIMIENTO.containsMatchIn(t)) return null

    // La regla que aparece primero en el texto es la que manda; a igual posición, el orden de REGLAS.
    val (regla, encontrada) = REGLAS.mapNotNull { r -> r.patron.find(t)?.let { r to it } }
        .minByOrNull { it.second.range.first } ?: return null
    val monto = MONTO.find(hasta(t, encontrada.range.first, 120)) ?: return null
    val montoCop = leerMontoCop(monto.groupValues[1]) ?: return null
    val finMonto = encontrada.range.first + monto.range.last + 1
    val despues = hasta(t, finMonto, 90)
    val antes = t.substring(0, encontrada.range.first)

    fun primero(vararg patrones: Regex): String? =
        patrones.firstNotNullOfOrNull { p -> p.find(despues)?.groupValues?.get(1)?.let(::nombrePropio) }
    /** «¡Te llegó plata! JUAN PÉREZ te envió…»: el nombre va antes del verbo. */
    val quienAntes = QUIEN_ENVIA.find(t)?.groupValues?.get(1)?.let(::nombrePropio)?.takeIf { !it.equals(entidad, ignoreCase = true) }

    val descripcion = when (regla.accion) {
        Accion.COMPRA -> primero(EN_COMERCIO, A_DESTINO) ?: "Compra $entidad"
        Accion.PAGO -> primero(A_DESTINO, EN_COMERCIO) ?: "Pago $entidad"
        Accion.ENVIO -> primero(A_DESTINO)?.let { "Envío a $it" } ?: "Transferencia desde $entidad"
        Accion.RETIRO -> "Retiro de efectivo"
        Accion.COBRO -> primero(DE_ORIGEN, EN_COMERCIO)?.let { "Cobro de $it" } ?: "Cobro $entidad"
        Accion.RECIBO -> (quienAntes ?: primero(DE_ORIGEN))?.let { "Recibido de $it" } ?: "Ingreso a $entidad"
        Accion.NOMINA -> NOMINA_DE.find(t)?.groupValues?.get(1)?.let(::nombrePropio)?.let { "Nómina $it" } ?: "Nómina"
    }

    val hoy = n.publicadaEn.atZone(ZONA_BOGOTA).toLocalDate()
    return MovimientoDetectado(
        id = idDeNotificacion(n.paquete, t),
        entidad = entidad,
        tipo = regla.tipo,
        montoCop = montoCop,
        descripcion = descripcion,
        fecha = fechaDelTexto(t, hoy).toString(),
        conTarjetaCredito = regla.tipo == "gasto" && TARJETA_CREDITO.containsMatchIn(t),
        texto = original.replace(Regex("""\s+"""), " ").trim().take(280),
        detectadoEn = n.publicadaEn.toEpochMilli(),
    )
}

/** La fecha que trae el texto (dd/mm/aaaa) si es de la última semana; si no, el día en que llegó la notificación. */
internal fun fechaDelTexto(t: String, hoy: LocalDate): LocalDate {
    val m = FECHA.find(t) ?: return hoy
    val (d, mes, a) = m.destructured
    val anio = a.toInt().let { if (it < 100) 2000 + it else it }
    val fecha = runCatching { LocalDate.of(anio, mes.toInt(), d.toInt()) }.getOrNull() ?: return hoy
    return if (!fecha.isAfter(hoy) && !fecha.isBefore(hoy.minusDays(7))) fecha else hoy
}

/** La misma notificación (otra vez publicada, o actualizada sin cambios) no entra dos veces. */
internal fun idDeNotificacion(paquete: String, textoLimpio: String): String {
    val resumen = MessageDigest.getInstance("SHA-256").digest("$paquete|${textoLimpio.lowercase()}".toByteArray())
    return "notif:" + resumen.take(10).joinToString("") { "%02x".format(it) }
}

/** Cuántos pendientes se guardan como máximo; los más viejos salen primero. */
const val MAXIMO_PENDIENTES = 50
/** Cuántos ids ya resueltos se recuerdan para no volver a proponerlos. */
const val MAXIMO_RESUELTOS = 300

/** La bandeja: lo pendiente y los ids ya confirmados o descartados. */
@Serializable
data class BandejaDetectados(
    val pendientes: List<MovimientoDetectado> = emptyList(),
    val resueltos: List<String> = emptyList(),
)

/** Agrega un detectado si es nuevo; lo ya pendiente o resuelto se ignora. */
fun BandejaDetectados.agregar(m: MovimientoDetectado): BandejaDetectados {
    if (pendientes.any { it.id == m.id } || m.id in resueltos) return this
    return copy(pendientes = (listOf(m) + pendientes).sortedByDescending { it.detectadoEn }.take(MAXIMO_PENDIENTES))
}

/** Confirmado o descartado: sale de pendientes y queda recordado. */
fun BandejaDetectados.resolver(id: String): BandejaDetectados =
    copy(pendientes = pendientes.filterNot { it.id == id }, resueltos = (listOf(id) + resueltos.filterNot { it == id }).take(MAXIMO_RESUELTOS))

/**
 * La cuenta que se propone: la de ese banco (la tarjeta si la notificación habla de crédito). Si no tiene una de ese
 * banco, ninguna, y la confirmación usa la favorita.
 */
fun cuentaParaDetectado(m: MovimientoDetectado, cajitas: List<Cajita>): Cajita? {
    val delBanco = cajitas.filter { it.archivedAt == null && entidadDeCuenta(it)?.nombre == m.entidad }
    val tipoPreferido = if (m.conTarjetaCredito) TipoCajita.TARJETA else TipoCajita.CUENTA
    return delBanco.firstOrNull { it.tipo == tipoPreferido } ?: delBanco.firstOrNull { it.tipo == TipoCajita.CUENTA }
}

/** La frase que el intérprete lee para adivinar la categoría, y que queda como texto original del movimiento. */
fun fraseDeDetectado(m: MovimientoDetectado): String =
    (if (m.tipo == "ingreso") "recibí ${m.montoCop} de " else "pagué ${m.montoCop} en ") + m.descripcion.lowercase()
