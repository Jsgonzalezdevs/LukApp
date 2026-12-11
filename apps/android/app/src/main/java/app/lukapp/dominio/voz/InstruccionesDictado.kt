package app.lukapp.dominio.voz

import app.lukapp.dominio.CategoriaPersonal

/*
 * LAS ÓRDENES DENTRO DE UN DICTADO.
 * Origen: src/features/lukapp/lib/instruccionesDictado.ts
 *
 * «Me gasté 50 mil en comida para el perro y porfa anótalo en la categoría de
 * mascotas y necesito que lo coloques como gasto en Nequi» trae un movimiento y
 * tres órdenes. Esto las encuentra antes de que el intérprete adivine nada: lo
 * que la persona pidió gana, sus palabras salen de la descripción, y si pidió
 * algo que no existe se le dice en la confirmación.
 *
 * Traducción línea a línea del TS: ParidadWebTest compara ambos con la salida
 * real de la web.
 */

data class InstruccionesDictadas(
    /** La categoría que la persona pidió. Gana sobre cualquier adivinanza. */
    val categoria: String? = null,
    /** La cuenta o tarjeta que pidió. */
    val cuentaId: String? = null,
    /** «como gasto», «registra un ingreso»… ('gasto' | 'ingreso') */
    val tipo: String? = null,
    /** «descripción concentrado para Luna»: el texto tal cual lo dictó. */
    val descripcion: String? = null,
    /** «no en salud», «en vez de comida»: categorías que NO quiere. */
    val vetadas: List<String> = emptyList(),
    /** Pidió una categoría que no existe: el texto que dijo, para avisarle. */
    val categoriaNoEncontrada: String? = null,
    /** Pidió una cuenta que no existe: el texto que dijo, para avisarle. */
    val cuentaNoEncontrada: String? = null,
    /** «anótalos», «todo en mercado»: la orden vale para todos los movimientos dictados. */
    val paraTodos: Boolean = false,
    /** «el primero en comida y el segundo en transporte»: órdenes para OTRO movimiento (0 el primero, -1 el último). */
    val dirigidas: List<OrdenDirigida> = emptyList(),
)

data class OrdenDirigida(val indice: Int, val instrucciones: InstruccionesDictadas)

data class LecturaInstrucciones(
    val instrucciones: InstruccionesDictadas,
    /** Los índices de token que son parte de una orden y no del movimiento. */
    val indices: List<Int>,
)

/** Si el dictado trajo al menos una orden. */
fun hayInstrucciones(i: InstruccionesDictadas): Boolean =
    i.categoria != null || i.cuentaId != null || i.tipo != null || i.descripcion != null ||
        i.vetadas.isNotEmpty() || i.categoriaNoEncontrada != null || i.cuentaNoEncontrada != null ||
        i.dirigidas.isNotEmpty()

/* ───────────────────────── vocabulario ───────────────────────── */

private fun formasAr(raiz: String, raizSubjuntivo: String, conFormaSuelta: Boolean): List<String> {
    val conPronombre = listOf(
        "alo", "ala", "alos", "alas", "ame", "amelo", "amela", "amelos", "amelas",
        "arlo", "arla", "arlos", "arlas", "armelo",
    ).map { raiz + it }
    val subjuntivo = listOf("elo", "ela", "elos", "elas", "emelo", "es").map { raizSubjuntivo + it }
    val sueltas = if (conFormaSuelta) listOf(raiz + "a", raiz + "ar", raiz + "as", raizSubjuntivo + "e") else emptyList()
    return conPronombre + subjuntivo + sueltas
}

/** «anótalo en mascotas», «ponlo en Nequi», «que lo coloques como gasto». */
private val VERBOS_ORDEN: Set<String> = LinkedHashSet<String>().apply {
    addAll(formasAr("anot", "anot", true))
    addAll(formasAr("apunt", "apunt", true))
    addAll(formasAr("registr", "registr", true))
    addAll(formasAr("guard", "guard", true))
    addAll(formasAr("coloc", "coloqu", true))
    addAll(formasAr("agreg", "agregu", true))
    addAll(formasAr("clasific", "clasifiqu", true))
    addAll(formasAr("categoriz", "categoric", true))
    addAll(formasAr("carg", "cargu", false))
    addAll(formasAr("dej", "dej", false))
    addAll(formasAr("asign", "asign", false))
    addAll(formasAr("archiv", "archiv", false))
    addAll(formasAr("cambi", "cambi", false))
    addAll(formasAr("sum", "sum", false))
    addAll(formasAr("mand", "mand", false))
    addAll(formasAr("marc", "marqu", false))
    addAll(formasAr("ech", "ech", false))
    addAll(formasAr("ingres", "ingres", false))
    addAll(listOf("incluyelo", "incluyela", "incluyelos", "incluirlo", "incluirla", "incluyas"))
    addAll(
        listOf(
            "pasalo", "pasala", "pasalos", "pasalas", "pasamelo", "pasarlo", "pasarla",
            "pon", "ponlo", "ponla", "ponlos", "ponlas", "ponmelo", "ponmela", "ponmelos",
            "poner", "ponerlo", "ponerla", "ponerlos", "ponerlas", "ponermelo",
            "pones", "pongas", "ponga", "pongalo", "pongala", "pongalos", "pongamelo",
            "metelo", "metela", "metelos", "metelas", "metemelo", "meterlo", "meterla",
            "metas", "metes", "metalo", "metala",
        ),
    )
}

