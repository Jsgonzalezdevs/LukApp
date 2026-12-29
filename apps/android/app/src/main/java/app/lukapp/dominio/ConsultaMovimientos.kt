package app.lukapp.dominio

import app.lukapp.dominio.voz.CATEGORY_KEYWORDS
import kotlin.math.abs

/*
 * Responde con cifras exactas «¿cuánto gasté en Rappi en noviembre?», sin IA.
 * Origen: src/features/lukapp/lib/consultaMovimientos.ts, que también usa el servidor.
 *
 * Es una traducción regla por regla: si cambia una, cambia la otra, o Luki daría una
 * cifra en el celular y otra en la web. Las dos corren la misma batería de preguntas.
 */

data class OpcionConsulta(val id: String, val nombre: String)

data class LibroConsulta(
    val movimientos: List<Transaccion>,
    /** Las de fábrica y las personales; pueden repetir nombre. */
    val categorias: List<OpcionConsulta>,
    val cuentas: List<OpcionConsulta>,
)

/** `etiqueta` se lee después de «gastaste X»: «este mes», «en noviembre». */
data class PeriodoConsulta(val desde: String, val hasta: String, val etiqueta: String, val previo: PeriodoConsulta? = null)

enum class ClaseTema { CATEGORIA, CUENTA, TEXTO }

/** Todas las condiciones se cumplen a la vez: «comida con Nequi». */
data class TemaConsulta(
    val nombre: String,
    val clase: ClaseTema,
    val categorias: List<String>? = null,
    val cuentas: List<String>? = null,
    val palabras: List<String>? = null,
    /** La palabra no aparece en ningún movimiento y se usó su categoría. */
    val enLugarDe: String? = null,
)

data class ConsultaMovimientos(
    val tipo: String,
    val temas: List<TemaConsulta>,
    val rangos: List<PeriodoConsulta>,
    /** Pide algo más que una suma («¿por qué tanto?», «¿cuál fue el más grande?»). */
    val pideAnalisis: Boolean,
)

data class ComparacionConsulta(val etiqueta: String, val totalCop: Long)

data class ResultadoConsulta(
    val tema: TemaConsulta?,
    val rango: PeriodoConsulta,
    val totalCop: Long,
    val cantidad: Int,
    val anterior: ComparacionConsulta?,
    val mayor: Transaccion?,
    /** Solo sin tema: en qué se repartió. */
    val porCategoria: List<Pair<String, Long>>,
    val historicoCop: Long,
    val historicoCantidad: Int,
)

private val NOMBRES_MES = (1..12).map(::mesLargo)
private val NOMBRES_DIA = listOf("lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo")
private val NOMBRES_DIA_ESCRITOS = listOf("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")
private val NUMEROS_ESCRITOS = linkedMapOf(
    "un" to 1, "una" to 1, "dos" to 2, "tres" to 3, "cuatro" to 4, "cinco" to 5, "seis" to 6, "siete" to 7,
    "ocho" to 8, "nueve" to 9, "diez" to 10, "doce" to 12, "quince" to 15, "veinte" to 20, "treinta" to 30,
)
private val P_MES = "(${NOMBRES_MES.joinToString("|")}|setiembre)"
private const val P_ANIO = "(?: (?:de |del )?(?:ano )?(20\\d\\d))?"
private val P_N = "(\\d{1,3}|${NUMEROS_ESCRITOS.keys.joinToString("|")})"
private const val P_PRE = "(?:(?:en|de|del|durante|todo|toda|desde|para|a) )*(?:(?:el|la|los|las) )?"

private const val MAX_TEMAS = 3
private const val MAX_RANGOS = 3
private const val MAX_PALABRAS_TEMA = 3

private val RE_CORTESIA = Regex("""^((oye|luki|hola|ok|listo|gracias) )+""")
private val RE_CUANTO = Regex("""\bcuant[oa]s?\b""")
private val RE_EMPIEZA_CUANTO = Regex("""^cuant[oa]s? """)
private val RE_INTERROGA = Regex("""\b(cuant[oa]s?|cual|cuales|total|dime|muestrame|en que)\b""")
private val RE_INGRESO = Regex("""\b(ingresos?|ingrese|ingresado|ingresaron|gane|ganado|recibi|recibido|me (han )?(pagaron|pagado|entro|entrado|entraron|consignaron|consignado))\b""")
private val RE_GASTO = Regex("""\b(gast\w*|pague|pagado|pagamos|compre|comprado|consumi|consumido|llevo|llevamos|me (cobraron|han cobrado|costo|ha costado|salio)|se me (fue|fueron|va|van|ha ido|han ido)|cuantas veces)\b""")
private val RE_NOMBRA_GASTO = Regex("""\bgast\w*""")
private val RE_LLEVO = Regex("""\bllevo\b""")

