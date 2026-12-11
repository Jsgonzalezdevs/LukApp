package app.lukapp.dominio

import app.lukapp.dominio.voz.js
import app.lukapp.dominio.voz.reemplazarPrimero
import app.lukapp.dominio.voz.trimJs
import java.text.Normalizer
import java.text.NumberFormat
import java.util.Locale
import kotlin.math.abs

/** Origen: `conversacionDeuda.ts` (`CampoDeuda`). El dato que la conversación todavía espera. */
enum class CampoDeuda { DEUDA, AHORROS, RESERVA }

/**
 * Origen: `conversacionDeuda.ts` (`ConversacionDeuda`). Lo que va recordando la consulta guiada
 * «¿pago la deuda con mis ahorros?» entre un turno y el siguiente. Cada campo ausente es `undefined` en la web.
 */
data class ConversacionDeuda(
    val deuda: Long? = null,
    val ahorros: Long? = null,
    /** Lo que se guarda en total: lo de los gastos más los compromisos. */
    val reserva: Long? = null,
    val pendiente: CampoDeuda? = null,
    val ultimoCampo: CampoDeuda? = null,
    val ingresosInciertos: Boolean? = null,
    /** Compras que la persona quiere hacer con ese dinero; se suman a lo que guarda. */
    val compromisos: List<CompromisoDeuda>? = null,
    /** Lo que el asesor propuso guardar a partir de los gastos registrados; un «sí» lo acepta. */
    val reservaSugerida: Long? = null,
    /** Las tarjetas y deudas registradas que forman la deuda, para aconsejar por cuál empezar. */
    val deudaIds: List<String>? = null,
    /** Parte del dinero aún no ha llegado (la prima): el consejo final lo recuerda. */
    val dineroPorLlegar: Boolean? = null,
)

/** Origen: `conversacionDeuda.ts` (`CompromisoDeuda`). «la air fryer para tus papás»: ya en segunda persona. */
data class CompromisoDeuda(val descripcion: String, val monto: Long)

/** Origen: `conversacionDeuda.ts` (`OpcionesDeuda`). Gasto promedio de los últimos meses: la base para proponer cuánto guardar. */
data class OpcionesDeuda(val gastoMensualCop: Long? = null)

/**
 * Origen: `conversacionDeuda.ts` (`RespuestaDeuda`). `estado` nulo = la conversación terminó o no
 * empezó; `sugerencias` son los atajos que tienen sentido en este paso.
 */
data class ResultadoDeuda(
    val estado: ConversacionDeuda?,
    val respuesta: String?,
    val sugerencias: List<String>? = null,
    /** El mensaje no respondió la pregunta pendiente («¿eres una IA?»): con IA disponible lo contesta el modelo. */
    val noEntendio: Boolean = false,
)

/**
 * `valor.toLocaleString('es-CO')` de un entero: miles con punto, sin importar el locale del
 * teléfono. Lo usa todo el motor local del asesor.
 */
internal fun milesEsCo(valor: Long): String = (if (valor < 0) "-" else "") + formatAmountInput(valor)

private fun valorDe(estado: ConversacionDeuda, campo: CampoDeuda): Long? = when (campo) {
    CampoDeuda.DEUDA -> estado.deuda
    CampoDeuda.AHORROS -> estado.ahorros
    CampoDeuda.RESERVA -> estado.reserva
}

private fun conValor(estado: ConversacionDeuda, campo: CampoDeuda, valor: Long): ConversacionDeuda = when (campo) {
    CampoDeuda.DEUDA -> estado.copy(deuda = valor)
    CampoDeuda.AHORROS -> estado.copy(ahorros = valor)
    CampoDeuda.RESERVA -> estado.copy(reserva = valor)
}

private const val PREGUNTA_DEUDA = "¿Cuánto debes en total? Dime el saldo pendiente, no la cuota del mes."
private const val PREGUNTA_AHORROS = "¿Con cuánto dinero cuentas para esto? Suma tus ahorros y, si quieres usarla, la prima o el pago que te llega."

private val NO_ENTENDI: Map<CampoDeuda, String> = mapOf(
    CampoDeuda.DEUDA to "Perdona, no alcancé a entender cuánto debes. Puedes decirme algo como «900 mil».",
    CampoDeuda.AHORROS to "Perdona, no alcancé a entender con cuánto dinero cuentas. Puedes decirme algo como «2 millones» o «600 mil en ahorros y 1,4 millones de prima».",
    CampoDeuda.RESERVA to "Perdona, no alcancé a entender cuánto quieres guardar. Puedes decirme algo como «500 mil», o «no sé» y lo calculamos juntos.",
)

