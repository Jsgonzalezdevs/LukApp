package app.lukapp.dominio

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.put
import java.text.Normalizer
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min

/*
 * Origen: `src/lib/bloquesAsesor.ts` (lo que usa el cliente) y las piezas de
 * `RespuestaAsesor.tsx` y `AsesorView.tsx` que son reglas y no dibujo.
 *
 * Las cifras de las tarjetas las pone el servidor desde el expediente real; aquí
 * solo se revalida lo que llega, porque el mismo mensaje vuelve de la base de
 * datos y podría venir de una versión vieja o estar dañado.
 */

const val FORMATO_BLOQUES_ASESOR = "luki-bloques-v1"
const val MAX_BLOQUES_ASESOR = 3
const val MAX_SEGUIMIENTOS_ASESOR = 3
const val MAX_SALDOS_ASESOR = 12

enum class SeccionAccionAsesor(val clave: String) { INICIO("inicio"), DINERO("dinero"), MES("mes") }
enum class TonoAsesor(val clave: String) { BIEN("bien"), ATENTO("atento"), NEUTRAL("neutral") }

data class ItemCategoriaAsesor(val nombre: String, val valorCop: Long)
data class MesTendenciaAsesor(val mes: String, val etiqueta: String, val ingresosCop: Long, val gastosCop: Long, val balanceCop: Long)

/** [ahorro] son las cajitas: plata propia, pero apartada. */
data class SaldoCuentaAsesor(val nombre: String, val ahorro: Boolean, val saldoCop: Long)

sealed interface BloqueAsesor {
    data class Cifras(val periodo: String, val ingresosCop: Long, val gastosCop: Long, val balanceCop: Long) : BloqueAsesor
    data class SaldosCuentas(val totalCop: Long, val items: List<SaldoCuentaAsesor>) : BloqueAsesor
    data class BarrasCategorias(val periodo: String, val items: List<ItemCategoriaAsesor>) : BloqueAsesor
    data class Tendencia(val items: List<MesTendenciaAsesor>) : BloqueAsesor
    data class Alerta(val tono: TonoAsesor, val titulo: String, val detalle: String) : BloqueAsesor
    data class Accion(val etiqueta: String, val seccion: SeccionAccionAsesor) : BloqueAsesor
}

/**
 * Lo que Luki propone y la persona revisa antes de guardar. La categoría viaja por
 * NOMBRE («Salud»): la app la traduce a su clave con [convertirPropuestaSugerida].
 */
sealed interface PropuestaSugeridaAsesor {
    data class Presupuesto(val categoria: String, val montoCop: Long) : PropuestaSugeridaAsesor
    data class Meta(val nombre: String, val objetivoCop: Long, val fechaObjetivo: String?) : PropuestaSugeridaAsesor
}

/** Lo que Luki notó sin que se lo preguntaran. Sale del expediente con reglas fijas, no del modelo. */
data class HallazgoAsesor(
    val id: String, val tono: TonoAsesor, val titulo: String, val detalle: String,
    val pregunta: String? = null, val propuesta: PropuestaSugeridaAsesor? = null,
)

data class RespuestaVisualAsesor(
    val texto: String,
    val bloques: List<BloqueAsesor> = emptyList(),
    val seguimientos: List<String> = emptyList(),
    val hallazgo: HallazgoAsesor? = null,
)

// ---------------------------------------------------------------- validación ---

private fun JsonElement?.objeto(): JsonObject? = this as? JsonObject

private fun cadena(valor: JsonElement?, maximo: Int): String {
    val p = valor as? JsonPrimitive ?: return ""
    if (!p.isString) return ""
    return p.content.replace(Regex("\\s+"), " ").trim().take(maximo)
}

/** Solo números de verdad: un "300000" en texto no cuenta, igual que en la web. */
private fun entero(valor: JsonElement?): Long? {
    val p = valor as? JsonPrimitive ?: return null
    if (p.isString) return null
    val d = p.doubleOrNull ?: return null
    return if (d.isFinite()) Math.round(d) else null
}

private val REGEX_MES = Regex("""^\d{4}-(0[1-9]|1[0-2])$""")