/** Órdenes que solo pueden apuntar a una cuenta: «sácalo de Nequi». */
private val VERBOS_CUENTA: Set<String> = linkedSetOf(
    "sacalo", "sacala", "sacalos", "sacamelo", "sacamela", "sacarlo", "sacarla", "saquelo", "saquela",
    "salga", "salgan", "sale", "salio", "salieron",
    "descuentalo", "descuentala", "descuentamelo", "descuenta", "descontalo", "descontarlo", "descuente",
    "debitalo", "debitala", "debita", "debitarlo",
    "cobralo", "cobrala", "cobramelo", "cobrarlo", "cobrela",
    "restalo", "restala", "quitalo", "quitala",
    "pagado", "pagada", "pagados", "pagadas", "pagalo", "pagala", "pagarlo", "pagarla",
    "usa", "use", "usando", "usalo", "utiliza", "utilizando",
)

/** Verbos que abren una descripción dictada: «ponle de nombre…». */
private val VERBOS_NOMBRE: Set<String> = linkedSetOf(
    "ponle", "ponerle", "pongale", "ponele", "colocale", "escribele", "escribe", "titulalo", "nombralo",
    "llamalo", "llamala",
)
private val VERBOS_NOMBRE_CON_ANUNCIO: Set<String> = linkedSetOf(
    "ponle", "ponerle", "pongale", "ponele", "colocale", "escribele", "escribe",
)

private val CLASE_DESCRIPCION: Set<String> = linkedSetOf("descripcion", "titulo", "nombre")
private val CLASE_CATEGORIA: Set<String> = linkedSetOf("categoria", "categorias", "rubro", "seccion", "grupo")
private val CLASE_CUENTA: Set<String> = linkedSetOf("cuenta", "tarjeta", "billetera", "bolsillo", "banco")
/** «con plata de Nequi», «con lo de Bancolombia»: solo valen si nombran una cuenta. */
private val PLATA_DE: Set<String> = linkedSetOf("plata", "dinero", "saldo", "lo")

private val PREPOSICIONES_ORDEN: Set<String> = linkedSetOf(
    "en", "a", "al", "como", "bajo", "para", "de", "del", "desde", "con", "hacia", "por", "sobre",
)
private val DETERMINANTES: Set<String> = linkedSetOf("la", "el", "los", "las", "mi", "mis", "un", "una", "tu")

private val RELLENO_ANTES: Set<String> = linkedSetOf(
    "y", "e", "pero", "porfa", "porfavor", "plis", "please", "xfa", "favor", "por", "necesito", "quiero",
    "que", "me", "lo", "la", "los", "las", "le", "se", "tambien", "ademas", "entonces", "pues", "bueno",
    "oye", "mira", "puedes", "podrias", "puede", "podria", "haces", "hazme", "haz", "el", "de", "ahora",
    "igual", "mejor", "ayudame", "ayudas", "si", "ok", "vale", "eso", "esto", "todo", "todos", "ambos", "ya",
)
private val RELLENO_DESPUES: Set<String> = linkedSetOf(
    "porfa", "porfavor", "plis", "please", "xfa", "gracias", "ok", "listo", "vale", "si",
)
private val CONECTORES_ORDEN: Set<String> = linkedSetOf(
    "y", "e", "pero", "tambien", "ademas", "mejor", "porfa", "porfavor", "plis", "lo", "la", "me", "que",
    "ponlo", "ponla",
)
private val PRONOMBRES: Set<String> = linkedSetOf("lo", "la", "los", "las", "me", "melo", "mela", "se", "te")
private val PALABRAS_TODOS: Set<String> = linkedSetOf("todo", "todos", "todas", "ambos", "ambas")
/** «los dos en trabajo», «las tres de Nequi». */
private val CUANTOS_TODOS: Set<String> = linkedSetOf("dos", "tres", "cuatro", "cinco")
/** «el primero», «la segunda», «el último»: a qué movimiento va una orden. */
private val ORDINALES: Map<String, Int> = linkedMapOf(
    "primero" to 0, "primera" to 0, "primer" to 0,
    "segundo" to 1, "segunda" to 1,
    "tercero" to 2, "tercera" to 2, "tercer" to 2,
    "cuarto" to 3, "cuarta" to 3,
    "quinto" to 4, "quinta" to 4,
    "ultimo" to -1, "ultima" to -1,
)
private val ANUNCIAN_DESTINO: Set<String> = linkedSetOf("en", "a", "al", "como")
private val TRAS_ORDINAL: Set<String> = linkedSetOf("gasto", "movimiento", "uno", "una", "compra", "pago", "ingreso")
/** Verbos sin «que» que, con un destino que existe, son orden: «va en trabajo», «es de comida». */
private val VERBOS_COPULA: Set<String> = linkedSetOf("va", "van", "es", "son", "era", "queda", "quedan", "entra", "iria")
/** Sin verbo de orden, «en casa» es casi siempre un lugar. */
private val NO_SUELTAS: Set<String> = linkedSetOf("casa", "estudio", "otro", "otros", "varios", "ingreso", "transferencia", "ahorro")
/** Palabras que no dicen qué se compró. */
private val SIN_CONTENIDO: Set<String> = linkedSetOf(
    "gaste", "gastamos", "gasto", "gastaste", "pague", "pagamos", "compre", "compramos", "costo", "salio",
    "meti", "invert", "inverti", "hoy", "ayer", "anoche", "antier", "anteayer", "manana", "pesos", "peso",
    "lucas", "luca", "barras", "cop", "plata", "lunes", "martes", "miercoles", "jueves", "viernes",
    "sabado", "domingo", "semana", "pasada", "pasado", "mes", "unos", "unas", "algo", "como",
)
/** Lo que puede seguir a una orden sin verbo para darla por terminada. */
private val CIERRES: Set<String> = linkedSetOf(
    "y", "e", "pero", "porfa", "porfavor", "plis", "please", "xfa", "gracias", "no", "ni", "que",
    "mejor", "ok", "listo", "vale",
)
private val ANTES_DE_CUENTA: Set<String> = linkedSetOf("de", "del", "con", "desde", "por", "en", "a")
private val ANTES_DEL_TEXTO: Set<String> = linkedSetOf("de", "que", "diga", "pon", "ponle", "coloca", "escribe", "sea", "es")
private val PALABRAS_TIPO: Map<String, String> = linkedMapOf(
    "gasto" to "gasto", "gastos" to "gasto", "egreso" to "gasto", "egresos" to "gasto",
    "ingreso" to "ingreso", "ingresos" to "ingreso",
)
private val ANTES_DE_TIPO: Set<String> = linkedSetOf("como", "es", "nuevo", "tipo", "un", "una", "otro")
private val VERBOS_NEGABLES: Set<String> = linkedSetOf("es", "sea", "va", "vaya", "era", "fue", "quiero")
private val CORTES_SUELTO: Set<String> = linkedSetOf("y", "e", "pero", "que", "no", "con", "como", "porfa", "porfavor", "por")
private val POR_FAVOR_FINAL: Set<String> = linkedSetOf("porfa", "porfavor", "plis", "please", "xfa", "gracias", "favor", "por")
private val ANUNCIO_DESCRIPCION: Set<String> = linkedSetOf("con", "y", "de", "como")
private val TRAS_VERBO_NOMBRE: Set<String> = linkedSetOf("de", "como", "el", "la", "por", "que", "se")
private val VERBOS_QUE: Set<String> = linkedSetOf("quede", "vaya", "quedar", "vayan", "queden")