private val RE_PIDE_AYUDA_RESERVA = js("""\b(no se|ni idea|no tengo idea|no estoy segur[oa]|no sabria|ayudame|tu dime|dime tu|que me recomiendas|cuanto deberia|cuanto me recomiendas|calculalo|calcula tu)\b""")
private val RE_SEGUIR = js("""^(seguir|sigamos|continuar|continuemos|volvamos|retomemos|seguir con (?:mi|la) consulta|sigamos con (?:mi|la) consulta)$""")
private val RE_ACEPTA_SUGERENCIA = js("""^(si|dale|ok|okay|listo|de una|claro|me parece|perfecto|esta bien|bueno|va|hagale|si gracias|si porfa|si por favor|si dale)$""")
private val RE_COMPRA = js("""\b(comprar\w*|compra|regal\w*|cuesta|cuestan|costando|cuestando|sale en|precio)\b""")
private val RE_OBJETO_COMPRA = js("""\b(?:comprar\w*|regalar\w*)\s+(?:(?:a|para) (?:mis?|tus?|sus?) \w+\s+)?(un|una|unos|unas|el|la|los|las)\s+([a-z0-9]+(?:\s+(?!(?:para|que|de|del|por|en|y|como|a|al)\b)[a-z0-9]+)?)""")
private val RE_OTRA_COMPRA = js("""\b(otra|otro|tambien|ademas)\b""")
private val RE_ARTICULO_INICIAL = js("""^(el|la|los|las) """)
private val RE_PARA_QUIEN = js(""" para .*$""")
private val ARTICULO: Map<String, String> = mapOf(
    "un" to "el", "una" to "la", "unos" to "los", "unas" to "las", "el" to "el", "la" to "la", "los" to "los", "las" to "las",
)
private val PARA_QUIEN: List<Pair<Regex, String>> = listOf(
    js("""\bmis (papas|padres)\b""") to "tus papás", js("""\bmi mama\b""") to "tu mamá", js("""\bmi papa\b""") to "tu papá",
    js("""\bmi novia\b""") to "tu novia", js("""\bmi novio\b""") to "tu novio", js("""\bmis hijos\b""") to "tus hijos",
    js("""\bmi hija\b""") to "tu hija", js("""\bmi hijo\b""") to "tu hijo", js("""\bmi (esposa|esposo|pareja)\b""") to "tu pareja",
    js("""\bmis abuel[oa]s\b""") to "tus abuelos", js("""\bmi familia\b""") to "tu familia",
)

// Aquí se pasa a minúsculas ANTES de quitar tildes (al revés que alcanceAsesor): así lo hace la web.
private fun normalizarImportes(texto: String): String =
    Normalizer.normalize(texto.lowercase(), Normalizer.Form.NFD)
        .replace(Regex("[\\u0300-\\u036f]"), "")
        .trimJs()

private val RE_MONTO_COMPLETO = js("""^\$?\s*(\d+(?:[.,]\d+)*)\s*(mil|millon|millones)?\s*(?:pesos|cop)?$""")
private val RE_CIFRA_AGRUPADA = js("""^\d{1,3}(?:[.,]\d{3})+$""")
private val RE_PUNTO_O_COMA = js("""[.,]""")

private const val MAX_SEGURO = 9_007_199_254_740_991.0

/**
 * Origen: `conversacionDeuda.ts` (`leerMontoConversacion`). Aceptar únicamente un monto
 * completo evita confundir fechas, porcentajes o varios valores con la respuesta a la
 * pregunta pendiente.
 */
fun leerMontoConversacion(texto: String): Long? {
    val coincidencia = RE_MONTO_COMPLETO.find(normalizarImportes(texto)) ?: return null
    val cifra = coincidencia.groupValues[1]
    val agrupado = RE_CIFRA_AGRUPADA.containsMatchIn(cifra)
    val numero = (if (agrupado) cifra.replace(RE_PUNTO_O_COMA, "") else cifra.replaceFirst(',', '.')).toDoubleOrNull() ?: return null
    val sufijo = coincidencia.groups[2]?.value
    val factor = if (sufijo == "mil") 1000.0 else if (sufijo != null && sufijo.isNotEmpty()) 1_000_000.0 else 1.0
    val monto = numero * factor
    // `Number.isSafeInteger`: entero y dentro de ±(2^53 − 1).
    return if (monto == Math.floor(monto) && abs(monto) <= MAX_SEGURO && monto >= 0) monto.toLong() else null
}

private val RE_REGISTRO_EXPLICITO = js("""^(?:(?:hoy|ayer|ya)\s+)?(?:registre|registra|registrar|anota|anotar|gaste|pague|compre|recibi|me pagaron)\b""")

/** Origen: `conversacionDeuda.ts` (`esRegistroExplicito`). */
fun esRegistroExplicito(texto: String): Boolean = RE_REGISTRO_EXPLICITO.containsMatchIn(normalizarNombre(texto))

private val RE_TEMA_DEUDA = js("""\b(deudas?|tarjetas?|creditos?|prestamos?)\b""")
private val RE_PIDE_AYUDA_DEUDA = js("""\b(recomiend\w*|consejo|conviene|pagar|pago|debo|deudas?|ayud\w*)\b""")
private val RE_NO_ES_DEUDA = js("""\b(cuanto gaste|cuanto he gastado|resumen|saldo de mis cuentas)\b""")

/** Origen: `conversacionDeuda.ts` (`esConsultaDeuda`). */
fun esConsultaDeuda(texto: String): Boolean {
    val norm = normalizarNombre(texto)
    return RE_TEMA_DEUDA.containsMatchIn(norm) &&
        RE_PIDE_AYUDA_DEUDA.containsMatchIn(norm) &&
        !esRegistroExplicito(texto) && !RE_NO_ES_DEUDA.containsMatchIn(norm)
}

private val RE_SALIDA_CONVERSACION = js("""^(cancelar|salir|otro tema|terminar|terminar consulta|gracias|muchas gracias|listo gracias|dime mi resumen|resumen|dime mi saldo|cuanto he gastado)[?.!]*$""")
private val RE_INGRESOS_INCIERTOS = js("""\b(contrato|desempleo|sin trabajo)\b""")
private val RE_MENCIONA_CAJITA = js("""\b(cajita|ahorro|ahorros|cuenta)\b""")
private val RE_CORRECCION = js("""^(?:no\s*[,;]?\s*)?(?:perdon\s*[,;]?\s*(?:eran?|son)?|eran?|corrijo|me equivoque\s*[,;]?\s*(?:eran?|son)?)\s*:?\s*(.+)$""")
private val RE_COLA_PUNTUACION = js("""[.!]$""")
private val RE_ENVOLTURA_RESPUESTA = js("""^(?:son|es|serian|seria|en total son|en total es)\s+""")