private fun tono(valor: JsonElement?): TonoAsesor =
    TonoAsesor.entries.firstOrNull { it.clave == (valor as? JsonPrimitive)?.takeIf { p -> p.isString }?.content } ?: TonoAsesor.NEUTRAL

private fun seccion(valor: JsonElement?): SeccionAccionAsesor? =
    SeccionAccionAsesor.entries.firstOrNull { it.clave == (valor as? JsonPrimitive)?.takeIf { p -> p.isString }?.content }

private fun tipo(o: JsonObject): String? = (o["tipo"] as? JsonPrimitive)?.takeIf { it.isString }?.content

private fun validarItemsCategoria(valor: JsonElement?): List<ItemCategoriaAsesor>? {
    val lista = valor as? JsonArray ?: return null
    val items = lista.mapNotNull { it.objeto() }
        .map { ItemCategoriaAsesor(cadena(it["nombre"], 60), entero(it["valorCop"]) ?: -1) }
        .filter { it.nombre.isNotEmpty() && it.valorCop >= 0 }
        .take(6)
    return items.ifEmpty { null }
}

/** Origen: `validarBloque`. Lo que no encaja se descarta sin romper la respuesta. */
fun validarBloque(valor: JsonElement?): BloqueAsesor? {
    val o = valor.objeto() ?: return null
    return when (tipo(o)) {
        "cifras" -> {
            val ingresos = entero(o["ingresosCop"]) ?: return null
            val gastos = entero(o["gastosCop"]) ?: return null
            val balance = entero(o["balanceCop"]) ?: return null
            BloqueAsesor.Cifras(cadena(o["periodo"], 40), ingresos, gastos, balance)
        }
        "saldos_cuentas" -> {
            val total = entero(o["totalCop"]) ?: return null
            val items = (o["items"] as? JsonArray)?.mapNotNull { it.objeto() }.orEmpty().mapNotNull {
                val nombre = cadena(it["nombre"], 60)
                val saldo = entero(it["saldoCop"])
                if (nombre.isEmpty() || saldo == null) null else SaldoCuentaAsesor(nombre, cadena(it["grupo"], 10) == "ahorro", saldo)
            }.take(MAX_SALDOS_ASESOR)
            if (items.isNotEmpty()) BloqueAsesor.SaldosCuentas(total, items) else null
        }
        "barras_categorias" -> validarItemsCategoria(o["items"])?.let { BloqueAsesor.BarrasCategorias(cadena(o["periodo"], 40), it) }
        "tendencia" -> {
            val lista = o["items"] as? JsonArray ?: return null
            val items = lista.mapNotNull { it.objeto() }.map {
                MesTendenciaAsesor(cadena(it["mes"], 7), cadena(it["etiqueta"], 20), entero(it["ingresosCop"]) ?: 0, entero(it["gastosCop"]) ?: 0, entero(it["balanceCop"]) ?: 0)
            }.filter { it.mes.isNotEmpty() && it.etiqueta.isNotEmpty() }.take(12)
            if (items.size >= 2) BloqueAsesor.Tendencia(items) else null
        }
        "alerta" -> {
            val titulo = cadena(o["titulo"], 80)
            val detalle = cadena(o["detalle"], 240)
            if (titulo.isNotEmpty() && detalle.isNotEmpty()) BloqueAsesor.Alerta(tono(o["tono"]), titulo, detalle) else null
        }
        "accion" -> {
            val etiqueta = cadena(o["etiqueta"], 40)
            val s = seccion(o["seccion"])
            if (etiqueta.isNotEmpty() && s != null) BloqueAsesor.Accion(etiqueta, s) else null
        }
        else -> null
    }
}

fun validarBloques(valor: JsonElement?): List<BloqueAsesor> =
    (valor as? JsonArray)?.mapNotNull(::validarBloque)?.take(MAX_BLOQUES_ASESOR).orEmpty()