/** Saldos, planes y traslados tienen su propia respuesta. */
private val RE_OTRO_ASUNTO = Regex("""\b(tengo|queda|quedan|queria|saldos?|ahorr(ado|ar|e)|metas?|presupuestos?|topes?|deud\w*|debo|puedo|podria|podemos|deberia|voy a|vamos a|si (gasto|pago|compro)|recomiend\w*|conviene|falta|faltan|transferi|transferido|pase|mande|envie|suscripciones|gastos fijos|recurrentes|mil|millon|millones|lucas|palos|barras|no gaste|no pague|no compre)\b""")
private val RE_ANALISIS = Regex("""\b(mas|mayor|mayores|menor|menores|menos|grandes?|caros?|caras?|promedio|diario|diarios|cada|normal|normalmente|mucho|bien|mal|por que|porque|como|cual|tendencia|reducir|bajar|bajarle|recortar|ultim[oa]s?|recientes?|por (dia|semana|mes|categoria|cuenta)|dias?|semanas?)\b""")
/** Condiciones que esta suma no sabe aplicar: las contesta la IA. */
private val RE_CONDICION = Regex("""\b(antes|despues|hasta|sin|excepto|salvo|aparte|fuera de|primer[oa]s?|a partir|manana|tarde|noche)\b""")
private val RE_LO_QUE_VA = Regex(""" (?:en )?lo (?:que va|corrido) (del mes|del ano|de) """)
private val RE_HASTA_AHORA = Regex(""" hasta (?:ahora|hoy|la fecha|el momento)(?= )""")
private val RE_COMPARA = Regex("""\b(compar\w*|frente al?|contra|versus|vs|respecto al?)\b""")
private val RE_SEGUIMIENTO = Regex("""^(y|pero)\b""")
private val RE_CON_PREPOSICION = Regex("""^(y|pero) (en|con|de|por|para|a)\b""")
private val RE_CUENTA_PARECIDA = Regex("""\b(?:con|desde|tarjeta|cuenta)(?: (?:la|el|mi|de|tarjeta|cuenta))* (\w{3,})""")
private val RE_SEPARA_TEMAS = Regex(""" (?:y|e|o) """)
private val RE_ESPACIOS = Regex("""\s+""")
private val RE_SOLO_DIGITOS = Regex("""^\d+$""")
private val RE_BORDES = Regex("""^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$""")
private val RE_MESES_O_ANOS = Regex("""^(mes|meses|anos?)$""")

/** Lo que sobra de una pregunta después de quitar fechas: no nombra nada que buscar. */
private val RELLENO = (
    "a al ante cual cuales cuanto cuanta cuantos cuantas de del desde dime donde el ella en entonces es esa ese eso esta este esto fue fueron ha han he hemos " +
        "hice hacer hoy la las le les lo los luki me mi mis muestrame no nos o oye para pero plata dinero pesos por porfa favor que quiero saber se si sido son su sus " +
        "tanto total totales todo toda todos todas tu tus un una unos unas ver veces y ya yo ido va van vamos favorito hasta ahora momento solo solamente " +
        "gastar gaste gastado gasto gastos gastando gastamos gastaste pague pagado pagamos compre comprado compras consumi consumido llevo llevamos llevas " +
        "ingreso ingresos ingrese ingresado ingresaron gane ganado recibi recibido pagaron entro entrado entraron consignaron consignado cobraron cobrado costo costado salio " +
        "pedi pedido use usado usando registrado registrados registre movimientos movimiento compra comparado comparacion comparando compara comparar frente contra versus vs respecto con"
    ).split(" ").toSet()

private fun dos(valor: Int): String = valor.toString().padStart(2, '0')
private fun finDeMes(mes: String): String = shiftDays("${shiftMonth(mes, 1)}-01", -1)
private fun indiceMes(nombre: String): Int = NOMBRES_MES.indexOf(if (nombre == "setiembre") "septiembre" else nombre) + 1

/** Lunes = 0. El 1970-01-01 fue jueves. */
private fun diaSemana(iso: String): Int = Math.floorMod(daysBetween("1970-01-01", iso) + 3, 7)
private fun nombreDelMes(clave: String): String = mesLargo(clave.substring(5, 7).toInt())
private fun diaYMes(iso: String): String = "${iso.substring(8, 10).toInt()} de ${nombreDelMes(iso)}"
private fun existe(iso: String): Boolean = shiftDays(iso, 0) == iso
private fun MatchResult.grupo(n: Int): String? = groups[n]?.value

private fun rangoMes(mes: String, hoy: String, etiqueta: String? = null): PeriodoConsulta {
    val actual = hoy.take(7)
    val anterior = shiftMonth(mes, -1)
    fun nombre(clave: String) = nombreDelMes(clave) + if (clave.take(4) == actual.take(4)) "" else " de ${clave.take(4)}"
    return PeriodoConsulta(
        desde = "$mes-01",
        hasta = finDeMes(mes),
        etiqueta = etiqueta ?: "en ${nombre(mes)}",
        // Un mes a medias se compara con el mismo tramo del anterior: contra el mes
        // completo siempre parecería que se gastó menos.
        previo = if (mes == actual && hoy < finDeMes(mes)) {
            PeriodoConsulta("$anterior-01", minOf("$anterior-${hoy.substring(8)}", finDeMes(anterior)), "a la misma altura de ${nombre(anterior)}")
        } else {
            PeriodoConsulta("$anterior-01", finDeMes(anterior), "en ${nombre(anterior)}")
        },
    )
}