/** Los nombres con que la gente llama a las categorías de fábrica. */
private val CATEGORIAS_FABRICA: List<Pair<String, String>> = listOf(
    "mercado" to "mercado", "supermercado" to "mercado", "viveres" to "mercado",
    "comida" to "comida", "alimentacion" to "comida", "alimentos" to "comida", "restaurantes" to "comida",
    "transporte" to "transporte", "movilidad" to "transporte",
    "servicios" to "servicios", "servicios publicos" to "servicios", "suscripciones" to "servicios",
    "salud" to "salud", "medicina" to "salud", "medicamentos" to "salud",
    "hogar" to "hogar", "casa" to "hogar",
    "entretenimiento" to "entretenimiento", "ocio" to "entretenimiento", "diversion" to "entretenimiento",
    "ropa" to "ropa", "vestuario" to "ropa",
    "educacion" to "educacion", "estudio" to "educacion", "estudios" to "educacion",
    "transferencia" to "transferencia",
    "ahorro" to "ahorro",
    "ingreso" to "ingreso",
    "otros" to "otros", "otro" to "otros", "varios" to "otros",
)

/* ───────────────────────── lectura ───────────────────────── */

private data class Nombre(val seq: List<String>, val id: String)

private val RE_ESPACIOS_ORDEN = js("""\s+""")
private val RE_BORDE_INICIO_ORDEN = js("""^[^\p{L}\p{N}$]+""", "u")
private val RE_BORDE_FIN_ORDEN = js("""[^\p{L}\p{N}]+$""", "u")
private val RE_PAUSA_FINAL = js("""[,.;:!?…]$""", "u")

private fun palabras(texto: String): List<String> =
    texto.split(RE_ESPACIOS_ORDEN).map(::normalizeWord).filter { it.isNotEmpty() }

/** Más largo primero; a igual largo, el orden de la lista (sortedByDescending es estable). */
private fun porLargo(nombres: List<Nombre>): List<Nombre> = nombres.sortedByDescending { it.seq.size }

/** Singular y plural se dan por iguales: «mascota» es «Mascotas». */
private fun mismaPalabra(t: String, s: String): Boolean =
    t == s || t + "s" == s || s + "s" == t || t + "es" == s || s + "es" == t

/** Por cada token, si después de él hay una pausa escrita (coma, punto…). Mismo recorrido que `tokenize`. */
fun pausasDeTokens(texto: String): List<Boolean> {
    val pausas = mutableListOf<Boolean>()
    for (pieza in texto.split(RE_ESPACIOS_ORDEN)) {
        if (pieza.isEmpty()) continue
        var limpia = pieza.reemplazarPrimero(RE_BORDE_INICIO_ORDEN, "").reemplazarPrimero(RE_BORDE_FIN_ORDEN, "")
        if (limpia.isEmpty() && pieza.contains('$')) limpia = "$"
        if (limpia.isEmpty()) continue
        val cuantos = normalizeNumericToken(normalizeWord(limpia)).count { it.isNotEmpty() }
        val final = RE_PAUSA_FINAL.containsMatchIn(pieza)
        for (k in 0 until cuantos) pausas.add(final && k == cuantos - 1)
    }
    return pausas
}

/** El borrador mutable que las piezas van llenando. */
private class Borrador {
    var categoria: String? = null
    var cuentaId: String? = null
    var tipo: String? = null
    var descripcion: String? = null
    val vetadas = mutableListOf<String>()
    var categoriaNoEncontrada: String? = null
    var cuentaNoEncontrada: String? = null
    var paraTodos = false
    val dirigidas = mutableListOf<OrdenDirigida>()

    fun aInstrucciones() = InstruccionesDictadas(
        categoria, cuentaId, tipo, descripcion, vetadas.toList(), categoriaNoEncontrada, cuentaNoEncontrada, paraTodos,
        dirigidas.toList(),
    )
}

private class Lectura(val fin: Int, val aplicar: (Borrador) -> Unit)