// Las etiquetas con las que la persona nombra cada dato. Las tres comparten la misma forma de captura.
private val ETIQUETAS_CAMPO: List<Pair<CampoDeuda, String>> = listOf(
    CampoDeuda.DEUDA to """(?:(?:el |mi |la )?(?:deuda|saldo(?: total)?(?: pendiente)?)|debo)""",
    CampoDeuda.AHORROS to """(?:(?:mis |los )?ahorros|tengo ahorrados?|he ahorrado|(?:mi |la )?prima|tengo disponibles?)""",
    CampoDeuda.RESERVA to """(?:(?:mi |la )?reserva|(?:necesito|quiero|tengo que|debo) (?:conservar|guardar|dejar))""",
)
private val RE_DATO_ETIQUETADO: List<Pair<CampoDeuda, Regex>> = ETIQUETAS_CAMPO.map { (campo, etiqueta) ->
    campo to js("""(?:^|[,;\n]\s*)""" + etiqueta + """\s*(?:es|son|de|:)?\s*(.+?)(?=[,;]\s*[a-z]|$)""")
}

private fun cop(valor: Long): String = "\$" + milesEsCo(valor)

// «millones» va antes que «mil»: si no, «2 millones» se leería como «2 mil».
private const val MONTO_SUELTO = """\$?\s*\d+(?:[.,]\d+)*(?:\s*(?:millones|millon|mil)\b)?"""
// El sueldo queda fuera a propósito: sostiene los gastos del mes, no es dinero libre para abonar.
private const val FUENTE_DINERO = """(ahorros?|ahorrados?|prima|cesantias|liquidacion|bonificacion|bono)"""
private val RE_MONTO_Y_FUENTE = js("""(""" + MONTO_SUELTO + """)\s*(?:pesos|cop)?\s*(?:en|de)?\s*(?:mis |mi |los |las |la |el )?""" + FUENTE_DINERO + """\b""")
private val RE_FUENTE_Y_MONTO = js("""\b""" + FUENTE_DINERO + """\s*(?:es|son|de|:)\s*(""" + MONTO_SUELTO + """)(?:\s*(?:pesos|cop))?""")
private val RE_MONTO_SUELTO = js(MONTO_SUELTO)
private val RE_PAGO_POR_LLEGAR = js("""\b(espero|esperando|me llegue|me llega|me va a llegar|me van a pagar|me pagan)\b""")
private val NOMBRE_FUENTE: Map<String, String> = mapOf(
    "ahorro" to "ahorros", "ahorros" to "ahorros", "ahorrado" to "ahorros", "ahorrados" to "ahorros",
    "cesantias" to "cesantías", "liquidacion" to "liquidación", "bonificacion" to "bonificación",
)

/** Origen: `conversacionDeuda.ts` (retorno de `leerDineroDisponible`). */
data class DineroDisponible(val monto: Long, val fuente: String)

/**
 * Origen: `conversacionDeuda.ts` (`leerDineroDisponible`). Suma las fuentes de una misma frase
 * («600 mil en ahorros y 1,4 millones de prima»); solo cuentan los montos pegados a una
 * palabra de dinero propio, para que una cuota o un interés no se cuelen.
 */
fun leerDineroDisponible(textoNormalizado: String): List<DineroDisponible> {
    data class Hallazgo(val inicio: Int, val fin: Int, val dinero: DineroDisponible)
    val encontrados = mutableListOf<Hallazgo>()
    fun agregar(inicio: Int, fin: Int, cifra: String, palabra: String) {
        if (encontrados.any { inicio < it.fin && fin > it.inicio }) return
        val monto = leerMontoConversacion(cifra.trimJs()) ?: return
        encontrados += Hallazgo(inicio, fin, DineroDisponible(monto, NOMBRE_FUENTE[palabra] ?: palabra))
    }
    for (m in RE_MONTO_Y_FUENTE.findAll(textoNormalizado)) agregar(m.range.first, m.range.last + 1, m.groupValues[1], m.groupValues[2])
    for (m in RE_FUENTE_Y_MONTO.findAll(textoNormalizado)) agregar(m.range.first, m.range.last + 1, m.groupValues[2], m.groupValues[1])
    return encontrados.sortedBy { it.inicio }.map { it.dinero }
}

/**
 * Origen: `conversacionDeuda.ts` (`leerCompromiso`). «Me encantaría comprar una air fryer para
 * mis papás, cuesta como 300000»: una compra que la persona quiere hacer con ese dinero. Solo
 * cuenta si la frase habla de comprar o de un precio y trae un único monto; con dos montos no
 * se sabe cuál es el precio y es mejor no adivinar.
 */
fun leerCompromiso(texto: String): CompromisoDeuda? {
    val norm = normalizarNombre(texto)
    if (!RE_COMPRA.containsMatchIn(norm)) return null
    val montos = RE_MONTO_SUELTO.findAll(normalizarImportes(texto))
        .mapNotNull { leerMontoConversacion(it.value.trimJs()) }
        .filter { it >= 1000 }
        .toList()
    if (montos.size != 1) return null
    val objeto = RE_OBJETO_COMPRA.find(norm)
    val quien = PARA_QUIEN.firstOrNull { (re, _) -> re.containsMatchIn(norm) }?.second
    val descripcion = (if (objeto != null) "${ARTICULO.getValue(objeto.groupValues[1])} ${objeto.groupValues[2]}" else "esa compra") +
        (if (quien != null) " para $quien" else "")
    return CompromisoDeuda(descripcion, montos[0])
}

/** Origen: `conversacionDeuda.ts` (`DeudaRegistrada`). */
data class DeudaRegistrada(val cajita: Cajita, val saldo: Long)

