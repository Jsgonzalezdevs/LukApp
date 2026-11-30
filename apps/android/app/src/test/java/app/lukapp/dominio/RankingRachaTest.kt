package app.lukapp.dominio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Casos de `lib/rankingRacha.test.ts`, más la lectura de las RPC y los premios que se reclaman con botón. */
class RankingRachaTest {
    private fun cruda(posicion: Int, apodo: String, actual: Int, yo: Boolean = false, visible: Boolean = true) =
        """{"posicion":$posicion,"user_id":"u$posicion","apodo":"$apodo","racha_actual":$actual,"racha_maxima":$actual,"soy_yo":$yo,"visible":$visible,"total_participantes":5}"""
    private fun ranking(vararg filas: String) = leerRanking("[${filas.joinToString(",")}]")!!

    // ── Ligas ──
    @Test fun sinRachaNoHayLiga() = assertNull(ligaDeRacha(0))
    @Test fun subeEnLosUmbrales() {
        assertEquals("Bronce", ligaDeRacha(3)?.nombre); assertEquals("Oro", ligaDeRacha(29)?.nombre); assertEquals("Leyenda", ligaDeRacha(500)?.nombre)
    }
    @Test fun laSiguienteLigaEsNullEnLaCima() {
        assertEquals("Oro", siguienteLiga(7)?.nombre); assertNull(siguienteLiga(100))
    }

    // ── mensajeRival ──
    @Test fun diceCuantoFaltaParaPasarAlDeArriba() =
        assertTrue(mensajeRival(ranking(cruda(1, "ana", 10), cruda(2, "luis", 6, true)))!!.contains("Te faltan 5 días para pasar a ana"))
    @Test fun siEmpatanUnDiaMasLoPasa() =
        assertTrue(mensajeRival(ranking(cruda(1, "ana", 6), cruda(2, "luis", 6, true)))!!.contains("Un día más"))
    @Test fun enElPrimerLugarHablaDeLaVentaja() =
        assertTrue(mensajeRival(ranking(cruda(1, "luis", 9, true), cruda(2, "ana", 4)))!!.contains("5 días de ventaja"))
    @Test fun noHablaSiLaPersonaEstaOculta() = assertNull(mensajeRival(ranking(cruda(1, "ana", 9), cruda(2, "luis", 4, true, false))))
    @Test fun soloEnLaCima() = assertEquals("Vas de primero en LukApp. ¡No sueltes la racha! 🏆", mensajeRival(ranking(cruda(1, "luis", 3, true))))

    // ── ultimosDias ──
    @Test fun marcaAnotadosPerdidosYElHoyPendiente() =
        assertEquals(listOf(EstadoDia.PERDIDO, EstadoDia.ANOTADO, EstadoDia.HOY_PENDIENTE), ultimosDias(setOf("2026-11-20"), "2026-11-21", 3).map { it.estado })
    @Test fun distingueElDiaProtegidoDelPerdido() =
        assertEquals(listOf(EstadoDia.PERDIDO, EstadoDia.PROTEGIDO, EstadoDia.ANOTADO), ultimosDias(setOf("2026-11-21"), "2026-11-21", 3, setOf("2026-11-20")).map { it.estado })
    @Test fun veintiochoDiasTerminandoHoy() {
        val dias = ultimosDias(emptySet(), "2026-11-21")
        assertEquals(28, dias.size); assertEquals("2026-11-21", dias.last().fecha); assertEquals("2026-10-25", dias.first().fecha)
    }

    // ── rachaEnRiesgo ──
    @Test fun soloAvisaConRachaSinAnotarYDeTarde() {
        assertTrue(rachaEnRiesgo(5, false, 19)); assertFalse(rachaEnRiesgo(5, false, 10))
        assertFalse(rachaEnRiesgo(5, true, 19)); assertFalse(rachaEnRiesgo(1, false, 19))
    }