private fun rangoAnio(anio: Int, hoy: String, etiqueta: String): PeriodoConsulta = PeriodoConsulta(
    "$anio-01-01", "$anio-12-31", etiqueta,
    previo = if (anio == hoy.take(4).toInt()) {
        PeriodoConsulta("${anio - 1}-01-01", shiftDays("${anio - 1}${hoy.substring(4)}", 0), "a la misma altura de ${anio - 1}")
    } else {
        PeriodoConsulta("${anio - 1}-01-01", "${anio - 1}-12-31", "en ${anio - 1}")
    },
)

/** Sin año, un mes que todavía no llega es el del año pasado. */
private fun claveDeMes(nombre: String, anio: String?, hoy: String): String {
    val numero = dos(indiceMes(nombre))
    if (anio != null) return "$anio-$numero"
    val clave = "${hoy.take(4)}-$numero"
    return if (clave > hoy.take(7)) shiftMonth(clave, -12) else clave
}

/** Saca las fechas de la frase y devuelve lo que queda. */
private fun extraerRangos(norm: String, hoy: String): Pair<List<PeriodoConsulta>, String> {
    val rangos = mutableListOf<PeriodoConsulta>()
    val anioActual = hoy.take(4)
    var resto = " $norm "
        .replace(RE_LO_QUE_VA) { m -> when (m.groupValues[1]) { "del mes" -> " este mes "; "del ano" -> " este ano "; else -> " " } }
        .replaceFirst(RE_HASTA_AHORA, " ")
        .replace(Regex(" $P_MES de(?:l| el)? ano (?:pasado|anterior)(?= )")) { m -> " ${m.groupValues[1]} de ${anioActual.toInt() - 1}" }
        .replace(Regex(" $P_MES de este ano(?= )")) { m -> " ${m.groupValues[1]} de $anioActual" }
    fun sacar(patron: String, armar: (MatchResult) -> PeriodoConsulta?) {
        val re = Regex(" $patron(?= )")
        repeat(MAX_RANGOS) {
            val m = re.find(resto) ?: return
            rangos += armar(m) ?: return
            resto = resto.removeRange(m.range)
        }
    }
    val mesActual = hoy.take(7)
    val lunes = shiftDays(hoy, -diaSemana(hoy))
    fun dia(iso: String, etiqueta: String) = PeriodoConsulta(iso, iso, etiqueta)
    fun ultimosDias(dias: Int): PeriodoConsulta {
        val desde = shiftDays(hoy, 1 - dias)
        return PeriodoConsulta(desde, hoy, "en los últimos $dias días", PeriodoConsulta(shiftDays(desde, -dias), shiftDays(desde, -1), "en los $dias días anteriores"))
    }
    fun ultimosMeses(meses: Int) = PeriodoConsulta("${shiftMonth(mesActual, 1 - meses)}-01", finDeMes(mesActual), "en los últimos $meses meses, contando este")

    sacar("(?:en |de |desde )?(?:todo (?:el|mi) historial|el historial|desde siempre|toda la vida|desde que (?:empece|uso la app))") {
        PeriodoConsulta("0000-01-01", "9999-12-31", "en todo tu historial")
    }
    sacar("$P_PRE(\\d{1,2}) (?:al|a|hasta el) (\\d{1,2}) de $P_MES$P_ANIO") { m ->
        val mes = claveDeMes(m.grupo(3)!!, m.grupo(4), hoy)
        val desde = "$mes-${dos(m.grupo(1)!!.toInt())}"
        val hasta = "$mes-${dos(m.grupo(2)!!.toInt())}"
        if (existe(desde) && existe(hasta) && desde <= hasta) PeriodoConsulta(desde, hasta, "del ${m.grupo(1)!!.toInt()} al ${diaYMes(hasta)}") else null
    }
    fun diaDicho(m: MatchResult): String? {
        var iso = "${claveDeMes(m.grupo(2)!!, m.grupo(3), hoy)}-${dos(m.grupo(1)!!.toIntOrNull() ?: 1)}"
        if (m.grupo(3) == null && iso > hoy) iso = "${iso.take(4).toInt() - 1}${iso.substring(4)}"
        return iso.takeIf(::existe)
    }
    fun conAnio(iso: String) = diaYMes(iso) + if (iso.take(4) == anioActual) "" else " de ${iso.take(4)}"
    sacar("desde (?:el )?(?:dia )?(\\d{1,2}|primero) de $P_MES$P_ANIO") { m -> diaDicho(m)?.let { PeriodoConsulta(it, hoy, "desde el ${conAnio(it)}") } }
    sacar("$P_PRE(?:dia )?(\\d{1,2}|primero) de $P_MES$P_ANIO") { m -> diaDicho(m)?.let { dia(it, "el ${conAnio(it)}") } }
    val entreMeses = { m: MatchResult ->
        val hasta = claveDeMes(m.grupo(3)!!, m.grupo(4), hoy)
        var desde = m.grupo(2)?.let { claveDeMes(m.grupo(1)!!, it, hoy) } ?: "${hasta.take(4)}-${dos(indiceMes(m.grupo(1)!!))}"
        if (desde > hasta) desde = shiftMonth(desde, -12)
        PeriodoConsulta("$desde-01", finDeMes(hasta), "de ${nombreDelMes(desde)} a ${nombreDelMes(hasta)} de ${hasta.take(4)}")
    }
    sacar("(?:de |desde )$P_MES$P_ANIO (?:a|hasta) $P_MES$P_ANIO", entreMeses)
    sacar("entre $P_MES$P_ANIO y $P_MES$P_ANIO", entreMeses)
    sacar("desde (?:el mes de )?$P_MES$P_ANIO") { m ->
        val mes = claveDeMes(m.grupo(1)!!, m.grupo(2), hoy)
        PeriodoConsulta("$mes-01", hoy, "desde ${nombreDelMes(mes)}${if (mes.take(4) == anioActual) "" else " de ${mes.take(4)}"}")
    }
    sacar("$P_PRE(?:mes de )?$P_MES$P_ANIO") { m -> rangoMes(claveDeMes(m.grupo(1)!!, m.grupo(2), hoy), hoy) }
    sacar("$P_PRE(?:ultim[oa]s? )$P_N (?:ultim[oa]s )?(dias?|semanas?|mes|meses|anos?)") { m ->
        val n = NUMEROS_ESCRITOS[m.grupo(1)!!] ?: m.grupo(1)!!.toInt()
        val unidad = m.grupo(2)!!
        when {
            n < 1 -> null
            RE_MESES_O_ANOS.matches(unidad) -> ultimosMeses(if (unidad.startsWith("ano")) n * 12 else n)
            else -> ultimosDias(if (unidad.startsWith("semana")) n * 7 else n)
        }
    }
    sacar("${P_PRE}ultim[oa] (semana|mes|ano)") { m ->
        when (m.grupo(1)) { "ano" -> ultimosMeses(12); "semana" -> ultimosDias(7); else -> ultimosDias(30) }
    }
    sacar("${P_PRE}mes antepasado") { rangoMes(shiftMonth(mesActual, -2), hoy) }
    // «este mes y el pasado»: el segundo «mes» se sobreentiende.
    sacar("(?:en )?este mes (?:y|con|contra|vs|versus|frente) (?:al|el) (?:mes )?(?:pasado|anterior)") {
        rangos += rangoMes(mesActual, hoy, "este mes")
        rangoMes(shiftMonth(mesActual, -1), hoy, "el mes pasado")
    }
    sacar("${P_PRE}mes (?:pasado|anterior)") { rangoMes(shiftMonth(mesActual, -1), hoy, "el mes pasado") }
    sacar("$P_PRE(?:este mes|mes actual|mes en curso|presente mes)") { rangoMes(mesActual, hoy, "este mes") }
    sacar("$P_PRE(?:este )?fin de semana( pasado| anterior)?") { m ->
        // Entre semana, «el fin de semana» es el que ya pasó.
        val esteMismo = diaSemana(hoy) >= 5 && m.grupo(1) == null
        val sabado = shiftDays(lunes, if (esteMismo) 5 else -2)
        val domingo = shiftDays(sabado, 1)
        PeriodoConsulta(
            sabado, domingo, "el fin de semana (${diaYMes(sabado)} y ${diaYMes(domingo)})",
            if (esteMismo) null else PeriodoConsulta(shiftDays(sabado, -7), shiftDays(domingo, -7), "el fin de semana anterior"),
        )
    }
    sacar("$P_PRE(?:semana (?:pasada|anterior))") {
        val desde = shiftDays(lunes, -7)
        val hasta = shiftDays(lunes, -1)
        PeriodoConsulta(desde, hasta, "la semana pasada (del ${diaYMes(desde)} al ${diaYMes(hasta)})", PeriodoConsulta(shiftDays(desde, -7), shiftDays(desde, -1), "la semana anterior a esa"))
    }
    sacar("$P_PRE(?:esta semana|semana actual)") {
        PeriodoConsulta(lunes, shiftDays(lunes, 6), "esta semana", PeriodoConsulta(shiftDays(lunes, -7), shiftDays(hoy, -7), "a la misma altura de la semana pasada"))
    }
    fun quincena(mes: String, segunda: Boolean, nombre: String): PeriodoConsulta {
        val desde = if (segunda) "$mes-16" else "$mes-01"
        val hasta = if (segunda) finDeMes(mes) else "$mes-15"
        return PeriodoConsulta(desde, hasta, "$nombre (del ${desde.substring(8).toInt()} al ${diaYMes(hasta)})")
    }
    val enSegunda = hoy.substring(8).toInt() > 15
    sacar("${P_PRE}esta quincena") { quincena(mesActual, enSegunda, "esta quincena") }
    sacar("$P_PRE(?:quincena (?:pasada|anterior)|ultima quincena)") { quincena(if (enSegunda) mesActual else shiftMonth(mesActual, -1), !enSegunda, "la quincena pasada") }
    sacar("$P_PRE(?:este ano|ano actual|lo que va del ano|en lo que va del ano)") { rangoAnio(anioActual.toInt(), hoy, "este año") }
    sacar("${P_PRE}ano (?:pasado|anterior)") { rangoAnio(anioActual.toInt() - 1, hoy, "el año pasado") }
    sacar("$P_PRE(?:ano )?(20\\d\\d)") { m -> rangoAnio(m.grupo(1)!!.toInt(), hoy, "en ${m.grupo(1)}") }
    // «del mes» y «el 15» van al final: son lo que queda cuando no dijeron nada más preciso.
    sacar("(?:en el|del|al) mes") { rangoMes(mesActual, hoy, "este mes") }
    sacar("(?:en el|del|al) ano") { rangoAnio(anioActual.toInt(), hoy, "este año") }
    sacar("(?:del|el)(?: dia)? (\\d{1,2})") { m ->
        val numero = m.grupo(1)!!.toInt()
        val iso = "$mesActual-${dos(numero)}".takeIf { it <= hoy } ?: "${shiftMonth(mesActual, -1)}-${dos(numero)}"
        if (numero > 0 && existe(iso)) dia(iso, "el ${diaYMes(iso)}") else null
    }
    sacar("(?:en |de |el |dia )*(?:antier|anteayer|antes de ayer)") { dia(shiftDays(hoy, -2), "antier") }
    sacar("(?:en |de |el |dia )*ayer") { dia(shiftDays(hoy, -1), "ayer") }
    sacar("(?:en |de |el |dia )*hoy") { dia(hoy, "hoy") }
    sacar("(?:en |de |del )?(?:el |este )(?:dia )?(${NOMBRES_DIA.joinToString("|")})(?: pasado)?") { m ->
        val indice = NOMBRES_DIA.indexOf(m.grupo(1))
        val atras = Math.floorMod(diaSemana(hoy) - indice, 7).let { if (it == 0) 7 else it }
        val iso = shiftDays(hoy, -atras)
        dia(iso, "el ${NOMBRES_DIA_ESCRITOS[indice]} ${diaYMes(iso)}")
    }

    return rangos.sortedBy { it.desde }.takeLast(MAX_RANGOS) to resto.replace(RE_ESPACIOS, " ").trim()
}