private class Contexto(
    val tokens: List<Token>,
    val pausas: List<Boolean>,
    val esMonto: List<Boolean>,
    val usados: BooleanArray,
    val categorias: List<Nombre>,
    /** Las mismas, sin las que son sobre todo un lugar («casa»). */
    val categoriasSueltas: List<Nombre>,
    val cuentas: List<Nombre>,
) {
    fun dentro(k: Int) = k >= 0 && k < tokens.size
    fun libre(k: Int) = dentro(k) && !usados[k] && !esMonto[k]
    fun norm(k: Int) = if (dentro(k)) tokens[k].norm else ""
    fun esCifra(k: Int) = dentro(k) && esMonto[k]
    fun hayPausa(k: Int) = dentro(k) && pausas[k]
}

private data class Hallado(val id: String, val fin: Int)

private fun nombreEn(c: Contexto, k: Int, lista: List<Nombre>): Hallado? {
    for (nombre in lista) {
        val n = nombre.seq.size
        var calza = true
        for (m in 0 until n) {
            if (!c.libre(k + m) || !mismaPalabra(c.tokens[k + m].norm, nombre.seq[m])) {
                calza = false
                break
            }
            if (m < n - 1 && c.hayPausa(k + m)) {
                calza = false
                break
            }
        }
        if (calza) return Hallado(nombre.id, k + n)
    }
    return null
}

private data class Suelto(val texto: String, val fin: Int)

private fun textoSuelto(c: Contexto, k: Int): Suelto? {
    val partes = mutableListOf<String>()
    var m = k
    while (m < c.tokens.size && partes.size < 3 && c.libre(m) && c.tokens[m].norm !in CORTES_SUELTO) {
        partes.add(c.tokens[m].raw)
        m += 1
        if (c.hayPausa(m - 1)) break
    }
    return if (partes.isNotEmpty()) Suelto(partes.joinToString(" "), m) else null
}

private fun esEntidadFinanciera(t: String): Boolean =
    (MERCHANTS[t] == "transferencia" || PAYMENT_METHODS[t] == "billetera_digital" ||
        PAYMENT_METHODS[t] == "transferencia_bancaria") &&
        t != "transferencia" && t != "transferi"

private fun leerDestino(c: Contexto, j: Int, modo: String, fuerte: Boolean, exigirClase: Boolean): Lectura? {
    var k = j
    var conPreposicion = false
    if (c.libre(k) && c.norm(k) == "dentro" && c.norm(k + 1) == "de") {
        k += 2
        conPreposicion = true
    } else if (c.libre(k) && c.norm(k) in PREPOSICIONES_ORDEN && !c.hayPausa(k)) {
        k += 1
        conPreposicion = true
    }
    if (c.libre(k) && c.norm(k) in DETERMINANTES && !c.hayPausa(k)) k += 1

    // «con plata de Nequi», «con lo de Bancolombia».
    if (c.libre(k) && c.norm(k) in PLATA_DE && (c.norm(k + 1) == "de" || c.norm(k + 1) == "del") && !c.hayPausa(k)) {
        var m = k + 2
        if (c.libre(m) && c.norm(m) in DETERMINANTES) m += 1
        val cuenta = nombreEn(c, m, c.cuentas) ?: return null
        return Lectura(cuenta.fin) { it.cuentaId = cuenta.id }
    }

    if (!exigirClase) {
        val cat = if (modo == "general") nombreEn(c, k, c.categorias) else null
        if (cat != null) return Lectura(cat.fin) { it.categoria = cat.id }
        val cuenta = nombreEn(c, k, c.cuentas)
        if (cuenta != null) return Lectura(cuenta.fin) { it.cuentaId = cuenta.id }
    }

    var clase: String? = null
    if (c.libre(k) && c.norm(k) in CLASE_CATEGORIA && modo == "general") {
        clase = "categoria"
    } else if (c.libre(k) && c.norm(k) in CLASE_CUENTA) {
        val cuentaDirecta = nombreEn(c, k, c.cuentas)
        if (cuentaDirecta != null) return Lectura(cuentaDirecta.fin) { it.cuentaId = cuentaDirecta.id }
        clase = "cuenta"
    }
    if (clase == null && exigirClase) return null
    if (clase != null) {
        k += 1
        if (c.libre(k) && (c.norm(k) == "de" || c.norm(k) == "del") && !c.hayPausa(k - 1)) k += 1
        else if (c.libre(k) && c.norm(k) == "llamada") k += 1
        if (c.libre(k) && c.norm(k) in DETERMINANTES) k += 1
    }

    if (clase == "categoria") {
        val cat = nombreEn(c, k, c.categorias)
        if (cat != null) return Lectura(cat.fin) { it.categoria = cat.id }
        val suelto = textoSuelto(c, k) ?: return null
        return Lectura(suelto.fin) { it.categoriaNoEncontrada = suelto.texto }
    }
    if (clase == "cuenta") {
        val cuenta = nombreEn(c, k, c.cuentas)
        if (cuenta != null) return Lectura(cuenta.fin) { it.cuentaId = cuenta.id }
        if (!fuerte || !c.libre(k) || !esEntidadFinanciera(c.norm(k))) return null
        val t = c.tokens[k].raw
        return Lectura(k + 1) { it.cuentaNoEncontrada = t }
    }

    if (!fuerte || !conPreposicion || !c.libre(k)) return null
    if (esEntidadFinanciera(c.norm(k))) {
        val t = c.tokens[k].raw
        return Lectura(k + 1) { it.cuentaNoEncontrada = t }
    }
    if (modo == "cuenta") return null
    val suelto = textoSuelto(c, k) ?: return null
    return Lectura(suelto.fin) { it.categoriaNoEncontrada = suelto.texto }
}

