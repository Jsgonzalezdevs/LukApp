package app.lukapp.dominio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Los mismos casos de `lib/consultaMovimientos.test.ts`: la web y Android tienen que dar la misma cifra. */
class ConsultaMovimientosTest {
    private val HOY = "2026-12-29" // martes

    private fun g(fecha: String, monto: Long, categoria: String, descripcion: String, cuenta: String, kind: String = "gasto") = Transaccion(
        id = "$fecha-$monto", kind = kind, amountCop = monto, category = categoria, description = descripcion,
        occurredOn = fecha, cuentaId = cuenta, createdAt = "2026-01-01T00:00:00.000Z",
    )

    private val LIBRO = LibroConsulta(
        movimientos = listOf(
            g("2026-12-28", 30_000, "comida", "Rappi", "nequi"),
            g("2026-12-23", 11_000, "comida", "RAPPI*COLOMBIA", "visa"),
            g("2026-12-05", 90_000, "comida", "Almuerzo con Ana", "visa"),
            g("2026-12-29", 7_000, "transporte", "Taxi", "nequi"),
            g("2026-12-30", 5_000, "transporte", "Parqueadero", "nequi"),
            g("2026-11-10", 50_000, "comida", "Rappi", "nequi"),
            g("2026-11-30", 20_000, "comida", "Rappi", "nequi"),
            g("2026-11-15", 200_000, "p-mascotas", "Veterinario", "visa"),
            g("2026-10-10", 70_000, "transporte", "Uber", "nequi"),
            g("2025-12-31", 400_000, "entretenimiento", "Fiesta", "nequi"),
            g("2025-08-02", 80_000, "comida", "Restaurante", "nequi"),
            g("2026-12-15", 3_000_000, "ingreso", "Nómina", "nequi", "ingreso"),
            g("2026-11-15", 2_500_000, "ingreso", "Nómina", "nequi", "ingreso"),
            g("2026-12-16", 999_000, "transferencia", "Rappi", "nequi", "transferencia"),
            g("2026-09-09", 15_000, "mercado", "MERCADOPAGO TIENDA", "nequi"),
        ),
        categorias = CATEGORY_LABELS.map { (id, nombre) -> OpcionConsulta(id, nombre) } + OpcionConsulta("p-mascotas", "Mascotas"),
        cuentas = listOf(OpcionConsulta("nequi", "Nequi"), OpcionConsulta("visa", "Visa Bancolombia")),
    )

    private fun totales(pregunta: String, previas: List<String> = emptyList()): List<Long>? =
        interpretarConsulta(pregunta, LIBRO, HOY, consultaPrevia(previas, LIBRO, HOY))?.let { c -> resolverConsulta(c, LIBRO, HOY).map { it.totalCop } }

    private fun texto(pregunta: String): String {
        val consulta = interpretarConsulta(pregunta, LIBRO, HOY)!!
        return redactarConsulta(consulta, resolverConsulta(consulta, LIBRO, HOY))
    }