/** «taxi» y «taxis», «bar» y «bares». */
private fun mismaPalabra(a: String, b: String): Boolean = a == b || a == "${b}s" || b == "${a}s" || a == "${b}es" || b == "${a}es"

private fun buscarSecuencia(palabras: List<String>, nombre: List<String>): Int {
    if (nombre.isEmpty()) return -1
    for (i in 0..palabras.size - nombre.size) {
        if (nombre.indices.all { mismaPalabra(palabras[i + it], nombre[it]) }) return i
    }
    return -1
}

private fun palabrasDe(texto: String): List<String> = normalizarNombre(texto).split(" ").filter { it.isNotEmpty() }

private fun contieneTexto(descripcion: String, palabras: List<String>): Boolean {
    val partes = palabrasDe(descripcion)
    // Los extractos pegan nombres: «MERCADOPAGO» también es «mercado pago».
    val pegado = palabras.joinToString("")
    if (palabras.size > 1 && partes.any { it.startsWith(pegado) }) return true
    return palabras.all { palabra -> partes.any { mismaPalabra(it, palabra) || (palabra.length >= 4 && it.startsWith(palabra)) } }
}

/** El nombre como lo escribió la persona, con sus tildes y la inicial en mayúscula. */
private fun comoLoEscribio(original: String, palabras: List<String>): String {
    val escritas = original.split(RE_ESPACIOS).map { it.replace(RE_BORDES, "") }
    return palabras.joinToString(" ") { palabra -> escritas.find { normalizarNombre(it) == palabra } ?: palabra }
        .replaceFirstChar { it.uppercase() }
}