private fun leerTipo(c: Contexto, j: Int, exigirEntrada: Boolean): Lectura? {
    var k = j
    var entrada = false
    while (c.libre(k) && c.norm(k) in ANTES_DE_TIPO && k - j < 2) {
        k += 1
        entrada = true
    }
    if (exigirEntrada && !entrada) return null
    if (!c.libre(k)) return null
    val tipo = PALABRAS_TIPO[c.norm(k)] ?: return null
    k += 1
    if (c.libre(k) && (c.norm(k) == "de" || c.norm(k) == "por") && c.esCifra(k + 1)) k += 1
    return Lectura(k) { it.tipo = tipo }
}

private fun leerVeto(c: Contexto, j: Int): Lectura? {
    var k = j
    if (c.libre(k) && c.norm(k) == "en" && (c.norm(k + 1) == "vez" || c.norm(k + 1) == "lugar") && c.norm(k + 2) == "de") {
        k += 3
    } else if (c.libre(k) && c.norm(k) == "no" && !c.hayPausa(k)) {
        k += 1
        while (c.libre(k) && c.norm(k) in PRONOMBRES) k += 1
        if (c.libre(k) && (c.norm(k) in VERBOS_ORDEN || c.norm(k) in VERBOS_NEGABLES)) k += 1
    } else {
        return null
    }
    if (c.libre(k) && c.norm(k) in PREPOSICIONES_ORDEN) k += 1
    if (c.libre(k) && c.norm(k) in DETERMINANTES) k += 1
    if (c.libre(k) && c.norm(k) in CLASE_CATEGORIA) {
        k += 1
        if (c.libre(k) && c.norm(k) == "de") k += 1
    }
    val cat = nombreEn(c, k, c.categorias) ?: return null
    return Lectura(cat.fin) { b ->
        if (cat.id !in b.vetadas) b.vetadas.add(cat.id)
        if (b.categoria == cat.id) b.categoria = null
    }
}

private fun empiezaOrden(c: Contexto, k: Int): Boolean {
    val t = c.norm(k)
    return t in VERBOS_ORDEN || t in VERBOS_CUENTA || t in VERBOS_NOMBRE || t in CLASE_CATEGORIA ||
        (t == "como" && PALABRAS_TIPO[c.norm(k + 1)] != null)
}

private fun leerTextoDictado(c: Contexto, k: Int): Lectura? {
    val partes = mutableListOf<Int>()
    var m = k
    while (m < c.tokens.size && partes.size < 12 && c.libre(m)) {
        if (partes.isNotEmpty() && empiezaOrden(c, m)) break
        val t = c.norm(m)
        if (partes.isNotEmpty() && (t == "y" || t == "e" || t == "pero") &&
            (empiezaOrden(c, m + 1) || c.esCifra(m + 1) || c.norm(m + 1) in CONECTORES_ORDEN)
        ) break
        partes.add(m)
        m += 1
        if (c.hayPausa(m - 1)) break
    }
    while (partes.isNotEmpty() && c.norm(partes.last()) in POR_FAVOR_FINAL) partes.removeAt(partes.size - 1)
    if (partes.isEmpty()) return null
    val descripcion = capitalizarJs(partes.joinToString(" ") { c.tokens[it].raw })
    return Lectura(partes.last() + 1) { it.descripcion = descripcion }
}

private fun leerDescripcion(c: Contexto, j: Int): Lectura? {
    var k = j
    val t = c.norm(k)
    if (t in VERBOS_NOMBRE) {
        k += 1
        while (c.libre(k) && c.norm(k) in TRAS_VERBO_NOMBRE) k += 1
        if (c.libre(k) && c.norm(k) in CLASE_DESCRIPCION) k += 1
        else if (c.libre(k) && (c.norm(k) == "diga" || c.norm(k) == "llame")) k += 1
        else if (t in VERBOS_NOMBRE_CON_ANUNCIO) return null
    } else if (t == "que" && (c.norm(k + 1) == "diga" || (c.norm(k + 1) == "se" && c.norm(k + 2) == "llame"))) {
        k += if (c.norm(k + 1) == "diga") 2 else 3
    } else {
        var p = k
        if (c.libre(p) && c.norm(p) in ANUNCIO_DESCRIPCION) p += 1
        if (c.libre(p) && (c.norm(p) == "la" || c.norm(p) == "el" || c.norm(p) == "su")) p += 1
        if (!c.libre(p) || c.norm(p) !in CLASE_DESCRIPCION) return null
        if (c.norm(p) == "nombre" && p == k) return null
        k = p + 1
    }
    // «y de descripción PON cumple mamá»: el verbo tampoco es parte del texto.
    while (c.libre(k) && c.norm(k) in ANTES_DEL_TEXTO) {
        if (c.hayPausa(k)) break
        k += 1
    }
    return leerTextoDictado(c, k)
}

/** ¿Termina aquí la frase? Para las órdenes sin verbo, que solo valen al final. */
private fun cierraFrase(c: Contexto, k: Int): Boolean =
    k >= c.tokens.size ||
        c.hayPausa(k - 1) ||
        c.usados[k] ||
        (c.libre(k) && (c.norm(k) in CIERRES || empiezaOrden(c, k) || c.norm(k) in VERBOS_CUENTA)) ||
        (c.libre(k) && c.norm(k) == "por" && c.norm(k + 1) == "favor") ||
        (c.libre(k) && c.norm(k) in ANTES_DE_CUENTA &&
            nombreEn(c, if (c.libre(k + 1) && c.norm(k + 1) in DETERMINANTES) k + 2 else k + 1, c.cuentas) != null)