/** Origen: `conversacionDeuda.ts` (`deudasRegistradas`). Tarjetas y deudas activas con saldo pendiente. */
fun deudasRegistradas(cajitas: List<Cajita>, balances: Map<String, Long>): List<DeudaRegistrada> =
    cajitas
        .filter { it.archivedAt == null && (it.tipo == TipoCajita.TARJETA || it.tipo == TipoCajita.DEUDA) }
        .mapNotNull { c -> balances[c.id]?.takeIf { it > 0 }?.let { DeudaRegistrada(c, it) } }

private fun listarDeudas(deudas: List<DeudaRegistrada>): String =
    deudas.joinToString(", ") { "«${it.cajita.nombre}» ${cop(it.saldo)}" }

private fun preguntaDeuda(registradas: List<DeudaRegistrada>): String {
    if (registradas.isEmpty()) return PREGUNTA_DEUDA
    val total = registradas.sumOf { it.saldo }
    val variasConTarjeta = registradas.size > 1 && registradas.any { it.cajita.tipo == TipoCajita.TARJETA }
    return "En LukApp tienes registrado: ${listarDeudas(registradas)}${if (registradas.size > 1) "; en total **${cop(total)}**" else ""}. " +
        "Responde «sí» para usar ${if (registradas.size > 1) "ese total" else "ese saldo"}${if (variasConTarjeta) ", «mis tarjetas» para solo las tarjetas" else ""} o dime el saldo de la deuda que quieres analizar."
}

private sealed class EleccionDeuda {
    data class Elegidas(val deudas: List<DeudaRegistrada>, val descripcion: String) : EleccionDeuda()
    data class Ambiguas(val tarjetas: List<DeudaRegistrada>) : EleccionDeuda()
    data class SinRegistro(val deTarjeta: Boolean) : EleccionDeuda()
}

private val RE_TIENE_DIGITO = js("""\d""")
private val RE_TODAS_LAS_DEUDAS = js("""\b(todas mis deudas|todas las deudas|mis deudas|todo lo que debo)\b""")
private val RE_ACEPTA_LISTA = js("""^(si|dale|ok|listo|de una|claro|todas|todas ellas|usa ese total|usa ese|ese total|ese|esas)$""")
private val RE_TARJETAS = js("""\btarjetas\b""")
private val RE_TARJETA = js("""\btarjeta\b""")

/**
 * Origen: `conversacionDeuda.ts` (`elegirDeudasRegistradas`). Solo se usan las deudas que la
 * persona señala, y nunca si escribió una cifra: esa cifra manda.
 */
private fun elegirDeudasRegistradas(norm: String, registradas: List<DeudaRegistrada>, esperandoDeuda: Boolean): EleccionDeuda? {
    if (RE_TIENE_DIGITO.containsMatchIn(norm)) return null
    val porNombre = registradas.filter { d ->
        val nombre = normalizarNombre(d.cajita.nombre)
        nombre.isNotEmpty() && " $norm ".contains(" $nombre ")
    }
    if (porNombre.isNotEmpty()) {
        return EleccionDeuda.Elegidas(porNombre, if (porNombre.size == 1) "«${porNombre[0].cajita.nombre}»" else "las deudas que nombraste")
    }
    val tarjetas = registradas.filter { it.cajita.tipo == TipoCajita.TARJETA }
    val todas = RE_TODAS_LAS_DEUDAS.containsMatchIn(norm) || (esperandoDeuda && RE_ACEPTA_LISTA.containsMatchIn(norm))
    if (todas) {
        return if (registradas.isNotEmpty()) EleccionDeuda.Elegidas(registradas, "tus deudas y tarjetas registradas") else EleccionDeuda.SinRegistro(false)
    }
    if (RE_TARJETAS.containsMatchIn(norm) || (RE_TARJETA.containsMatchIn(norm) && tarjetas.size == 1)) {
        if (tarjetas.isEmpty()) return EleccionDeuda.SinRegistro(true)
        return EleccionDeuda.Elegidas(tarjetas, if (tarjetas.size == 1) "tu tarjeta «${tarjetas[0].cajita.nombre}»" else "tus tarjetas de crédito")
    }
    if (RE_TARJETA.containsMatchIn(norm)) return if (tarjetas.size > 1) EleccionDeuda.Ambiguas(tarjetas) else EleccionDeuda.SinRegistro(true)
    return null
}

private val RE_SITUACION_FUTURA = js("""\b(espero|esperando|me va a llegar|me van a llegar|me van a pagar|me van a consignar|me llegue|me lleguen|me llegara|me caiga|va a llegar|van a llegar|recibire|voy a recibir|me deben|tengo que)\b""")
private val RE_TENENCIA = js("""\btengo\s+(?:(?:como|unos?|mas o menos|casi|apenas|solo|ya)\s+)*\d""")
private val RE_TENENCIA_EN_LUGAR = js("""\btengo\b.*\ben (?:mis |los |las |la |mi |el )?(?:ahorros?|cuentas?|banco|nequi|daviplata|efectivo|cajitas?|bolsillos?)\b""")
private val RE_MOVIMIENTO_HECHO = js("""\b(gaste|pague|compre|recibi|me pagaron|me llego|me llegaron|me consignaron|me cayo|me cayeron|transferi|abone|deposite|ahorre|saque|retire|registra|registrar|anota|anotar)\b""")

/**
 * Origen: `conversacionDeuda.ts` (`esFraseDeSituacion`). «Tengo 600 mil en ahorros y espero
 * 1,4 millones de prima» cuenta cómo está la persona, no algo que pasó: nunca es un movimiento.
 */