private fun categoriaDePalabra(palabra: String): String? =
    CATEGORY_KEYWORDS[palabra] ?: CATEGORY_KEYWORDS[palabra.removeSuffix("s")] ?: CATEGORY_KEYWORDS[palabra.removeSuffix("es")]

private sealed interface Lectura {
    data object Nada : Lectura
    data object Dudoso : Lectura
    data class Hallado(val tema: TemaConsulta) : Lectura
}

/** Un pedazo de la pregunta («comida con nequi») convertido en condiciones. */
private fun interpretarTema(trozo: String, original: String, libro: LibroConsulta): Lectura {
    var palabras = trozo.split(" ").filter { it.isNotEmpty() }
    val nombres = mutableListOf<String>()

    fun quitarNombre(candidatos: List<OpcionConsulta>): Pair<String, List<String>>? {
        // Primero el nombre más largo: «Mercado Pago» antes que «Mercado».
        for (candidato in candidatos.sortedByDescending { palabrasDe(it.nombre).size }) {
            val partes = palabrasDe(candidato.nombre)
            val en = buscarSecuencia(palabras, partes)
            if (en < 0) continue
            palabras = palabras.take(en) + palabras.drop(en + partes.size)
            return candidato.nombre to candidatos.filter { palabrasDe(it.nombre) == partes }.map { it.id }
        }
        return null
    }

    // Una cuenta «Mercado Pago» gana sobre la categoría «Mercado» por ser más larga.
    val cuentaLarga = quitarNombre(libro.cuentas.filter { palabrasDe(it.nombre).size > 1 })
    // «Mercado Pago» es un comercio aunque «Mercado» sea una categoría.
    val seguidas = palabras.filter { it !in RELLENO }
    val esComercio = seguidas.size in 2..MAX_PALABRAS_TEMA && buscarSecuencia(palabras, seguidas) >= 0 &&
        libro.movimientos.any { contieneTexto(it.description, seguidas) }
    val categoria = if (esComercio) null else quitarNombre(libro.categorias)
    var cuenta = cuentaLarga ?: quitarNombre(libro.cuentas)
    if (cuenta == null) {
        // «con la Visa» cuando la tarjeta se llama «Visa Bancolombia».
        RE_CUENTA_PARECIDA.find(palabras.joinToString(" "))?.groupValues?.get(1)?.let { nombrada ->
            val parecidas = libro.cuentas.filter { nombrada in palabrasDe(it.nombre) }
            if (parecidas.isNotEmpty()) {
                cuenta = (parecidas.singleOrNull()?.nombre ?: comoLoEscribio(original, listOf(nombrada))) to parecidas.map { it.id }
                palabras = palabras.filter { it != nombrada }
            }
        }
    }
    var tema = TemaConsulta("", ClaseTema.TEXTO)
    if (categoria != null) {
        tema = tema.copy(categorias = categoria.second, clase = ClaseTema.CATEGORIA)
        nombres += categoria.first
    }
    val libres = palabras.filter {
        it !in RELLENO && !(categoria != null && it == "categoria") && !(cuenta != null && (it == "tarjeta" || it == "cuenta"))
    }
    if (libres.size > MAX_PALABRAS_TEMA) return Lectura.Dudoso
    // Un número suelto es un monto o algo que no se entendió, nunca un comercio.
    if (libres.any { RE_SOLO_DIGITOS.matches(it) }) return Lectura.Dudoso
    if (libres.isNotEmpty()) {
        val aparece = libro.movimientos.any { contieneTexto(it.description, libres) }
        val deFabrica = if (!aparece && categoria == null && libres.size == 1) categoriaDePalabra(libres[0]) else null
        val propia = deFabrica?.takeIf { it != "ingreso" }?.let { id -> libro.categorias.find { it.id == id } }
        if (propia != null) {
            tema = tema.copy(categorias = listOf(propia.id), clase = ClaseTema.CATEGORIA, enLugarDe = comoLoEscribio(original, libres).lowercase())
            nombres += propia.nombre
        } else {
            tema = tema.copy(palabras = libres)
            nombres += comoLoEscribio(original, libres)
        }
    }
    cuenta?.let { (nombre, ids) ->
        tema = tema.copy(cuentas = ids, clase = if (nombres.isEmpty()) ClaseTema.CUENTA else tema.clase)
        nombres += nombre
    }
    if (nombres.isEmpty()) return Lectura.Nada
    return Lectura.Hallado(tema.copy(nombre = nombres.joinToString(" con ")))
}