/** ¿Dijo qué compró antes de «en…», en la misma frase? */
private fun hayContenidoAntes(c: Contexto, hasta: Int): Boolean {
    var m = hasta - 1
    while (m >= 0) {
        if (c.hayPausa(m)) return false
        if (c.libre(m)) {
            val t = c.norm(m)
            if (t.length >= 3 && t.none { it in '0'..'9' } && t !in SIN_CONTENIDO && t !in RELLENO_ANTES &&
                t !in PREPOSICIONES_ORDEN && t !in DETERMINANTES
            ) return true
        }
        m -= 1
    }
    return false
}

/** Órdenes sin verbo de orden: «va en trabajo», «esto es de comida», «uber 15 mil en transporte». */
private fun leerSinVerbo(c: Contexto, i: Int): Lectura? {
    val t = c.norm(i)
    if (t in VERBOS_COPULA) {
        var k = i + 1
        val conPreposicion = c.libre(k) && c.norm(k) in PREPOSICIONES_ORDEN
        if (conPreposicion) k += 1
        if (c.libre(k) && c.norm(k) in DETERMINANTES) k += 1
        if (c.libre(k) && c.norm(k) in CLASE_CATEGORIA) {
            k += 1
            if (c.libre(k) && c.norm(k) == "de") k += 1
        }
        val cat = nombreEn(c, k, c.categoriasSueltas)
        if (cat != null && cierraFrase(c, cat.fin)) return Lectura(cat.fin) { it.categoria = cat.id }
        val cuenta = if (conPreposicion) nombreEn(c, k, c.cuentas) else null
        if (cuenta != null && cierraFrase(c, cuenta.fin)) return Lectura(cuenta.fin) { it.cuentaId = cuenta.id }
        return null
    }
    if ((t == "en" || t == "a") && !c.hayPausa(i)) {
        val cat = nombreEn(c, i + 1, c.categoriasSueltas)
        if (cat != null && cierraFrase(c, cat.fin) && hayContenidoAntes(c, i)) return Lectura(cat.fin) { it.categoria = cat.id }
    }
    return null
}

private fun leerPieza(c: Contexto, k: Int, modo: String, fuerte: Boolean): Lectura? =
    leerDescripcion(c, k) ?: leerTipo(c, k, false) ?: leerVeto(c, k) ?: leerDestino(c, k, modo, fuerte, false)

/**
 * Lee las órdenes del dictado. No toca los tokens: devuelve qué índices son
 * parte de una orden para que el intérprete los saque del movimiento.
 */