// Nombres de la trastienda que la persona nunca ve en la app.
private val DETALLE_INTERNO = Regex(
    """\b(supabase|groq|netlify|vercel|postgres(?:ql)?|sql|server\.ts|servidor(?:es)?|backend|base de datos|bases de datos|api|endpoint|migraci[oó]n(?:es)?|service_role|openai|gpt[\w.-]*|llama|qwen|deepseek|gemini|anthropic|typescript|javascript|react|repositorio|c[oó]digo fuente)\b""",
    RegexOption.IGNORE_CASE,
)

/** Minúsculas y sin tildes: «¿Cómo vas?» y «como vas» son la misma pregunta. */
fun normalizarPreguntaAsesor(texto: String): String =
    Normalizer.normalize(texto, Normalizer.Form.NFD).replace(Regex("[\\u0300-\\u036f]"), "").lowercase(java.util.Locale.forLanguageTag("es-CO"))

private fun claveSeguimiento(texto: String) = normalizarPreguntaAsesor(texto).replace(Regex("[^a-z0-9ñ ]"), "").trim()

/**
 * Origen: `validarSeguimientos`. Se pintan como botones que envían su texto tal cual:
 * por eso se recortan, se quitan los repetidos y nunca pasan de tres.
 */
fun validarSeguimientos(valor: JsonElement?, excluir: List<String> = emptyList()): List<String> {
    val lista = valor as? JsonArray ?: return emptyList()
    val vistos = excluir.map(::claveSeguimiento).toMutableSet()
    val resultado = mutableListOf<String>()
    for (item in lista) {
        val texto = cadena(item, 80).replace(Regex("""^[-•*\d.)\s]+"""), "")
        if (texto.length < 4 || DETALLE_INTERNO.containsMatchIn(texto)) continue
        val llave = claveSeguimiento(texto)
        if (llave.isEmpty() || !vistos.add(llave)) continue
        resultado += texto
        if (resultado.size >= MAX_SEGUIMIENTOS_ASESOR) break
    }
    return resultado
}

// Un tope o una meta por encima de esto es casi seguro un error de lectura.
private const val MAXIMO_PROPUESTA_COP = 10_000_000_000L
private val REGEX_FECHA = Regex("""^\d{4}-\d{2}-\d{2}$""")

/** Origen: `validarPropuestaSugerida`. */
fun validarPropuestaSugerida(valor: JsonElement?): PropuestaSugeridaAsesor? {
    val o = valor.objeto() ?: return null
    return when (tipo(o)) {
        "presupuesto" -> {
            val categoria = cadena(o["categoria"], 60)
            val monto = entero(o["montoCop"])
            if (categoria.isNotEmpty() && monto != null && monto in 1..MAXIMO_PROPUESTA_COP) PropuestaSugeridaAsesor.Presupuesto(categoria, monto) else null
        }
        "meta" -> {
            val nombre = cadena(o["nombre"], 60)
            val objetivo = entero(o["objetivoCop"])
            val fecha = (o["fechaObjetivo"] as? JsonPrimitive)?.takeIf { it.isString && REGEX_FECHA.matches(it.content) }?.content
            if (nombre.isNotEmpty() && objetivo != null && objetivo in 1..MAXIMO_PROPUESTA_COP) PropuestaSugeridaAsesor.Meta(nombre, objetivo, fecha) else null
        }
        else -> null
    }
}

/** Origen: `validarHallazgo`. */
fun validarHallazgo(valor: JsonElement?): HallazgoAsesor? {
    val o = valor.objeto() ?: return null
    val id = cadena(o["id"], 120)
    val titulo = cadena(o["titulo"], 90)
    val detalle = cadena(o["detalle"], 260)
    if (id.isEmpty() || titulo.isEmpty() || detalle.isEmpty()) return null
    return HallazgoAsesor(id, tono(o["tono"]), titulo, detalle, cadena(o["pregunta"], 80).ifEmpty { null }, validarPropuestaSugerida(o["propuesta"]))
}

fun validarHallazgos(valor: JsonElement?, maximo: Int = 3): List<HallazgoAsesor> =
    (valor as? JsonArray)?.mapNotNull(::validarHallazgo)?.take(maximo).orEmpty()

// --------------------------------------------------------- guardar y releer ---