/**
 * Origen: `interpretarConsulta`. Qué está preguntando, o `null` si no es una pregunta por
 * sumas de movimientos. `anterior` es la consulta de la que esto puede ser seguimiento.
 */
fun interpretarConsulta(pregunta: String, libro: LibroConsulta, hoy: String, anterior: ConsultaMovimientos? = null): ConsultaMovimientos? {
    val norm = normalizarNombre(pregunta).replace(RE_CORTESIA, "")
    if (norm.isEmpty() || RE_OTRO_ASUNTO.containsMatchIn(norm)) return null
    // Dos preguntas en una: se contestan por separado.
    if (RE_CUANTO.findAll(norm).count() > 1) return null

    val esIngreso = RE_INGRESO.containsMatchIn(norm)
    val esGasto = RE_GASTO.containsMatchIn(norm.replaceFirst(RE_INGRESO, " "))
    val nombraGasto = RE_NOMBRA_GASTO.containsMatchIn(norm)
    if (esIngreso && nombraGasto) return null
    val completa = (esIngreso || esGasto) && (RE_INTERROGA.containsMatchIn(norm) || pregunta.contains("?")) && !RE_SEGUIMIENTO.containsMatchIn(norm)
    if (!completa && (anterior == null || !(RE_SEGUIMIENTO.containsMatchIn(norm) || RE_EMPIEZA_CUANTO.containsMatchIn(norm)))) return null

    val (dichos, resto) = extraerRangos(norm, hoy)
    val pideAnalisis = RE_ANALISIS.containsMatchIn(resto)
    val condicionAparte = RE_CONDICION.containsMatchIn(resto)
    if (!completa && (pideAnalisis || condicionAparte)) return null

    val temas = mutableListOf<TemaConsulta>()
    var dudoso = false
    val limpio = resto.replace(RE_ANALISIS, " ").replace(RE_CONDICION, " ").replace(RE_ESPACIOS, " ").trim()
    // El nombre entero va primero: una categoría puede llamarse «Agua y luz».
    val entero = libro.categorias.any { normalizarNombre(it.nombre).contains(" y ") && buscarSecuencia(limpio.split(" "), palabrasDe(it.nombre)) >= 0 }
    for (trozo in if (entero) listOf(limpio) else limpio.split(RE_SEPARA_TEMAS)) {
        when (val lectura = interpretarTema(trozo, pregunta, libro)) {
            Lectura.Dudoso -> dudoso = true
            Lectura.Nada -> Unit
            is Lectura.Hallado -> temas += lectura.tema
        }
    }
    // «¿cuánto llevo en Nequi?» pregunta por el saldo, no por lo gastado.
    if (completa && RE_LLEVO.containsMatchIn(norm) && !nombraGasto && temas.any { it.clase == ClaseTema.CUENTA }) return null

    var rangos = dichos
    if (RE_COMPARA.containsMatchIn(norm) && rangos.size == 1 && rangos[0].desde.take(7) != hoy.take(7)) {
        rangos = rangos + rangoMes(hoy.take(7), hoy, "este mes")
    }

    if (!completa && anterior != null) {
        if (dudoso) return null
        // «¿y entonces?» no nombra un comercio: sin «en» ni «con» tiene que existir.
        val inventado = temas.any { t -> t.palabras != null && libro.movimientos.none { contieneTexto(it.description, t.palabras) } }
        if (inventado && !RE_CON_PREPOSICION.containsMatchIn(norm)) return null
        val tipo = if (esIngreso) "ingreso" else if (nombraGasto) "gasto" else anterior.tipo
        if (temas.isEmpty() && rangos.isEmpty() && tipo == anterior.tipo) return null
        return ConsultaMovimientos(
            tipo = tipo,
            // Las categorías de gasto no sirven para buscar ingresos.
            temas = if (temas.isNotEmpty()) temas.take(MAX_TEMAS) else if (tipo == anterior.tipo) anterior.temas else emptyList(),
            rangos = rangos.ifEmpty { anterior.rangos },
            pideAnalisis = false,
        )
    }

    return ConsultaMovimientos(
        tipo = if (esIngreso) "ingreso" else "gasto",
        temas = temas.take(MAX_TEMAS),
        rangos = rangos.ifEmpty { listOf(rangoMes(hoy.take(7), hoy, "este mes")) },
        pideAnalisis = pideAnalisis || condicionAparte || dudoso || temas.size > MAX_TEMAS,
    )
}