    // ── hitoPorCelebrar ──
    private val hitos = listOf(3, 7, 14, 30)
    @Test fun celebraSoloElMasAltoYDaPorVistosLosDemas() = assertEquals(HitoPorCelebrar(14, listOf(3, 7, 14)), hitoPorCelebrar(16, hitos, emptySet()))
    @Test fun noRepiteLoYaCelebrado() = assertNull(hitoPorCelebrar(16, hitos, setOf(3, 7, 14)).celebrar)
    @Test fun celebraUnHitoNuevoEncimaDeLosAnteriores() = assertEquals(HitoPorCelebrar(30, listOf(30)), hitoPorCelebrar(30, hitos, setOf(3, 7, 14)))
    @Test fun sinRachaNoHayNadaQueCelebrar() = assertNull(hitoPorCelebrar(2, hitos, emptySet()).celebrar)

    // ── Compartir ──
    @Test fun textoParaCompartirSinMontos() {
        assertEquals("Llevo 1 día seguidos anotando mis finanzas en LukApp 🔥 ¿Me alcanzas?", textoParaCompartir(1))
        assertEquals("Estoy empezando mi racha financiera en LukApp 🔥 ¿Te animas?", textoParaCompartir(0))
    }

    // ── Lectura de las RPC ──
    @Test fun leeElRankingConApodoPorDefectoYPosicionEnTexto() {
        val r = leerRanking("""[{"posicion":"1","user_id":"a","apodo":null,"racha_actual":4,"soy_yo":true,"visible":true,"total_participantes":"12"}]""")!!
        assertEquals(12, r.totalParticipantes)
        assertEquals("Lukero anónimo", r.yo!!.apodo); assertEquals(1, r.yo!!.posicion); assertEquals(4, r.yo!!.rachaMaxima)
    }
    @Test fun leeElRankingSemanal() {
        val r = leerRanking("""[{"posicion":2,"user_id":"a","apodo":"ana","dias_semana":5,"racha_actual":9,"soy_yo":false,"visible":true,"total_participantes":3,"inicio_semana":"2026-11-16"}]""")!!
        assertEquals(5, r.filas[0].diasSemana); assertNull(r.yo)
    }
    @Test fun unCuerpoRaroNoEsRanking() {
        assertNull(leerRanking("{\"error\":1}")); assertEquals(0, leerRanking("[]")!!.totalParticipantes)
    }
    @Test fun leeLaSincronizacionConProtectores() {
        val f = leerSincronizacionRacha("""[{"protectores":2,"dias_protegidos":["2026-11-20"],"protector_usado":"2026-11-20","protector_ganado":false}]""")!!
        assertEquals(2, f.protectores); assertEquals(listOf("2026-11-20"), f.diasProtegidos); assertEquals("2026-11-20", f.protectorUsado)
        assertNull(leerSincronizacionRacha("[]"))
    }
    @Test fun unProtectorUsadoNoSeOlvidaEnLaSesion() {
        val previo = EstadoServidorRacha(usuario = "u", protectorUsado = "2026-11-20", protectorGanado = true, premios = listOf(PremioRacha(30, 7, true, false, false)))
        val nuevo = aplicarSincronizacion(previo, "u", FilaSincronizacion(1, emptyList(), null, false), null)
        assertEquals("2026-11-20", nuevo.protectorUsado); assertTrue(nuevo.protectorGanado); assertEquals(previo.premios, nuevo.premios); assertEquals(1, nuevo.protectores)
    }
    @Test fun leeLosRetosDeEspacios() {
        val filas = leerFilasRetoEspacio("""[{"posicion":1,"user_id":"a","nombre":"Pareja","emoji":"💜","racha_actual":3,"racha_maxima":8,"dias_semana":2,"soy_yo":true}]""")!!
        assertEquals(FilaRetoEspacio(1, "a", "Pareja", "💜", 3, 8, 2, true), filas[0])
        val espacios = leerEspaciosDeReto("""[{"espacio_id":"e1","espacios_compartidos":{"id":"e1","nombre":"Casa","icono":"🏠"}},{"espacio_id":"e2","espacios_compartidos":[{"id":"e2","nombre":"Parche","icono":"🎉"}]},{"espacio_id":"e3","espacios_compartidos":null}]""")
        assertEquals(listOf(Triple("e1", "Casa", "🏠"), Triple("e2", "Parche", "🎉")), espacios)
    }