fun esFraseDeSituacion(norm: String): Boolean =
    (RE_SITUACION_FUTURA.containsMatchIn(norm) || RE_TENENCIA.containsMatchIn(norm) || RE_TENENCIA_EN_LUGAR.containsMatchIn(norm)) &&
        !RE_MOVIMIENTO_HECHO.containsMatchIn(norm)


private fun sumaCompromisos(estado: ConversacionDeuda): Long = estado.compromisos.orEmpty().sumOf { it.monto }

private fun listarCompromisos(compromisos: List<CompromisoDeuda>): String =
    compromisos.joinToString(" y ") { "**${cop(it.monto)}** de ${it.descripcion}" }

/** `valor.toLocaleString('es-CO')` de un decimal: coma decimal y hasta tres decimales, como la web. */
private fun decimalEsCo(valor: Double): String =
    NumberFormat.getNumberInstance(Locale.forLanguageTag("es-CO")).apply { maximumFractionDigits = 3 }.format(valor)

/**
 * Origen: `conversacionDeuda.ts` (`preguntaReserva`). La última pregunta. Con gastos registrados
 * el asesor propone una cifra en vez de dejar a la persona adivinando; sin ellos, le da una
 * forma de pensarla. Devuelve el estado con la propuesta para que un «sí» la acepte.
 */
private fun preguntaReserva(estado: ConversacionDeuda, opciones: OpcionesDeuda, pidioAyuda: Boolean): Pair<String, ConversacionDeuda> {
    val compromisos = sumaCompromisos(estado)
    val gasto = opciones.gastoMensualCop
    val inicio = if (pidioAyuda) "Tranqui, lo calculamos juntos."
    else "Última pregunta: ¿cuánto quieres guardar para tus gastos y compromisos? Ese dinero no lo tocamos para pagar."
    if (gasto != null && gasto > 0) {
        val sugerida = gasto + compromisos
        val conCompromisos = if (compromisos > 0) " Sumándole ${listarCompromisos(estado.compromisos.orEmpty())}, serían **${cop(sugerida)}**." else ""
        val texto = "$inicio\n\nSegún lo que has registrado, en un mes gastas unos **${cop(gasto)}**.$conCompromisos ¿Guardamos eso? Responde «sí», o dime cuánto necesitas para tus gastos del mes${if (compromisos > 0) " y le sumo lo que vas a comprar" else ""}."
        return texto to estado.copy(reservaSugerida = sugerida)
    }
    val guia = if (pidioAyuda) "Piensa en lo que gastas en un mes normal: arriendo, comida, transporte y servicios. ¿Cuánto suma, más o menos?"
    else "Si no lo sabes, dime «no sé» y lo calculamos juntos."
    return "$inicio\n\n$guia${if (compromisos > 0) " Después le sumo ${listarCompromisos(estado.compromisos.orEmpty())}." else ""}" to estado
}

/** Origen: `conversacionDeuda.ts` (`sugerenciasDelPaso`). */
private fun sugerenciasDelPaso(pendiente: CampoDeuda, estado: ConversacionDeuda, registradas: List<DeudaRegistrada>): List<String> {
    if (pendiente == CampoDeuda.DEUDA && registradas.isNotEmpty()) {
        val variasConTarjeta = registradas.size > 1 && registradas.any { it.cajita.tipo == TipoCajita.TARJETA }
        return if (variasConTarjeta) listOf("Sí", "Solo mis tarjetas", "Cancelar") else listOf("Sí", "Cancelar")
    }
    if (pendiente == CampoDeuda.RESERVA) return if (estado.reservaSugerida != null) listOf("Sí", "Cancelar") else listOf("No sé", "Cancelar")
    return listOf("Cancelar")
}

/**
 * Origen: `conversacionDeuda.ts` (`resultadoDeuda`). El cierre: qué puede abonar, qué le queda
 * y un consejo concreto con lo que LukApp sabe de sus tarjetas. Nada de esto mueve dinero.
 */