/**
 * Origen: `consultaPrevia`. La consulta que quedó viva después de estos mensajes. Se
 * recalcula de la conversación para que «¿y el mes pasado?» también funcione al reabrir un
 * chat o cuando la respuesta anterior la dio la IA.
 */
fun consultaPrevia(textosUsuario: List<String>, libro: LibroConsulta, hoy: String): ConsultaMovimientos? =
    textosUsuario.takeLast(6).fold(null as ConsultaMovimientos?) { anterior, texto -> interpretarConsulta(texto, libro, hoy, anterior) }

private fun dentroDe(mov: Transaccion, periodo: PeriodoConsulta) = mov.occurredOn >= periodo.desde && mov.occurredOn <= periodo.hasta

/** Origen: `resolverConsulta`. */
fun resolverConsulta(consulta: ConsultaMovimientos, libro: LibroConsulta, hoy: String): List<ResultadoConsulta> {
    val nombreCategoria = libro.categorias.associate { it.id to it.nombre }
    val temas: List<TemaConsulta?> = consulta.temas.ifEmpty { listOf(null) }
    return temas.flatMap { tema ->
        val delTema = libro.movimientos.filter { mov ->
            mov.kind == consulta.tipo &&
                (tema?.categorias == null || mov.category in tema.categorias) &&
                (tema?.cuentas == null || mov.cuentaId in tema.cuentas) &&
                (tema?.palabras == null || contieneTexto(mov.description, tema.palabras))
        }
        consulta.rangos.map { rango ->
            val filas = delTema.filter { dentroDe(it, rango) }
            // Con movimientos a futuro ya anotados, el tramo no es comparable.
            val comparable = rango.previo?.takeIf { filas.none { mov -> mov.occurredOn > hoy } }
            val previas = comparable?.let { p -> delTema.filter { dentroDe(it, p) } }.orEmpty()
            ResultadoConsulta(
                tema = tema,
                rango = rango,
                totalCop = filas.sumOf { it.amountCop },
                cantidad = filas.size,
                anterior = if (comparable != null && previas.isNotEmpty()) ComparacionConsulta(comparable.etiqueta, previas.sumOf { it.amountCop }) else null,
                mayor = filas.sortedWith(compareByDescending<Transaccion> { it.amountCop }.thenByDescending { it.occurredOn }).firstOrNull(),
                porCategoria = if (tema != null) emptyList() else filas.groupBy { nombreCategoria[it.category] ?: it.category }
                    .map { (nombre, suyas) -> nombre to suyas.sumOf { it.amountCop } }.sortedByDescending { it.second },
                historicoCop = delTema.sumOf { it.amountCop },
                historicoCantidad = delTema.size,
            )
        }
    }
}