private fun aJson(b: BloqueAsesor): JsonObject = buildJsonObject {
    when (b) {
        is BloqueAsesor.Cifras -> { put("tipo", "cifras"); put("periodo", b.periodo); put("ingresosCop", b.ingresosCop); put("gastosCop", b.gastosCop); put("balanceCop", b.balanceCop) }
        is BloqueAsesor.SaldosCuentas -> {
            put("tipo", "saldos_cuentas"); put("totalCop", b.totalCop)
            put("items", buildJsonArray { b.items.forEach { add(buildJsonObject { put("nombre", it.nombre); put("grupo", if (it.ahorro) "ahorro" else "cuenta"); put("saldoCop", it.saldoCop) }) } })
        }
        is BloqueAsesor.BarrasCategorias -> {
            put("tipo", "barras_categorias"); put("periodo", b.periodo)
            put("items", buildJsonArray { b.items.forEach { add(buildJsonObject { put("nombre", it.nombre); put("valorCop", it.valorCop) }) } })
        }
        is BloqueAsesor.Tendencia -> {
            put("tipo", "tendencia")
            put("items", buildJsonArray {
                b.items.forEach { add(buildJsonObject { put("mes", it.mes); put("ingresosCop", it.ingresosCop); put("gastosCop", it.gastosCop); put("balanceCop", it.balanceCop); put("etiqueta", it.etiqueta) }) }
            })
        }
        is BloqueAsesor.Alerta -> { put("tipo", "alerta"); put("tono", b.tono.clave); put("titulo", b.titulo); put("detalle", b.detalle) }
        is BloqueAsesor.Accion -> { put("tipo", "accion"); put("etiqueta", b.etiqueta); put("seccion", b.seccion.clave) }
    }
}

private fun aJson(p: PropuestaSugeridaAsesor): JsonObject = buildJsonObject {
    when (p) {
        is PropuestaSugeridaAsesor.Presupuesto -> { put("tipo", "presupuesto"); put("categoria", p.categoria); put("montoCop", p.montoCop) }
        is PropuestaSugeridaAsesor.Meta -> { put("tipo", "meta"); put("nombre", p.nombre); put("objetivoCop", p.objetivoCop); put("fechaObjetivo", p.fechaObjetivo?.let { JsonPrimitive(it) } ?: JsonNull) }
    }
}

private fun aJson(h: HallazgoAsesor): JsonObject = buildJsonObject {
    put("id", h.id); put("tono", h.tono.clave); put("titulo", h.titulo); put("detalle", h.detalle)
    h.pregunta?.let { put("pregunta", it) }
    h.propuesta?.let { put("propuesta", aJson(it)) }
}

/**
 * Origen: `serializarRespuestaVisual`. Se guarda como texto del mensaje para que el
 * historial y el SuperAdmin conserven la vista; sin nada visual queda el texto plano.
 */
fun serializarRespuestaVisual(r: RespuestaVisualAsesor): String {
    if (r.bloques.isEmpty() && r.seguimientos.isEmpty() && r.hallazgo == null) return r.texto
    return buildJsonObject {
        put("formato", FORMATO_BLOQUES_ASESOR)
        put("texto", r.texto)
        put("bloques", JsonArray(r.bloques.map(::aJson)))
        if (r.seguimientos.isNotEmpty()) put("seguimientos", JsonArray(r.seguimientos.map { JsonPrimitive(it) }))
        r.hallazgo?.let { put("hallazgo", aJson(it)) }
    }.toString()
}

/** Origen: `leerRespuestaVisual`. null si es un mensaje de texto normal. */
fun leerRespuestaVisual(texto: String): RespuestaVisualAsesor? {
    if (!texto.trimStart().startsWith("{")) return null
    val o = runCatching { Json.parseToJsonElement(texto) }.getOrNull() as? JsonObject ?: return null
    if ((o["formato"] as? JsonPrimitive)?.content != FORMATO_BLOQUES_ASESOR) return null
    val t = (o["texto"] as? JsonPrimitive)?.takeIf { it.isString }?.content ?: return null
    return RespuestaVisualAsesor(t, validarBloques(o["bloques"]), validarSeguimientos(o["seguimientos"]), validarHallazgo(o["hallazgo"]))
}