    @Test
    fun `bateria de preguntas con cifra exacta`() {
        val casos = listOf(
            "¿Cuánto llevo en Rappi?" to listOf(41_000L),
            "cuanto he gastado en rappi este mes" to listOf(41_000L),
            "¿Cuánto gasté en Rappi en noviembre?" to listOf(70_000L),
            "¿Cuánto gasté en Rappi el mes pasado?" to listOf(70_000L),
            "¿Cuánto gasté en comida?" to listOf(131_000L),
            "¿Cuánto gasté en comida con Nequi este mes?" to listOf(30_000L),
            "¿Cuánto gasté con la Visa este mes?" to listOf(101_000L),
            "¿Cuánto pagué con la tarjeta Visa en noviembre?" to listOf(200_000L),
            "¿Cuánto gasté en mascotas en noviembre?" to listOf(200_000L),
            "¿Cuánto gasté la semana pasada?" to listOf(11_000L),
            "¿Cuánto gasté esta semana?" to listOf(42_000L),
            "¿Cuánto gasté en los últimos 7 días?" to listOf(48_000L),
            "¿Cuánto gasté ayer?" to listOf(30_000L),
            "¿Cuánto gasté hoy en taxis?" to listOf(7_000L),
            "¿Cuánto gasté en octubre?" to listOf(70_000L),
            "¿Cuánto gasté el 31 de diciembre?" to listOf(400_000L),
            "¿Cuánto gasté el 10 de noviembre?" to listOf(50_000L),
            "¿Cuánto gasté del 1 al 15 de noviembre?" to listOf(250_000L),
            "¿Cuánto gasté en agosto de 2025?" to listOf(80_000L),
            "¿Cuánto gasté el año pasado?" to listOf(480_000L),
            "¿Cuánto gasté en Uber este año?" to listOf(70_000L),
            "¿Cuánto gasté de octubre a noviembre?" to listOf(340_000L),
            "¿Cuánto gasté en los últimos 3 meses en Rappi?" to listOf(111_000L),
            "¿Cuánto he gastado en Rappi en todo mi historial?" to listOf(111_000L),
            "¿Cuánto me entró en noviembre?" to listOf(2_500_000L),
            "¿Cuáles fueron mis ingresos este mes?" to listOf(3_000_000L),
            "¿Cuánto gasté en Rappi y taxi este mes?" to listOf(41_000L, 7_000L),
            "¿Cuánto gasté en Rappi en noviembre y diciembre?" to listOf(70_000L, 41_000L),
            "¿Cuánto gasté en Rappi este mes comparado con el mes pasado?" to listOf(70_000L, 41_000L),
            "¿Cuánto gasté este mes y el pasado?" to listOf(270_000L, 143_000L),
            "¿Cuánto gasté el lunes?" to listOf(30_000L),
            "¿Cuánto gasté esta quincena?" to listOf(53_000L),
            "¿Cuánto gasté en Mercado Pago en septiembre?" to listOf(15_000L),
            "¿Cuánto gasté el fin de semana?" to listOf(0L),
            "¿Cuánto gasté el fin de semana en Rappi y Uber?" to listOf(0L, 0L),
            "¿Cuánto gasté el 28?" to listOf(30_000L),
            "¿Cuánto gasté el 30?" to listOf(20_000L),
            "¿Cuánto gasté en agosto del año pasado?" to listOf(80_000L),
            "¿Cuánto llevo en Rappi en lo que va del mes?" to listOf(41_000L),
            "¿Cuánto llevo gastado en Uber en lo corrido del año?" to listOf(70_000L),
            "¿Cuánto gasté desde el 23 de diciembre?" to listOf(48_000L),
            "¿Cuánto llevo en Rappi hasta hoy?" to listOf(41_000L),
            "¿Cuánto gasté la última quincena?" to listOf(90_000L),
            "¿Cuáles son mis gastos del mes?" to listOf(143_000L),
            "¿Cuánto gasté en Netflix?" to listOf(0L),
        )
        for ((pregunta, esperado) in casos) assertEquals(pregunta, esperado, totales(pregunta))
    }

    @Test
    fun seguimientos() {
        val casos = listOf(
            Triple(listOf<String>("¿Cuánto llevo en Rappi?"), "¿Y el mes pasado?", listOf(70_000L)),
            Triple(listOf<String>("¿Cuánto llevo en Rappi?", "¿Y el mes pasado?"), "¿y en octubre?", listOf(0L)),
            Triple(listOf<String>("¿Cuánto gasté en Rappi en noviembre?"), "¿y en mascotas?", listOf(200_000L)),
            Triple(listOf<String>("¿Cuánto gasté en Rappi en noviembre?"), "¿Y los ingresos?", listOf(2_500_000L)),
            Triple(listOf<String>("¿Cuánto llevo en Rappi?"), "¿Cuánto gasté el mes pasado?", listOf(270_000L)),
            Triple(listOf<String>("¿Cuánto llevo en Rappi?", "¿Cómo creo una meta?"), "¿Y el mes pasado?", null),
            Triple(listOf<String>("¿Cuánto llevo en Rappi?"), "¿y entonces?", null),
            Triple(listOf<String>("¿Cuánto llevo en Rappi?"), "¿y cómo lo bajo?", null),
            Triple(listOf<String>(), "¿Y el mes pasado?", null),
        )
        for ((previas, pregunta, esperado) in casos) assertEquals("$previas → $pregunta", esperado, totales(pregunta, previas))
    }

