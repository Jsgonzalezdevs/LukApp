package app.lukapp.dominio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

// Mismos casos que lib/resumenAnio.test.ts.
class ResumenAnioTest {
    private val datos = listOf(
        tx(id = "1", kind = "ingreso", amountCop = 3_000_000, category = "salario", occurredOn = "2026-01-15"),
        tx(id = "2", amountCop = 200_000, category = "comida", occurredOn = "2026-01-16"),
        tx(id = "3", amountCop = 900_000, category = "viajes", description = "Tiquetes", occurredOn = "2026-03-06"),
        tx(id = "4", amountCop = 100_000, category = "comida", occurredOn = "2026-03-13"),
        tx(id = "5", kind = "ingreso", amountCop = 3_000_000, category = "salario", occurredOn = "2026-07-01"),
        tx(id = "6", amountCop = 5_000_000, category = "viajes", occurredOn = "2025-12-20"),
    )

    private fun resumen() = resumenDelAnio(datos, 2026, "2026-12-02")

    @Test fun `abre en diciembre y se apaga el 31`() {
        assertEquals(2026, anioDelResumen("2026-12-02"))
        assertEquals(2026, anioDelResumen("2026-12-30"))
        assertNull(anioDelResumen("2026-12-31"))
        assertNull(anioDelResumen("2027-01-01"))
        assertNull(anioDelResumen("2027-02-28"))
        assertNull(anioDelResumen("2026-07-10"))
    }

    @Test fun `solo cuenta el año pedido`() {
        val t = resumen().filterIsInstance<TarjetaAnual.Totales>().single().totals
        assertEquals(6_000_000L, t.ingresos)
        assertEquals(1_200_000L, t.gastos)
        assertEquals(4_800_000L, t.balance)
    }

    @Test fun `arma la historia completa`() {
        assertEquals(
            listOf("Intro", "Movimientos", "Totales", "TopCategorias", "Meses", "GastoMasGrande", "DiaFavorito", "Racha", "PersonalidadTarjeta", "Cierre"),
            resumen().map { it::class.simpleName },
        )
    }

    @Test fun `marca el mes más caro y el más tranquilo`() {
        val m = resumen().filterIsInstance<TarjetaAnual.Meses>().single()
        assertEquals(MesDestacado("2026-03", 1_000_000), m.masCaro)
        assertEquals(MesDestacado("2026-01", 200_000), m.masTranquilo)
    }

    @Test fun `encuentra el día de la semana en que más se gasta`() {
        // 16 de enero, 6 y 13 de marzo de 2026 caen en viernes.
        assertEquals(TarjetaAnual.DiaFavorito("viernes", 1_200_000, 100.0), resumen().filterIsInstance<TarjetaAnual.DiaFavorito>().single())
    }

    @Test fun `un año vacío no inventa tarjetas`() {
        assertEquals(listOf("Intro", "Totales", "Cierre"), resumenDelAnio(datos, 2024, "2026-12-02").map { it::class.simpleName })
    }

    @Test fun `personalidades`() {
        assertEquals("ahorrador", personalidadDelAnio(MonthTotals(100, 50, 50, 50.0), emptyList()).clave)
        assertEquals("intenso", personalidadDelAnio(MonthTotals(100, 150, -50, -50.0), emptyList()).clave)
        assertTrue(resumen().filterIsInstance<TarjetaAnual.Cierre>().single().personalidad.nombre == "El Ahorrador")
    }
}