private fun resultadoDeuda(estado: ConversacionDeuda, registradas: List<DeudaRegistrada>): String {
    val deuda = estado.deuda!!
    val ahorros = estado.ahorros!!
    val reserva = estado.reserva!!
    val compromisos = estado.compromisos.orEmpty()
    val paraGastos = reserva - sumaCompromisos(estado)
    val libre = maxOf(0L, ahorros - reserva)
    val abono = minOf(deuda, libre)
    val detalleReserva = when {
        compromisos.isEmpty() -> ""
        paraGastos > 0 -> ": **${cop(paraGastos)}** para tus gastos y ${listarCompromisos(compromisos)}"
        else -> " para ${compromisos.joinToString(" y ") { it.descripcion }}"
    }
    val lineas = mutableListOf(
        "Listo, con tus números queda así:",
        "",
        "• Debes **${cop(deuda)}**.",
        "• Cuentas con **${cop(ahorros)}**${if (estado.dineroPorLlegar == true) ", contando el pago que todavía no te llega" else ""}.",
        "• Guardas **${cop(reserva)}**$detalleReserva.",
        "",
    )
    if (libre >= deuda) {
        lineas += "¡Buenas noticias! Te alcanza para pagar toda la deuda y aun así guardar lo que querías: te quedarían **${cop(ahorros - deuda)}**."
    } else if (abono > 0) {
        lineas += "Puedes abonar hasta **${cop(abono)}** sin tocar lo que quieres guardar. Te quedarían **${cop(deuda - abono)}** por pagar." +
            (if (ahorros >= deuda) " Podrías pagarla toda, pero te quedarían solo **${cop(ahorros - deuda)}**, menos de lo que quieres guardar." else "")
    } else {
        lineas += "Por ahora no te alcanza para abonar sin tocar lo que quieres guardar: necesitas guardar **${cop(reserva)}** y cuentas con **${cop(ahorros)}**. Te sugiero pagar al menos el mínimo de lo que debes y revisar si puedes guardar un poco menos."
    }
    val usadas = registradas.filter { estado.deudaIds?.contains(it.cajita.id) == true }
    val consejos = mutableListOf<String>()
    if (abono > 0 && libre < deuda && usadas.size > 1) {
        val conTasa = usadas.filter { (it.cajita.tasaEaPct ?: 0.0) > 0 }
        if (conTasa.isNotEmpty()) {
            // Con empate gana la primera, como el `reduce` de la web.
            val mayor = conTasa.reduce { a, b -> if (b.cajita.tasaEaPct!! > a.cajita.tasaEaPct!!) b else a }
            consejos += "Empieza por «${mayor.cajita.nombre}», que es la que más interés cobra (${decimalEsCo(mayor.cajita.tasaEaPct!!)}% E.A.). A las demás págales al menos el mínimo."
        } else {
            consejos += "Abona primero a la que más interés cobra y a las demás págales al menos el mínimo. Si registras la tasa de cada tarjeta en Deudas, te digo cuál es."
        }
    }
    if (estado.dineroPorLlegar == true && abono > 0) consejos += "Espera a que ese pago esté en tu cuenta antes de abonar con él."
    if (estado.ingresosInciertos == true) consejos += "Como tus ingresos pueden cambiar, guardar un poco más no sobra."
    if (consejos.isNotEmpty()) {
        lineas += ""
        lineas += consejos
    }
    lineas += ""
    lineas += "Este cálculo no incluye intereses ni cuotas de manejo. Si quieres cambiar algo, dime por ejemplo «quiero guardar 600 mil» o «ahorros: 2,5 millones»."
    return lineas.joinToString("\n")
}

/**
 * Origen: `conversacionDeuda.ts` (`continuarDeuda`). Conversación guiada: pregunta de a un
 * dato (deuda, ahorros, lo que se guarda) y al final compara sin mover dinero ni calcular intereses.
 */