// ------------------------------------------------------ reglas de la pantalla ---

/**
 * Origen: `PIDE_ANALISIS_IA` (v11.13.3). Preguntas de análisis: la IA las responde
 * con cifras reales y gráficas, así que no se contestan con el motor local salvo
 * que la IA falle.
 */
private val PIDE_ANALISIS_IA = Regex("""\b(resumen|como voy|como me ves|como ves|finanzas|gastando mucho|analisis|analiza|balance)\b""")

fun pideAnalisisIA(texto: String): Boolean = PIDE_ANALISIS_IA.containsMatchIn(normalizarPreguntaAsesor(texto))

/**
 * La pregunta de un hallazgo va siempre a la IA: el servidor la reconoce y devuelve
 * su propuesta lista. Un atajo local la contestaría sin ella.
 */
fun esPreguntaDeHallazgo(texto: String, hallazgos: List<HallazgoAsesor?>): Boolean =
    hallazgos.any { it?.pregunta != null && it.pregunta == texto }

/** Origen: `PASOS_PENSANDO`. Cambiar de paso hace visible que está trabajando de verdad. */
val PASOS_PENSANDO = listOf(
    "Leyendo tu pregunta…",
    "Revisando tus movimientos…",
    "Comparando con tus meses anteriores…",
    "Buscando lo que te conviene saber…",
    "Preparando tu respuesta…",
)
const val MS_POR_PASO_PENSANDO = 1_800L

/**
 * Origen: `convertirPropuesta`. La IA nombra la categoría como la ve la persona; la
 * app guarda los topes por clave. Sin una categoría que coincida, la propuesta se
 * descarta: un tope sobre una categoría inexistente no sirve.
 */
fun convertirPropuestaSugerida(sugerida: PropuestaSugeridaAsesor?, catalogo: Catalogo): PropuestaAsesor? = when (sugerida) {
    null -> null
    is PropuestaSugeridaAsesor.Meta -> PropuestaAsesor.Meta(sugerida.nombre, sugerida.objetivoCop, sugerida.fechaObjetivo)
    is PropuestaSugeridaAsesor.Presupuesto -> {
        val buscada = normalizarPreguntaAsesor(sugerida.categoria).trim()
        catalogo.lista.firstOrNull { normalizarPreguntaAsesor(it.nombre).trim() == buscada || normalizarPreguntaAsesor(it.clave).trim() == buscada }
            ?.let { PropuestaAsesor.Presupuesto(it.clave, sugerida.montoCop) }
    }
}

/** Origen: `etiquetaPropuesta`. */
fun etiquetaPropuesta(p: PropuestaSugeridaAsesor): String = when (p) {
    is PropuestaSugeridaAsesor.Presupuesto -> "Crear tope de ${formatCop(p.montoCop)}"
    is PropuestaSugeridaAsesor.Meta -> "Crear meta «${p.nombre}»"
}

/** El texto con el que Luki entrega una propuesta pedida desde el resumen inicial. */
fun textoEntregaPropuesta(p: PropuestaAsesor): String = when (p) {
    is PropuestaAsesor.Presupuesto -> "Te dejo este tope listo. Ajusta el monto si quieres y confírmalo. 👇"
    is PropuestaAsesor.Meta -> "Te dejo esta meta lista. Cambia el nombre o el objetivo si quieres y confírmala. 👇"
}

const val AVISO_CATEGORIA_NO_ENCONTRADA = "No encontré esa categoría en tu lista. Puedes crear el tope desde Dinero."

/** Dónde queda lo guardado (v11.17.0): un tope vive en Mes, una meta en Dinero. */
fun textoPropuestaGuardada(p: PropuestaAsesor): String =
    "✅ Guardado. Puedes verlo en ${if (p is PropuestaAsesor.Presupuesto) "Mes → Topes de gasto" else "Dinero → Metas de ahorro"}."

/** Origen: `ETIQUETA_TONO`. */
fun etiquetaTono(t: TonoAsesor): String = when (t) {
    TonoAsesor.ATENTO -> "Ojo con esto"
    TonoAsesor.BIEN -> "Buenas noticias"
    TonoAsesor.NEUTRAL -> "Algo que noté"
}

