package app.lukapp.dominio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Casos de `lib/racha.test.ts`. */
class RachaTest {
    private val HOY = "2026-08-24"
    private fun m(fecha: String) = tx(id = "tx-$fecha", amountCop = 10000, category = "comida", description = "Almuerzo", occurredOn = fecha,
        rawTranscript = "Almuerzo 10 mil", createdAt = "${fecha}T12:00:00.000Z")

    @Test fun sinTransacciones() {
        val r = calcularRacha(emptyList(), HOY)
        assertEquals(0, r.rachaActual); assertEquals(0, r.rachaMaxima); assertFalse(r.anotadoHoy)
        assertEquals(3, r.diasParaProximoHito)
    }

    @Test fun rachaActiva() {
        val r = calcularRacha(listOf(m("2026-08-24"), m("2026-08-23"), m("2026-08-22")), HOY)
        assertEquals(3, r.rachaActual); assertTrue(r.anotadoHoy)
        assertTrue(r.hitosAlcanzados.isNotEmpty()); assertEquals(3, r.hitosAlcanzados[0].dias)
        assertEquals(7, r.proximoHito!!.dias); assertEquals(4, r.diasParaProximoHito)
    }

    @Test fun vivaDesdeAyer() {
        val r = calcularRacha(listOf(m("2026-08-23"), m("2026-08-22")), HOY)
        assertEquals(2, r.rachaActual); assertFalse(r.anotadoHoy)
    }

    @Test fun seReinicia() {
        val r = calcularRacha(listOf(m("2026-08-20"), m("2026-08-19")), HOY)
        assertEquals(0, r.rachaActual); assertEquals(2, r.rachaMaxima)
        assertEquals("2026-08-20", r.ultimoDiaAnotado)
    }

    @Test fun diasDelMes() {
        assertEquals(2, calcularRacha(listOf(m("2026-08-24"), m("2026-08-15"), m("2026-07-30")), HOY).diasAnotadosMes)
    }

    @Test fun bonoSumaExactoAunqueHayaRachasViejasCerca() {
        // Viva de 3 días (22-24), hueco el 21 y una racha vieja de 10 (11-20).
        val txs = (22..24).map { m("2026-08-$it") } + (11..20).map { m("2026-08-$it") }
        val inicio = inicioDeRachaActual(txs.map { it.occurredOn }, HOY)
        assertEquals("2026-08-22", inicio)
        val r = calcularRacha(txs, HOY, listOf(BonoRacha(inicio, 67)))
        assertEquals(70, r.rachaActual); assertEquals(70, r.rachaMaxima); assertTrue(r.anotadoHoy)
    }

    @Test fun bonoSePierdeSiLaRachaSeCorta() {
        val bono = listOf(BonoRacha("2026-08-22", 5))
        val r = calcularRacha(listOf(m("2026-08-30"), m("2026-08-29"), m("2026-08-24"), m("2026-08-23"), m("2026-08-22")), "2026-08-30", bono)
        assertEquals(2, r.rachaActual); assertEquals(8, r.rachaMaxima)
    }

    @Test fun bonoSinRachaVivaQuedaParaHoy() {
        val bono = listOf(BonoRacha(HOY, 4))
        val r = calcularRacha(listOf(m("2026-08-10")), HOY, bono)
        assertEquals(4, r.rachaActual); assertFalse(r.anotadoHoy)
        assertEquals(5, calcularRacha(listOf(m(HOY)), HOY, bono).rachaActual)
    }

    @Test fun bonoSigueSumandoMientrasLaRachaCrece() {
        val bono = listOf(BonoRacha("2026-08-22", 5))
        assertEquals(8, calcularRacha((22..24).map { m("2026-08-$it") }, HOY, bono).rachaActual)
        assertEquals(14, calcularRacha((22..30).map { m("2026-08-$it") }, "2026-08-30", bono).rachaActual)
        assertEquals(1, calcularRacha(listOf(m("2026-08-25")), "2026-08-25", listOf(BonoRacha(HOY, 4))).rachaActual)
    }

    @Test fun bonoSumaExactoCuentaLosDiasDelMes() {
        val txs = (22..24).map { m("2026-08-$it") } + (11..20).map { m("2026-08-$it") }
        assertEquals(13, calcularRacha(txs, HOY, listOf(BonoRacha("2026-08-22", 67))).diasAnotadosMes)
    }

    // ── Protectores (v11.7.0) ──

    @Test fun unDiaProtegidoSostieneLaRachaSinContarComoMovimiento() {
        val txs = listOf(m("2026-08-24"), m("2026-08-22"), m("2026-08-21"))
        assertEquals(1, calcularRacha(txs, HOY).rachaActual)
        val con = calcularRacha(txs, HOY, emptyList(), listOf("2026-08-23"))
        assertEquals(4, con.rachaActual)
        assertTrue("2026-08-23" in con.diasProtegidos)
        assertFalse("2026-08-23" in con.diasAnotados)
        assertEquals(3, con.diasAnotadosMes)
    }

    @Test fun ignoraProtectoresEnElFuturo() {
        assertEquals(1, calcularRacha(listOf(m("2026-08-24")), HOY, emptyList(), listOf("2026-08-30")).rachaActual)
    }

    @Test fun unProtectorNoCuentaComoAnotadoHoyNiComoUltimoDia() {
        val r = calcularRacha(listOf(m("2026-08-23")), HOY, emptyList(), listOf(HOY))
        assertFalse(r.anotadoHoy); assertEquals("2026-08-23", r.ultimoDiaAnotado)
        // Como en la web, la cuenta arranca en hoy solo si hoy se anotó de verdad: un protector de hoy no suma todavía.
        assertEquals(1, r.rachaActual)
    }

    // ── Una sola racha (v11.10.1 y v11.10.3) ──

    @Test fun seEnciendeSoloSiHoyYaAnoto() {
        assertEquals(EstadoRacha.ENCENDIDA, estadoRacha(5, true))
        assertEquals(EstadoRacha.PENDIENTE, estadoRacha(5, false))
        assertEquals(EstadoRacha.APAGADA, estadoRacha(0, false))
    }

    @Test fun diasRegaladosSinAnotarHoyQuedanPendientes() {
        val info = calcularRacha(listOf(m("2026-10-19")), "2026-10-20", listOf(BonoRacha("2026-10-19", 9)))
        assertEquals(10, info.rachaActual)
        assertEquals(EstadoRacha.PENDIENTE, estadoRacha(info))
    }

    @Test fun elInicioDelRegaloCoincideConUnDiaProtegidoEnMedio() {
        // 15 y 16 anotados, 17 salvado con protector, 18 y 19 anotados.
        val movimientos = listOf("2026-10-15", "2026-10-16", "2026-10-18", "2026-10-19")
        val protegidos = listOf("2026-10-17")
        val inicio = inicioDeRachaActual(movimientos + protegidos, "2026-10-19")
        assertEquals("2026-10-15", inicio)
        assertEquals(15, calcularRacha(movimientos.map { m(it) }, "2026-10-19", listOf(BonoRacha(inicio, 10)), protegidos).rachaActual)
    }
}