fun continuarDeuda(
    texto: String,
    anterior: ConversacionDeuda? = null,
    cajitas: List<Cajita> = emptyList(),
    balances: Map<String, Long> = emptyMap(),
    opciones: OpcionesDeuda = OpcionesDeuda(),
): ResultadoDeuda {
    val norm = normalizarNombre(texto)
    if (RE_SALIDA_CONVERSACION.containsMatchIn(norm) || esRegistroExplicito(texto)) {
        return ResultadoDeuda(null, null)
    }
    val registradas = deudasRegistradas(cajitas, balances)
    val textoImportes = normalizarImportes(texto)
    // Quien cuenta el dinero que tiene y además tiene deudas registradas casi siempre está
    // pensando en pagarlas: se abre la consulta con ese dato ya puesto.
    val empiezaPorDisponible = anterior == null && !esConsultaDeuda(texto) && registradas.isNotEmpty() &&
        esFraseDeSituacion(norm) && leerDineroDisponible(textoImportes).isNotEmpty()
    if (anterior == null && !esConsultaDeuda(texto) && !empiezaPorDisponible) return ResultadoDeuda(null, null)
    var estado = anterior ?: ConversacionDeuda()
    if (RE_INGRESOS_INCIERTOS.containsMatchIn(norm)) estado = estado.copy(ingresosInciertos = true)

    // Los datos que llegaron en este mensaje y los que ya quedaron explicados con su propia
    // frase: solo se confirma lo nuevo, sin repetir el resumen.
    val cambios = mutableSetOf<CampoDeuda>()
    // Mensajes que no traen un dato nuevo pero sí se entendieron («sigamos»).
    var reconocido = false
    val explicados = mutableSetOf<CampoDeuda>()
    var fuente = ""
    // Lo que se guarda para gastos siempre lleva encima los compromisos ya anotados. Una deuda
    // escrita a mano ya no son las tarjetas registradas: el consejo de por cuál empezar dejaría
    // de corresponder.
    fun fijar(campo: CampoDeuda, monto: Long) {
        if (campo == CampoDeuda.DEUDA) estado = estado.copy(deudaIds = null)
        estado = conValor(estado, campo, if (campo == CampoDeuda.RESERVA) monto + sumaCompromisos(estado) else monto).copy(ultimoCampo = campo)
        cambios += campo
    }
    // Una cifra escrita manda sobre el saldo de una cajita con nombre parecido.
    val fuentesDinero = leerDineroDisponible(textoImportes)
    if (anterior?.pendiente == CampoDeuda.AHORROS && fuentesDinero.isEmpty() && RE_MENCIONA_CAJITA.containsMatchIn(norm)) {
        val coincidencias = cajitas.filter { c ->
            c.archivedAt == null &&
                (c.tipo == TipoCajita.CUENTA || c.tipo == TipoCajita.CAJITA) &&
                " $norm ".contains(" ${normalizarNombre(c.nombre)} ")
        }
        if (coincidencias.size > 1) {
            return ResultadoDeuda(estado, "Encontré varias cajitas: ${coincidencias.joinToString(", ") { it.nombre }}. ¿Cuál quieres usar para esta comparación?", listOf("Cancelar"))
        }
        val cajita = coincidencias.firstOrNull()
        if (cajita != null) {
            val saldo = balances[cajita.id]
            if (saldo == null || saldo < 0) {
                return ResultadoDeuda(estado, "Encontré «${cajita.nombre}», pero no tengo un saldo válido para esta comparación. Revisa su saldo o dime cuánto quieres considerar.", listOf("Cancelar"))
            }
            fijar(CampoDeuda.AHORROS, saldo)
            explicados += CampoDeuda.AHORROS
            fuente += "Tomé **${cop(saldo)}** del saldo registrado en «${cajita.nombre}». Solo lo uso para comparar; no moví dinero.\n\n"
        }
    }
    if (estado.deuda == null && (anterior == null || anterior.pendiente == CampoDeuda.DEUDA)) {
        when (val eleccion = elegirDeudasRegistradas(norm, registradas, anterior?.pendiente == CampoDeuda.DEUDA)) {
            is EleccionDeuda.Ambiguas -> return ResultadoDeuda(
                estado.copy(pendiente = CampoDeuda.DEUDA),
                "Tienes varias tarjetas registradas: ${listarDeudas(eleccion.tarjetas)}. ¿Cuál quieres considerar? También puedes decir «todas» o escribir otro saldo.",
                listOf("Todas", "Cancelar"),
            )
            // Al empezar no hace falta avisar: la pregunta normal ya pide el saldo.
            is EleccionDeuda.SinRegistro -> if (anterior != null) {
                val queFalta = if (eleccion.deTarjeta) "tarjetas de crédito" else "deudas"
                return ResultadoDeuda(estado, "No tengo $queFalta con saldo registradas en LukApp. Dime el saldo total, por ejemplo «2 millones», o regístralas en Deudas para que las tenga en cuenta.\n\n$PREGUNTA_DEUDA", listOf("Cancelar"))
            }
            is EleccionDeuda.Elegidas -> {
                val total = eleccion.deudas.sumOf { it.saldo }
                val detalle = if (eleccion.deudas.size > 1) " (${listarDeudas(eleccion.deudas)})" else ""
                fijar(CampoDeuda.DEUDA, total)
                explicados += CampoDeuda.DEUDA
                estado = estado.copy(deudaIds = eleccion.deudas.map { it.cajita.id })
                fuente += "Tomé **${cop(total)}** del saldo registrado de ${eleccion.descripcion}$detalle. Solo lo uso para comparar; no moví dinero.\n\n"
            }
            null -> Unit
        }
    } else if (anterior?.pendiente != null && estado.deuda != null) {
        // La deuda ya está, pero la persona aclara cuál es («son las de mis tarjetas»). Si es la
        // misma, se le confirma; si es otra, se cambia. Nunca es un «no entendí».
        val eleccion = elegirDeudasRegistradas(norm, registradas, false)
        if (eleccion is EleccionDeuda.Elegidas) {
            val total = eleccion.deudas.sumOf { it.saldo }
            val ids = eleccion.deudas.map { it.cajita.id }
            val previas = estado.deudaIds.orEmpty()
            val mismas = estado.deuda == total && ids.size == previas.size && ids.all { it in previas }
            reconocido = true
            if (mismas) {
                fuente += "Sí, ya estoy usando el saldo de ${eleccion.descripcion}: **${cop(total)}**.\n\n"
            } else {
                val detalle = if (eleccion.deudas.size > 1) " (${listarDeudas(eleccion.deudas)})" else ""
                fijar(CampoDeuda.DEUDA, total)
                explicados += CampoDeuda.DEUDA
                estado = estado.copy(deudaIds = ids)
                fuente += "Listo, ahora tomo solo ${eleccion.descripcion}$detalle: **${cop(total)}**.\n\n"
            }
        }
    }
    if (anterior?.pendiente != null && RE_SEGUIR.containsMatchIn(norm)) reconocido = true
    val correccion = RE_CORRECCION.find(textoImportes)
    if (correccion != null) {
        val montoCorregido = leerMontoConversacion(correccion.groupValues[1].reemplazarPrimero(RE_COLA_PUNTUACION, "").trimJs())
        val ultimo = estado.ultimoCampo
        if (ultimo != null && montoCorregido != null && (ultimo != CampoDeuda.DEUDA || montoCorregido > 0)) {
            fijar(ultimo, montoCorregido)
        }
    }
    if (fuentesDinero.isNotEmpty()) {
        val total = fuentesDinero.sumOf { it.monto }
        fijar(CampoDeuda.AHORROS, total)
        if (fuentesDinero.size > 1) {
            explicados += CampoDeuda.AHORROS
            fuente += "Sumé ${listarCompromisos(fuentesDinero.map { CompromisoDeuda(it.fuente, it.monto) })}: cuentas con **${cop(total)}**.\n\n"
        }
        if (fuentesDinero.any { it.fuente != "ahorros" } && RE_PAGO_POR_LLEGAR.containsMatchIn(norm)) {
            estado = estado.copy(dineroPorLlegar = true)
            fuente += "Cuento ese pago aunque todavía no te llega: si se demora o llega menos, cambia el resultado.\n\n"
        }
    }
    // Una compra que la persona quiere hacer con ese dinero se aparta con lo que guarda.
    var compromiso = if (anterior != null) leerCompromiso(texto) else null
    if (compromiso != null) {
        // La misma compra con otro precio corrige el precio; no se aparta dos veces.
        // «La air fryer cuesta 250 mil» la nombra sin el verbo comprar: se reconoce por el
        // nombre, y si solo hay una compra anotada, se entiende que es esa.
        val anotados = estado.compromisos.orEmpty()
        fun nucleo(c: CompromisoDeuda) = normalizarNombre(c.descripcion.reemplazarPrimero(RE_ARTICULO_INICIAL, "").reemplazarPrimero(RE_PARA_QUIEN, ""))
        val nuevo = compromiso
        val previo = anotados.firstOrNull { it.descripcion == nuevo.descripcion }
            ?: anotados.firstOrNull { nucleo(it) != "esa compra" && " $norm ".contains(" ${nucleo(it)} ") }
            ?: (if (nuevo.descripcion == "esa compra" && anotados.size == 1 && !RE_OTRA_COMPRA.containsMatchIn(norm)) anotados[0] else null)
        if (previo != null) compromiso = nuevo.copy(descripcion = previo.descripcion)
        val diferencia = compromiso.monto - (previo?.monto ?: 0L)
        estado = estado.copy(
            compromisos = anotados.filter { it !== previo } + compromiso,
            reserva = estado.reserva?.plus(diferencia),
            reservaSugerida = estado.reservaSugerida?.plus(diferencia),
        )
        fuente += if (previo != null) "Corregí el precio de ${compromiso.descripcion}: ahora aparto **${cop(compromiso.monto)}**.\n\n"
        else "Aparto **${cop(compromiso.monto)}** para ${compromiso.descripcion}: lo sumo a lo que guardas. 🎁\n\n"
    }
    for ((campo, regex) in RE_DATO_ETIQUETADO) {
        if (campo == CampoDeuda.AHORROS && fuentesDinero.isNotEmpty()) continue
        val valor = regex.find(textoImportes)?.groupValues?.get(1)
        val monto = if (valor == null) null else leerMontoConversacion(valor.reemplazarPrimero(RE_COLA_PUNTUACION, "").trimJs())
        if (monto != null && (campo != CampoDeuda.DEUDA || monto > 0)) fijar(campo, monto)
    }
    // Solo quitar envolturas inequívocas de respuesta. No extraer el primer
    // número de cualquier frase: podría ser una cuota, una fecha o un interés.
    val respuestaBreve = textoImportes
        .reemplazarPrimero(RE_ENVOLTURA_RESPUESTA, "")
        .reemplazarPrimero(RE_COLA_PUNTUACION, "").trimJs()
    val monto = leerMontoConversacion(respuestaBreve)
    val esperado = anterior?.pendiente
    if (cambios.isEmpty() && compromiso == null && esperado != null && monto != null && (esperado != CampoDeuda.DEUDA || monto > 0)) {
        fijar(esperado, monto)
    }
    // «Sí» a la cifra que el asesor propuso guardar (ya incluye los compromisos).
    val sugerida = estado.reservaSugerida
    if (cambios.isEmpty() && esperado == CampoDeuda.RESERVA && sugerida != null && RE_ACEPTA_SUGERENCIA.containsMatchIn(norm)) {
        estado = estado.copy(reserva = sugerida, ultimoCampo = CampoDeuda.RESERVA)
        cambios += CampoDeuda.RESERVA
    }
    // Con la consulta ya resuelta, un mensaje que no cambia ningún dato es otra pregunta:
    // se suelta para que la conteste el resto del asesor.
    if (anterior != null && anterior.pendiente == null && cambios.isEmpty() && compromiso == null) return ResultadoDeuda(null, null)
    val pendiente = CampoDeuda.values().firstOrNull { valorDe(estado, it) == null }
    estado = estado.copy(pendiente = pendiente)
    if (pendiente == null) return ResultadoDeuda(estado, resultadoDeuda(estado, registradas), listOf("Terminar consulta"))

    val pidioAyuda = pendiente == CampoDeuda.RESERVA && RE_PIDE_AYUDA_RESERVA.containsMatchIn(norm)
    val partes = mutableListOf<String>()
    var noEntendio = false
    val ultimo = estado.ultimoCampo
    if (empiezaPorDisponible) {
        partes += "Entendido: no registré ningún movimiento, lo tomo como el dinero con el que cuentas. Revisemos cuánto de eso te conviene usar para pagar lo que debes."
    } else if (anterior == null) {
        partes += "Claro, revisemos juntos cuánto te conviene pagar sin quedarte corto. Son tres preguntas rápidas." +
            (if (estado.ingresosInciertos == true) " Como mencionaste tu contrato o algo que puede afectar tus ingresos, vamos a cuidar el dinero que necesitas guardar." else "")
    } else if (correccion != null && cambios.isNotEmpty() && ultimo != null) {
        partes += "Listo, corregí ese dato: ahora es **${cop(valorDe(estado, ultimo)!!)}**."
    } else if (RE_SEGUIR.containsMatchIn(norm)) {
        partes += "Dale, sigamos."
    } else if (cambios.isEmpty() && compromiso == null && !pidioAyuda && !reconocido) {
        partes += NO_ENTENDI.getValue(anterior.pendiente ?: CampoDeuda.DEUDA)
        noEntendio = true
    }
    if (fuente.isNotEmpty()) partes += fuente.trimJs()
    val confirmaciones = listOf(
        if (CampoDeuda.DEUDA in cambios && CampoDeuda.DEUDA !in explicados) "Anotado: debes **${cop(estado.deuda!!)}**." else "",
        if (CampoDeuda.AHORROS in cambios && CampoDeuda.AHORROS !in explicados) "Perfecto, cuentas con **${cop(estado.ahorros!!)}**." else "",
    ).filter { it.isNotEmpty() }.joinToString(" ")
    if (confirmaciones.isNotEmpty() && correccion == null) partes += confirmaciones
    partes += when (pendiente) {
        CampoDeuda.DEUDA -> preguntaDeuda(registradas)
        CampoDeuda.AHORROS -> PREGUNTA_AHORROS
        CampoDeuda.RESERVA -> preguntaReserva(estado, opciones, pidioAyuda).let { (pregunta, conSugerencia) ->
            estado = conSugerencia
            pregunta
        }
    }
    if (anterior == null) partes += "Si en algún momento prefieres dejarlo, escribe «cancelar»."
    return ResultadoDeuda(estado, partes.joinToString("\n\n"), sugerenciasDelPaso(pendiente, estado, registradas), noEntendio)
}