fun leerInstrucciones(
    tokens: List<Token>,
    texto: String,
    cuentas: List<CuentaConocida>,
    categorias: List<CategoriaPersonal>,
    esMonto: List<Boolean>,
): LecturaInstrucciones {
    val pausasLeidas = pausasDeTokens(texto)
    val pausas = tokens.indices.map { pausasLeidas.getOrElse(it) { false } }

    val nombresCuenta = mutableListOf<Nombre>()
    for (cuenta in cuentas) {
        val seq = palabras(cuenta.nombre)
        if (seq.isEmpty()) continue
        nombresCuenta.add(Nombre(seq, cuenta.id))
        if (seq.size > 1 && seq[0] in CLASE_CUENTA) {
            val resto = if (seq[1] == "de") seq.drop(2) else seq.drop(1)
            if (resto.isNotEmpty()) nombresCuenta.add(Nombre(resto, cuenta.id))
        }
    }
    val nombresCategoria = frasesDeCategorias(categorias).map { Nombre(it.seq, it.id) } +
        CATEGORIAS_FABRICA.map { (nombre, id) -> Nombre(palabras(nombre), id) }

    val c = Contexto(
        tokens = tokens,
        pausas = pausas,
        esMonto = esMonto,
        usados = BooleanArray(tokens.size),
        categorias = porLargo(nombresCategoria),
        categoriasSueltas = porLargo(nombresCategoria.filter { !(it.seq.size == 1 && it.seq[0] in NO_SUELTAS) }),
        cuentas = porLargo(nombresCuenta),
    )
    val b = Borrador()

    fun marcar(desde: Int, hasta: Int) {
        for (m in desde until hasta) c.usados[m] = true
    }

    fun rellenoAntes(inicio: Int): Int {
        var s = inicio
        while (s > 0 && c.libre(s - 1) && !c.hayPausa(s - 1) && c.norm(s - 1) in RELLENO_ANTES) s -= 1
        return s
    }

    fun rellenoDespues(fin: Int): Int {
        var e = fin
        while (e < tokens.size && !c.hayPausa(e - 1) && c.libre(e)) {
            val t = c.norm(e)
            if (t in RELLENO_DESPUES) e += 1
            else if (t == "por" && c.norm(e + 1) == "favor") e += 2
            else break
        }
        return e
    }

    fun continuar(desde: Int, modo: String, fuertePrimera: Boolean, destino: Borrador = b): Int {
        var fin = desde
        var fuerte = fuertePrimera
        while (true) {
            var k = fin
            while (c.libre(k) && c.norm(k) in CONECTORES_ORDEN) k += 1
            var corrige = false
            if (c.libre(k) && c.norm(k) == "no" && c.hayPausa(k)) {
                k += 1
                corrige = true
                while (c.libre(k) && c.norm(k) in CONECTORES_ORDEN) k += 1
            }
            val anterior = destino.categoria
            val pieza = leerPieza(c, k, modo, fuerte && !corrige) ?: return fin
            pieza.aplicar(destino)
            if (corrige && anterior != null && destino.categoria != anterior && anterior !in destino.vetadas) {
                destino.vetadas.add(anterior)
            }
            marcar(fin, pieza.fin)
            fin = pieza.fin
            fuerte = false
        }
    }

    fun tocaATodos(desde: Int, hasta: Int) {
        for (m in desde until hasta) {
            val t = c.norm(m)
            if (t in PALABRAS_TODOS || (t in CUANTOS_TODOS && (c.norm(m - 1) == "los" || c.norm(m - 1) == "las"))) {
                b.paraTodos = true
            }
            if ((t in VERBOS_ORDEN || t in VERBOS_CUENTA) && (t.endsWith("los") || t.endsWith("las"))) b.paraTodos = true
        }
    }

    var i = 0
    while (i < tokens.size) {
        if (!c.libre(i)) {
            i += 1
            continue
        }
        val t = c.norm(i)
        var inicio = i
        var fin: Int

        val ordinal = if ((t == "el" || t == "la") && !c.hayPausa(i)) ORDINALES[c.norm(i + 1)] else null
        val descripcion = if (ordinal == null) leerDescripcion(c, i) else null
        if (ordinal != null) {
            // «el primero en comida», «la segunda sácala de Nequi», «el último va en trabajo».
            var k = i + 2
            if (c.libre(k) && c.norm(k) in TRAS_ORDINAL) k += 1
            while (c.libre(k) && c.norm(k) in PRONOMBRES) k += 1
            var modo = "general"
            var conVerbo = false
            if (c.libre(k) && (c.norm(k) in VERBOS_ORDEN || c.norm(k) in VERBOS_COPULA)) {
                conVerbo = c.norm(k) in VERBOS_ORDEN
                k += 1
            } else if (c.libre(k) && c.norm(k) in VERBOS_CUENTA) {
                modo = "cuenta"
                conVerbo = true
                k += 1
            }
            // «el último en viajes» es una orden aunque Viajes no exista; «el primero DE diciembre» es una fecha.
            // Solo después de los movimientos (o sola, en su propia parte): «el primero en llegar se llevó 20 mil» no es orden.
            val cifraAntes = (0 until i).any { esMonto[it] }
            val sinCifras = esMonto.none { it }
            val anunciaDestino = c.norm(k) in ANUNCIAN_DESTINO && (cifraAntes || sinCifras)
            val sub = Borrador()
            fin = continuar(k, modo, conVerbo || anunciaDestino, sub)
            val leidas = sub.aInstrucciones()
            if (fin == k || !hayInstrucciones(leidas)) {
                i += 1
                continue
            }
            marcar(i, fin)
            b.dirigidas.add(OrdenDirigida(ordinal, leidas))
        } else if (descripcion != null) {
            descripcion.aplicar(b)
            fin = descripcion.fin
            marcar(i, fin)
        } else if ((t == "los" || t == "las") && c.norm(i + 1) in CUANTOS_TODOS && !c.hayPausa(i + 1) &&
            (c.norm(i + 2) in PREPOSICIONES_ORDEN || c.norm(i + 2) in VERBOS_ORDEN || c.norm(i + 2) in VERBOS_CUENTA)
        ) {
            // «los dos en trabajo», «las tres sácalas de Nequi».
            var k = i + 2
            var modo = "general"
            if (c.norm(k) in VERBOS_ORDEN) k += 1
            else if (c.norm(k) in VERBOS_CUENTA) {
                modo = "cuenta"
                k += 1
            }
            fin = continuar(k, modo, false)
            if (fin == k) {
                i += 1
                continue
            }
            marcar(i, fin)
            b.paraTodos = true
        } else if (t in VERBOS_ORDEN || (t in PALABRAS_TODOS && c.norm(i + 1) in PREPOSICIONES_ORDEN)) {
            marcar(i, i + 1)
            fin = continuar(i + 1, "general", t in VERBOS_ORDEN)
            if (fin == i + 1 && t in PALABRAS_TODOS) {
                c.usados[i] = false
                i += 1
                continue
            }
        } else if (t in VERBOS_QUE && i > 0 && c.norm(i - 1) == "que") {
            val pieza = leerDestino(c, i + 1, "general", true, false)
            if (pieza == null) {
                i += 1
                continue
            }
            pieza.aplicar(b)
            marcar(i, pieza.fin)
            fin = continuar(pieza.fin, "general", false)
        } else if (t in VERBOS_CUENTA || (t == "pague" && i > 0 && c.norm(i - 1) in PRONOMBRES)) {
            val pieza = leerDestino(c, i + 1, "cuenta", true, false)
            if (pieza == null) {
                i += 1
                continue
            }
            pieza.aplicar(b)
            marcar(i, pieza.fin)
            fin = continuar(pieza.fin, "general", false)
        } else {
            val veto = leerVeto(c, i)
            val pieza = leerTipo(c, i, true) ?: veto ?: leerDestino(c, i, "general", false, true) ?: leerSinVerbo(c, i)
            if (pieza == null) {
                i += 1
                continue
            }
            pieza.aplicar(b)
            marcar(i, pieza.fin)
            // «uber, transporte no comida»: la categoría dicha sola justo antes del «no».
            if (veto != null && pieza === veto) {
                for (nombre in c.categoriasSueltas) {
                    val desde = i - nombre.seq.size
                    if (desde < 0 || c.hayPausa(i - 1) || (desde > 0 && !c.hayPausa(desde - 1))) continue
                    if (nombreEn(c, desde, listOf(nombre))?.fin != i) continue
                    if (nombre.id in b.vetadas) continue
                    b.categoria = nombre.id
                    marcar(desde, i)
                    inicio = desde
                    break
                }
            }
            fin = continuar(pieza.fin, "general", false)
        }

        inicio = rellenoAntes(inicio)
        val finConCortesia = rellenoDespues(fin)
        marcar(inicio, finConCortesia)
        tocaATodos(inicio, finConCortesia)
        i = finConCortesia
    }

    val pedida = b.categoria
    if (pedida != null && pedida in b.vetadas) b.vetadas.removeAll { it == pedida }

    val indices = c.usados.indices.filter { c.usados[it] }
    return LecturaInstrucciones(b.aInstrucciones(), indices)
}

