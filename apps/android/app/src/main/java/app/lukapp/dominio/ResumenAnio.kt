package app.lukapp.dominio

import java.time.LocalDate

/** Origen: `lib/resumenAnio.ts` (`Personalidad`). */
data class Personalidad(val clave: String, val nombre: String, val descripcion: String)

/** Origen: `lib/resumenAnio.ts` (`MesDestacado`). */
data class MesDestacado(val mes: String, val cop: Long)

/**
 * Origen: `lib/resumenAnio.ts` (`TarjetaAnual`). El año contado como historia, al estilo Wrapped.
 * Todo se calcula; las frases son plantillas fijas, y las tarjetas sin datos se omiten.
 */
sealed interface TarjetaAnual {
    data class Intro(val anio: Int) : TarjetaAnual
    data class Movimientos(val total: Int, val diasActivos: Int, val diasDelAnio: Int) : TarjetaAnual
    data class Totales(val totals: MonthTotals) : TarjetaAnual
    data class TopCategorias(val slices: List<CategorySlice>) : TarjetaAnual
    data class Meses(val serie: List<PuntoMensual>, val masCaro: MesDestacado, val masTranquilo: MesDestacado?) : TarjetaAnual
    data class GastoMasGrande(val tx: Transaccion) : TarjetaAnual
    data class DiaFavorito(val dia: String, val cop: Long, val pct: Double) : TarjetaAnual
    data class Racha(val dias: Int) : TarjetaAnual
    data class PersonalidadTarjeta(val personalidad: Personalidad) : TarjetaAnual
    data class Cierre(val anio: Int, val totals: MonthTotals, val categoriaTop: String?, val personalidad: Personalidad) : TarjetaAnual
}

/** Índice 0 = domingo, como `getUTCDay` en la web. */
private val DIAS_SEMANA = listOf("domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados")

/** Domingo = 0 … sábado = 6. */
private fun diaSemana(fecha: String): Int = LocalDate.parse(fecha).dayOfWeek.value % 7

private fun diasTranscurridosDelAnio(anio: Int, hoy: String): Int {
    val total = LocalDate.of(anio, 1, 1).lengthOfYear()
    val anioHoy = hoy.take(4).toInt()
    if (anio < anioHoy) return total
    if (anio > anioHoy) return 0
    return minOf(total, LocalDate.parse(hoy).dayOfYear)
}

/**
 * Origen: `lib/resumenAnio.ts` (`anioDelResumen`). Temporada como la de Spotify: desde el 1 de
 * diciembre hasta el último día de febrero del año siguiente. Fuera de eso, null.
 */
fun anioDelResumen(hoy: String): Int? {
    val anio = hoy.take(4).toInt()
    val mes = hoy.substring(5, 7).toInt()
    return when {
        mes == 12 -> anio
        mes <= 2 -> anio - 1
        else -> null
    }
}

fun delAnio(transacciones: List<Transaccion>, anio: Int): List<Transaccion> =
    transacciones.filter { it.occurredOn.startsWith("$anio-") }

/** Origen: `lib/resumenAnio.ts` (`personalidadDelAnio`). La primera regla que aplica gana. */
fun personalidadDelAnio(totals: MonthTotals, gastos: List<CategorySlice>): Personalidad {
    val ahorro = totals.tasaAhorro
    if (ahorro != null && ahorro >= 20) {
        return Personalidad("ahorrador", "El Ahorrador", "Guardaste el ${pctTexto(ahorro)}% de lo que entró. Tu yo del futuro te lo agradece.")
    }
    if (totals.ingresos > 0 && totals.balance < 0) {
        return Personalidad("intenso", "El Intenso", "Viviste el año a fondo: salió más de lo que entró. El próximo, a cuidar la billetera.")
    }
    val top = gastos.firstOrNull()
    if (top != null && top.pct >= 40) {
        return Personalidad("fiel", "El Fiel", "Casi la mitad de tu plata fue para lo mismo (${pctTexto(top.pct)}%). Sabes lo que te gusta.")
    }
    if (gastos.size >= 8) {
        return Personalidad("explorador", "El Explorador", "Repartiste tus gastos en ${gastos.size} categorías distintas. Nada te queda chiquito.")
    }
    return Personalidad("equilibrista", "El Equilibrista", "Ni muy muy, ni tan tan: tus cuentas se mantuvieron en balance todo el año.")
}