    // ── Premios con botón (v11.10.0) ──
    @Test fun leeLosPremiosDelServidor() {
        val p = leerPremiosRacha("""[{"premio_hito":30,"premio_dias":7,"alcanzado":true,"reclamado":false,"bloqueado_por_pago":false,"racha_valida":31}]""")!!
        assertEquals(PremioRacha(30, 7, alcanzado = true, reclamado = false, bloqueadoPorPago = false), p[0]); assertTrue(p[0].puedeReclamar)
    }
    @Test fun sinServidorSeEnsenanLosPremiosSinBoton() {
        val p = premiosParaMostrar(emptyList())
        assertEquals(listOf(30, 100, 365), p.map { it.hito }); assertEquals(listOf(7, 30, 90), p.map { it.diasPremium })
        assertTrue(p.none { it.puedeReclamar })
    }
    @Test fun conPremiumPagadoElPremioEspera() = assertFalse(PremioRacha(30, 7, alcanzado = true, reclamado = false, bloqueadoPorPago = true).puedeReclamar)
    @Test fun elDetalleDeCadaPremio() {
        assertEquals("Activado · premio de 30 días", detallePremio(PremioRacha(30, 7, true, true, false), 40))
        assertEquals("Ganado. Actívalo cuando termine tu Premium actual", detallePremio(PremioRacha(30, 7, true, false, true), 40))
        assertEquals("Ganado con 30 días de racha", detallePremio(PremioRacha(30, 7, true, false, false), 40))
        assertEquals("Al llegar a 100 días · te faltan 60", detallePremio(PremioRacha(100, 30, false, false, false), 40))
        // Con días regalados se puede pasar del hito sin ganarlo: solo cuentan los anotados a tiempo.
        assertEquals("Al llegar a 30 días anotados a tiempo", detallePremio(PremioRacha(30, 7, false, false, false), 40))
    }
    @Test fun leeElReclamo() {
        assertEquals(ResultadoReclamo.Ok("2026-12-30T04:59:00+00:00"), leerReclamo("""[{"otorgado":true,"motivo":null,"vence_en":"2026-12-30T04:59:00+00:00"}]"""))
        assertEquals(ResultadoReclamo.Fallo("ya_reclamado"), leerReclamo("""[{"otorgado":false,"motivo":"ya_reclamado","vence_en":null}]"""))
        assertNull(leerReclamo("[]"))
    }
    @Test fun elAvisoDelReclamo() {
        // 04:59 UTC del 30 son las 23:59 del 29 en Bogotá.
        assertEquals("¡Listo! Tienes Premium hasta el 29 de diciembre. 🎉", textoReclamo(ResultadoReclamo.Ok("2026-12-30T04:59:00+00:00")))
        assertEquals("¡Listo! Tu Premium ya está activo. 🎉", textoReclamo(ResultadoReclamo.Ok(null)))
        assertEquals("Ya tienes Premium pagado. Guarda este premio para cuando se termine.", textoReclamo(ResultadoReclamo.Fallo("tiene_premium_pagado")))
        assertEquals("No pudimos activarlo. Revisa tu conexión e inténtalo de nuevo.", textoReclamo(ResultadoReclamo.Fallo("sin_conexion")))
    }

    // ── Recordatorio con la misma racha ──
    @Test fun elAvisoNombraLaRacha() {
        assertEquals("🔥 ¡No pierdas tu racha de 1 día!", tituloRecordatorio(1))
        assertEquals("🔥 ¡No pierdas tu racha de 12 días!", tituloRecordatorio(12))
        assertEquals("🔥 ¡Hora de registrar tus finanzas de hoy!", tituloRecordatorio(0))
    }
    @Test fun laRachaDelAvisoSoloValeSiSigueViva() {
        assertEquals(5, rachaParaAviso(5, "2026-11-21", false, "2026-11-21"))
        assertEquals(5, rachaParaAviso(5, "2026-11-20", true, "2026-11-21"))
        assertEquals(0, rachaParaAviso(5, "2026-11-20", false, "2026-11-21"))
        assertEquals(0, rachaParaAviso(5, "2026-11-15", true, "2026-11-21"))
        assertEquals(0, rachaParaAviso(5, null, true, "2026-11-21"))
    }
}