    @Test
    fun `lo que no es una suma`() {
        val casos = listOf(
            "Gasté 20 mil en taxi",
            "¿Cuánto tengo en Nequi?",
            "¿Cuánto llevo en Nequi?",
            "¿Cuánto puedo gastar?",
            "¿Cuánto me queda este mes?",
            "¿Cuánto debo?",
            "hola",
            "¿Qué pasa si gasto 100 mil?",
            "¿Cuánto llevo ahorrado?",
            "¿Cuánto gané y cuánto gasté?",
            "¿Cuánto gasté y gané?",
            "ayer pagué el arriendo",
        )
        for (pregunta in casos) assertNull(pregunta, interpretarConsulta(pregunta, LIBRO, HOY))
    }

    @Test
    fun `pasa a la IA lo que pide mas que sumar`() {
        val casos = listOf(
            "¿Cuánto gasté antes de noviembre?",
            "¿Cuánto gasté sin contar el arriendo?",
            "¿Cuánto gasté en los primeros 10 días de diciembre?",
            "¿Cuál fue mi gasto más grande en noviembre?",
            "¿Cuánto gasté en promedio en comida?",
            "¿Por qué gasté tanto en comida?",
            "¿Cuánto gasté en el viaje familiar romántico a Cartagena?",
        )
        for (pregunta in casos) assertTrue(pregunta, interpretarConsulta(pregunta, LIBRO, HOY)!!.pideAnalisis)
    }

    @Test
    fun redaccion() {
        assertEquals(
            "Gastaste **\$41.000** en **Rappi** este mes, en 2 movimientos.\n\nSon **\$9.000 menos** que a la misma altura de noviembre (\$50.000).\n\nEl más grande: \$30.000 en Rappi, el 28 de diciembre.",
            texto("¿Cuánto llevo en Rappi?"),
        )
        assertEquals("No encontré gastos en **Netflix** este mes.", texto("¿Cuánto gasté en Netflix?"))
        assertTrue(texto("¿Cuánto gasté en Uber?").contains("En todo tu historial van **\$70.000** en 1 movimiento."))
        assertTrue(texto("¿Cuánto gasté en domicilios?").let { it.contains("en **Comida**") && it.contains("No vi «domicilios»") })
        assertTrue(texto("¿En qué se me fue la plata en noviembre?").contains("Donde más se fue: Mascotas \$200.000, Comida \$70.000."))
    }

    @Test
    fun `bordes del calendario`() {
        fun rango(pregunta: String, hoy: String) = interpretarConsulta(pregunta, LIBRO, hoy)!!.rangos.first().let { listOf(it.desde, it.hasta, it.previo?.desde, it.previo?.hasta) }
        assertEquals(listOf("2026-12-01", "2026-12-31", "2026-11-01", "2026-11-30"), rango("¿Cuánto gasté el mes pasado?", "2027-01-05"))
        assertEquals(listOf("2026-03-01", "2026-03-31", "2026-02-01", "2026-02-28"), rango("¿Cuánto gasté este mes?", "2026-03-30"))
        assertEquals(listOf("2026-12-21", "2026-12-27", "2026-12-14", "2026-12-20"), rango("¿Cuánto gasté la semana pasada?", "2027-01-03"))
        assertEquals(listOf("2026-11-01", "2026-11-30"), rango("¿Cuánto gasté en noviembre?", "2027-01-03").take(2))
        assertEquals(listOf("2026-12-16", "2026-12-31"), rango("¿Cuánto gasté la quincena pasada?", "2027-01-03").take(2))
    }
}