/** `text-transform: capitalize` de la web: mayúscula al inicio de cada palabra. */
fun capitalizarPalabras(texto: String): String =
    Regex("""(^|\s)(\p{Ll})""").replace(texto) { it.groupValues[1] + it.groupValues[2].uppercase() }

// -------------------------------------------------------- texto progresivo ---

private const val MS_POR_PALABRA = 28L
private const val MS_MAXIMO_ESCRITURA = 1_600.0

/** Como `texto.split(/(\s+)/)`: palabras y espacios alternados, con los vacíos de los extremos. */
fun trozosEscritura(texto: String): List<String> {
    val trozos = mutableListOf<String>()
    var desde = 0
    Regex("\\s+").findAll(texto).forEach { m ->
        trozos += texto.substring(desde, m.range.first)
        trozos += m.value
        desde = m.range.last + 1
    }
    trozos += texto.substring(desde)
    return trozos
}

/** Cuántos trozos se descubren por tic: las respuestas largas no tardan más de ~1,6 s. */
fun pasoEscritura(totalTrozos: Int): Int = max(1, ceil(totalTrozos / (MS_MAXIMO_ESCRITURA / MS_POR_PALABRA)).toInt())

const val MS_TIC_ESCRITURA = MS_POR_PALABRA

/** Lo visible tras `cuantos` trozos. Unas negrillas a medio escribir mostrarían los asteriscos sueltos. */
fun textoParcial(trozos: List<String>, cuantos: Int): String {
    val n = min(cuantos, trozos.size)
    var visible = trozos.subList(0, n).joinToString("")
    if (n < trozos.size && Regex("""\*\*""").findAll(visible).count() % 2 == 1) visible += "**"
    return visible
}

// ---------------------------------------------------------------- markdown ---

data class SegmentoTexto(val texto: String, val negrilla: Boolean = false, val cursiva: Boolean = false, val codigo: Boolean = false)

private val PARTES_MARKDOWN = Regex("""(\*\*\s*.+?\s*\*\*|(?<!\*)\*[^*\n]+\*(?!\*)|`[^`\n]+`)""")
private val VINETA = Regex("""^\s*[-*•]\s+""")

private fun segmentarLinea(linea: String): List<SegmentoTexto> {
    val salida = mutableListOf<SegmentoTexto>()
    var desde = 0
    PARTES_MARKDOWN.findAll(linea).forEach { m ->
        if (m.range.first > desde) salida += SegmentoTexto(linea.substring(desde, m.range.first))
        val p = m.value
        salida += when {
            p.startsWith("**") && p.endsWith("**") && p.length >= 4 -> SegmentoTexto(p.substring(2, p.length - 2).trim(), negrilla = true)
            p.startsWith("`") -> SegmentoTexto(p.substring(1, p.length - 1), codigo = true)
            else -> SegmentoTexto(p.substring(1, p.length - 1), cursiva = true)
        }
        desde = m.range.last + 1
    }
    if (desde < linea.length) salida += SegmentoTexto(linea.substring(desde))
    return salida
}

/**
 * Origen: `TextoMarkdown.tsx`: el Markdown breve del Asesor sin interpretar HTML.
 * Las listas salen con «• » y los párrafos separados por una línea en blanco.
 */
fun segmentosMarkdown(texto: String): List<SegmentoTexto> {
    val salida = mutableListOf<SegmentoTexto>()
    texto.split(Regex("""\n\s*\n""")).forEachIndexed { i, parrafo ->
        if (i > 0) salida += SegmentoTexto("\n\n")
        val lineas = parrafo.split("\n")
        val esLista = lineas.all { VINETA.containsMatchIn(it) }
        lineas.forEachIndexed { j, linea ->
            if (j > 0) salida += SegmentoTexto("\n")
            if (esLista) { salida += SegmentoTexto("• "); salida += segmentarLinea(linea.replace(VINETA, "")) }
            else salida += segmentarLinea(linea)
        }
    }
    return salida.filter { it.texto.isNotEmpty() }
}