/** Junta las órdenes de un movimiento con las que heredó de otra parte del dictado. Lo propio gana. */
fun combinarInstrucciones(propias: InstruccionesDictadas, heredadas: InstruccionesDictadas?): InstruccionesDictadas {
    if (heredadas == null) return propias
    // Una orden propia pero general («todo en trabajo») cede ante una dirigida a este movimiento.
    val ceden = propias.paraTodos && !heredadas.paraTodos
    val a = if (ceden) heredadas else propias
    val b = if (ceden) propias else heredadas
    return InstruccionesDictadas(
        categoria = a.categoria ?: b.categoria,
        cuentaId = a.cuentaId ?: b.cuentaId,
        tipo = a.tipo ?: b.tipo,
        descripcion = propias.descripcion,
        vetadas = a.vetadas + b.vetadas.filter { it !in a.vetadas },
        categoriaNoEncontrada = a.categoriaNoEncontrada ?: if (a.categoria != null) null else b.categoriaNoEncontrada,
        cuentaNoEncontrada = a.cuentaNoEncontrada ?: if (a.cuentaId != null) null else b.cuentaNoEncontrada,
        paraTodos = propias.paraTodos || heredadas.paraTodos,
        dirigidas = propias.dirigidas,
    )
}

/* ───────────────────────── lo que la confirmación cuenta ───────────────────────── */

data class LineaIndicacion(
    /** 'hecho': se siguió la orden. 'aviso': pidió algo que no se pudo cumplir. */
    val tipo: String,
    val texto: String,
)

/** `resumirInstrucciones` de la web: se calcula con lo que hay EN PANTALLA. */
fun resumirInstrucciones(
    instrucciones: InstruccionesDictadas?,
    kind: String,
    category: String,
    cuentaId: String?,
    description: String,
    nombreCategoria: (String) -> String,
    nombreCuenta: (String) -> String?,
    /** "lista": varios movimientos a la vez, donde no hay selector para corregir. */
    donde: String = "hoja",
): List<LineaIndicacion> {
    if (instrucciones == null) return emptyList()
    val lineas = mutableListOf<LineaIndicacion>()
    if (instrucciones.categoria != null && category == instrucciones.categoria) {
        lineas.add(LineaIndicacion("hecho", "Categoría ${nombreCategoria(instrucciones.categoria)}, como pediste"))
    }
    val vetadas = instrucciones.vetadas.filter { it != category }
    if (vetadas.isNotEmpty()) {
        lineas.add(LineaIndicacion("hecho", "No quedó en ${vetadas.joinToString(" ni en ") { nombreCategoria(it) }}"))
    }
    if (instrucciones.cuentaId != null && cuentaId == instrucciones.cuentaId) {
        nombreCuenta(instrucciones.cuentaId)?.let { lineas.add(LineaIndicacion("hecho", "Cuenta $it, como pediste")) }
    }
    if (instrucciones.tipo != null && kind == instrucciones.tipo) {
        lineas.add(LineaIndicacion("hecho", "Anotado como ${instrucciones.tipo}"))
    }
    if (instrucciones.descripcion != null && description == instrucciones.descripcion) {
        lineas.add(LineaIndicacion("hecho", "Descripción tal como la dictaste"))
    }
    // En la lista la fila ya muestra categoría y cuenta: basta con una línea corta.
    if (donde == "lista" && lineas.isNotEmpty()) {
        val partes = mutableListOf<String>()
        if (instrucciones.categoria != null && category == instrucciones.categoria) partes.add("categoría")
        if (vetadas.isNotEmpty()) partes.add("no en ${vetadas.joinToString(" ni en ") { nombreCategoria(it) }}")
        if (instrucciones.cuentaId != null && cuentaId == instrucciones.cuentaId && nombreCuenta(instrucciones.cuentaId) != null) {
            partes.add("cuenta")
        }
        if (instrucciones.tipo != null && kind == instrucciones.tipo) partes.add("como ${instrucciones.tipo}")
        if (instrucciones.descripcion != null && description == instrucciones.descripcion) partes.add("descripción")
        val unidas = if (partes.size > 1) "${partes.dropLast(1).joinToString(", ")} y ${partes.last()}" else partes[0]
        lineas.clear()
        lineas.add(LineaIndicacion("hecho", "Como pediste: $unidas"))
    }
    if (instrucciones.categoriaNoEncontrada != null) {
        lineas.add(
            LineaIndicacion(
                "aviso",
                if (donde == "hoja") {
                    "No tienes una categoría «${instrucciones.categoriaNoEncontrada}». Elige otra abajo o créala en Ajustes."
                } else {
                    "No tienes una categoría «${instrucciones.categoriaNoEncontrada}»: quedó en ${nombreCategoria(category)}."
                },
            ),
        )
    }
    if (instrucciones.cuentaNoEncontrada != null) {
        lineas.add(
            LineaIndicacion(
                "aviso",
                if (donde == "hoja") {
                    "No encontré la cuenta «${instrucciones.cuentaNoEncontrada}». Elige una abajo si quieres que se mueva un saldo."
                } else {
                    "No encontré la cuenta «${instrucciones.cuentaNoEncontrada}»: no se moverá ningún saldo."
                },
            ),
        )
    }
    return lineas
}