private fun cuantos(cantidad: Int): String = "$cantidad ${if (cantidad == 1) "movimiento" else "movimientos"}"
private fun conTema(tema: TemaConsulta?): String = if (tema == null) "" else " ${if (tema.clase == ClaseTema.CUENTA) "con" else "en"} **${tema.nombre}**"
private fun pesos(valor: Long): String = "$" + milesEsCo(valor)

/** Origen: `redactarConsulta`. Siempre dice período y cantidad: así se nota si no era lo que preguntaban. */
fun redactarConsulta(consulta: ConsultaMovimientos, resultados: List<ResultadoConsulta>): String {
    val ingreso = consulta.tipo == "ingreso"
    val notas = consulta.temas.filter { it.enLugarDe != null }
        .map { "No vi «${it.enLugarDe}» en tus descripciones, así que sumé la categoría ${it.nombre}." }

    if (resultados.size > 1) {
        val filas = resultados.map { r ->
            val partes = listOfNotNull(r.tema?.nombre?.takeIf { consulta.temas.size > 1 }, r.rango.etiqueta.takeIf { consulta.rangos.size > 1 }).joinToString(", ")
            "• ${partes.replaceFirstChar { it.uppercase() }}: **${pesos(r.totalCop)}** (${cuantos(r.cantidad)})"
        }
        val comun = (if (consulta.temas.size == 1) conTema(consulta.temas[0]) else "") + (if (consulta.rangos.size == 1) " ${consulta.rangos[0].etiqueta}" else "")
        return (listOf("${if (ingreso) "Esto te entró" else "Esto gastaste"}$comun:") + filas + notas).joinToString("\n")
    }

    val r = resultados.first()
    if (r.cantidad == 0) {
        val resto = if (r.tema != null && r.historicoCantidad > 0) {
            " En todo tu historial ${if (ingreso) "te han entrado" else "van"} **${pesos(r.historicoCop)}** en ${cuantos(r.historicoCantidad)}."
        } else ""
        return (listOf("No encontré ${if (ingreso) "ingresos" else "gastos"}${conTema(r.tema)} ${r.rango.etiqueta}.$resto") + notas).joinToString("\n\n")
    }
    val lineas = mutableListOf("${if (ingreso) "Te entraron" else "Gastaste"} **${pesos(r.totalCop)}**${conTema(r.tema)} ${r.rango.etiqueta}, en ${cuantos(r.cantidad)}.")
    r.anterior?.let {
        val diferencia = r.totalCop - it.totalCop
        lineas += if (diferencia == 0L) "Es lo mismo que ${it.etiqueta}."
        else "Son **${pesos(abs(diferencia))} ${if (diferencia > 0) "más" else "menos"}** que ${it.etiqueta} (${pesos(it.totalCop)})."
    }
    if (r.tema == null && !ingreso && r.porCategoria.size > 1) {
        lineas += "Donde más se fue: ${r.porCategoria.take(3).joinToString(", ") { (nombre, monto) -> "$nombre ${pesos(monto)}" }}."
    } else if (r.tema != null && r.cantidad > 1 && r.mayor != null) {
        val descripcion = r.mayor.description.trim().take(60)
        lineas += "El más grande: ${pesos(r.mayor.amountCop)}${if (descripcion.isNotEmpty()) " en $descripcion" else ""}, el ${diaYMes(r.mayor.occurredOn)}."
    }
    return (lineas + notas).joinToString("\n\n")
}