/** Un porcentaje como lo escribe JavaScript: 50.0 → "50", 22.5 → "22.5". */
internal fun pctTexto(v: Double): String = if (v == Math.floor(v)) v.toLong().toString() else v.toString()

/** Origen: `lib/resumenAnio.ts` (`resumenDelAnio`). */
fun resumenDelAnio(transacciones: List<Transaccion>, anio: Int, hoy: String): List<TarjetaAnual> {
    val tx = delAnio(transacciones, anio)
    val totals = monthTotals(tx)
    val gastos = tx.filter { it.kind == "gasto" }
    val porCategoria = byCategory(tx, "gasto")
    val tarjetas = mutableListOf<TarjetaAnual>(TarjetaAnual.Intro(anio))

    val diasDelAnio = diasTranscurridosDelAnio(anio, hoy)
    if (tx.isNotEmpty()) {
        tarjetas.add(TarjetaAnual.Movimientos(tx.size, tx.map { it.occurredOn }.toSet().size, diasDelAnio))
    }

    tarjetas.add(TarjetaAnual.Totales(totals))

    if (porCategoria.isNotEmpty()) tarjetas.add(TarjetaAnual.TopCategorias(porCategoria.take(5)))

    val meses = (1..12).map { "$anio-${it.toString().padStart(2, '0')}" }
    val serie = serieMensual(tx, meses)
    val conGasto = serie.filter { it.gastos > 0 }
    if (conGasto.isNotEmpty()) {
        // ">" y "<" estrictos: en empate gana el primero, igual que el reduce de la web.
        val masCaro = conGasto.reduce { a, b -> if (b.gastos > a.gastos) b else a }
        val masTranquilo = if (conGasto.size >= 2) conGasto.reduce { a, b -> if (b.gastos < a.gastos) b else a } else null
        tarjetas.add(
            TarjetaAnual.Meses(
                serie, MesDestacado(masCaro.month, masCaro.gastos),
                masTranquilo?.let { MesDestacado(it.month, it.gastos) },
            ),
        )
    }

    if (gastos.isNotEmpty()) {
        tarjetas.add(TarjetaAnual.GastoMasGrande(gastos.reduce { a, b -> if (b.amountCop > a.amountCop) b else a }))

        val porDia = LongArray(7)
        gastos.forEach { porDia[diaSemana(it.occurredOn)] += it.amountCop }
        var mejor = 0
        for (i in 1..6) if (porDia[i] > porDia[mejor]) mejor = i
        tarjetas.add(
            TarjetaAnual.DiaFavorito(
                DIAS_SEMANA[mejor], porDia[mejor],
                Math.round(porDia[mejor].toDouble() / totals.gastos * 1000) / 10.0,
            ),
        )
    }

    if (diasDelAnio > 0 && gastos.isNotEmpty()) {
        val diasConGasto = gastos.map { LocalDate.parse(it.occurredOn).dayOfYear }.toSet()
        var racha = 0
        var mejorRacha = 0
        for (dia in 1..diasDelAnio) {
            racha = if (dia in diasConGasto) 0 else racha + 1
            mejorRacha = maxOf(mejorRacha, racha)
        }
        tarjetas.add(TarjetaAnual.Racha(mejorRacha))
    }

    val personalidad = personalidadDelAnio(totals, porCategoria)
    if (tx.isNotEmpty()) tarjetas.add(TarjetaAnual.PersonalidadTarjeta(personalidad))

    tarjetas.add(TarjetaAnual.Cierre(anio, totals, porCategoria.firstOrNull()?.category, personalidad))
    return tarjetas
}

/** El link que acompaña la imagen al compartir. */
const val LINK_LUKAPP = "https://lukapp.app"

/** Origen: `ResumenAnualWrapped.tsx` (`compartir`). El texto que va junto a la imagen. */
fun textoAnualParaCompartir(anio: Int): String = "Mi $anio en LukApp ✨ Haz el tuyo: $LINK_LUKAPP"
