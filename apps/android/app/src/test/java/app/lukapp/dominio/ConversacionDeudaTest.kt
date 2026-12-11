package app.lukapp.dominio

import app.lukapp.dominio.voz.LEXICO_VACIO
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Casos de `lib/conversacionDeuda.test.ts`; los `it.each` van en un solo test cada uno, con la misma lista de entradas. */
class ConversacionDeudaTest {
    private val AHORA = Instant.parse("2026-08-20T15:00:00Z")
    private val cajita = Cajita(id = "mac", nombre = "MacBook Air M5", icon = "Wallet", tipo = "cajita", metaCop = 5_000_000, createdAt = "")

    private fun responder(texto: String, balances: Map<String, Long>, cajitas: List<Cajita>, contexto: AsesorContext) =
        responderAsesor(texto, emptyList(), cajitas, balances, emptyList(), LEXICO_VACIO, contexto, ahora = AHORA)

    @Test fun usaElSaldoDeLaCajitaIndicadaSinConfundirM5ConUnMonto() {
        val r = responder(
            "Lo que tengo de ahorro en la cajita de la MacBook Air M5", mapOf("mac" to 1_500_000L), listOf(cajita),
            AsesorContext(conversacionDeuda = ConversacionDeuda(deuda = 900_000, pendiente = CampoDeuda.AHORROS)),
        )
        assertEquals(1_500_000L, r.newContext.conversacionDeuda?.ahorros)
        assertEquals(CampoDeuda.RESERVA, r.newContext.conversacionDeuda?.pendiente)
        assertTrue(r.text.contains("MacBook Air M5"))
        assertNull(r.action)
    }

    @Test fun distingueSaldoCeroSaldoAusenteYNombresDuplicados() {
        val estado = ConversacionDeuda(deuda = 900_000, pendiente = CampoDeuda.AHORROS)
        val pregunta = "Mi ahorro en la cajita MacBook Air M5"
        assertEquals(0L, continuarDeuda(pregunta, estado, listOf(cajita), mapOf("mac" to 0L)).estado?.ahorros)
        assertNull(continuarDeuda(pregunta, estado, listOf(cajita), emptyMap()).estado?.ahorros)
        assertTrue(continuarDeuda(pregunta, estado, listOf(cajita, cajita.copy(id = "otra")), mapOf("mac" to 500L)).respuesta!!.contains("varias cajitas"))
        assertNull(continuarDeuda(pregunta, estado, listOf(cajita.copy(archivedAt = "2026-01-01")), mapOf("mac" to 500L)).estado?.ahorros)
    }

    @Test fun corrigeElDatoAnteriorSinResponderLaPreguntaSiguiente() {
        for (texto in listOf("No perdón, eran 900.000", "Perdón, son 900 mil", "Eran 900000", "Corrijo: 900000", "Me equivoqué, eran 900000")) {
            val inicial = continuarDeuda("90000", ConversacionDeuda(pendiente = CampoDeuda.DEUDA))
            val r = continuarDeuda(texto, inicial.estado)
            assertEquals(texto, 900_000L, r.estado?.deuda)
            assertNull(texto, r.estado?.ahorros)
            assertEquals(texto, CampoDeuda.AHORROS, r.estado?.pendiente)
            assertTrue(texto, r.respuesta!!.contains("corregí"))
        }
    }

    @Test fun corrigeAhorrosYReservaPeroUnMontoSimpleResponde() {
        val deuda = continuarDeuda("900000", ConversacionDeuda(pendiente = CampoDeuda.DEUDA))
        val ahorros = continuarDeuda("1000000", deuda.estado)
        val corregido = continuarDeuda("No perdón, eran 2000000", ahorros.estado)
        assertEquals(900_000L, corregido.estado?.deuda)
        assertEquals(2_000_000L, corregido.estado?.ahorros)
        assertEquals(CampoDeuda.RESERVA, corregido.estado?.pendiente)
        val reserva = continuarDeuda("500000", corregido.estado)
        assertEquals(700_000L, continuarDeuda("Eran 700000", reserva.estado).estado?.reserva)
    }

    @Test fun noAdivinaQueCorregirCuandoNoHayUnDatoAnterior() {
        assertNull(continuarDeuda("No perdón, eran 900000", ConversacionDeuda(pendiente = CampoDeuda.DEUDA)).estado?.deuda)
    }

    @Test fun aceptaUnaRespuestaNatural() {
        for (texto in listOf("El saldo total es 900000", "Mi deuda es 900 mil pesos.", "El saldo pendiente es $900.000", "Son 900000", "En total son 900 mil")) {
            val r = continuarDeuda(texto, ConversacionDeuda(pendiente = CampoDeuda.DEUDA, ingresosInciertos = true))
            assertEquals(texto, 900_000L, r.estado?.deuda)
            assertEquals(texto, CampoDeuda.AHORROS, r.estado?.pendiente)
            assertFalse(texto, r.respuesta!!.contains("Cuánto debes en total"))
            assertFalse(texto, r.respuesta!!.contains("situación laboral"))
        }
    }

    @Test fun avanzaConAhorrosYReservaExpresadosEnFrases() {
        val ahorro = continuarDeuda("Tengo ahorrado 1,5 millones", ConversacionDeuda(deuda = 900_000, pendiente = CampoDeuda.AHORROS))
        assertEquals(1_500_000L, ahorro.estado?.ahorros)
        val reserva = continuarDeuda("Necesito conservar 500 mil pesos.", ahorro.estado)
        assertEquals(500_000L, reserva.estado?.reserva)
        assertNull(reserva.estado?.pendiente)
    }

    @Test fun noSustituyeElSaldoConDatosAmbiguos() {
        for (texto in listOf("La cuota es 70000", "No sé, entre 500000 y 900000", "La tasa es 2%", "No debo 900000")) {
            val r = continuarDeuda(texto, ConversacionDeuda(pendiente = CampoDeuda.DEUDA))
            assertNull(texto, r.estado?.deuda)
            assertTrue(texto, r.respuesta!!.contains("no alcancé a entender"))
        }
    }

    @Test fun interpretaMontos() {
        val casos = listOf("70000" to 70_000L, "\$700.000" to 700_000L, "1,5 millones" to 1_500_000L, "70 mil" to 70_000L, "0" to 0L)
        for ((texto, esperado) in casos) assertEquals(texto, esperado, leerMontoConversacion(texto))
    }

    @Test fun noInventaUnMonto() {
        for (texto in listOf("enero 2027", "2% mensual", "70000 y 50000", "-50", "1.5", "no sé")) {
            assertNull(texto, leerMontoConversacion(texto))
        }
    }

    @Test fun recuerdaTresTurnosComparaYPermiteCorregirSinRegistrar() {
        var contexto = AsesorContext()
        fun enviar(texto: String): AsesorResponse {
            assertNull(detectarMovimiento(texto, emptyList(), emptyList(), emptyList(), LEXICO_VACIO, contexto, AHORA).propuesta)
            val r = responder(texto, emptyMap(), emptyList(), contexto)
            contexto = r.newContext
            assertNull(r.action)
            assertNull(r.actions)
            return r
        }
        enviar("Me recomiendas pagar mi deuda con ahorros, mi contrato termina en enero")
        assertEquals(CampoDeuda.AHORROS, enviar("700 mil").newContext.conversacionDeuda?.pendiente)
        assertEquals(CampoDeuda.RESERVA, enviar("1 millón").newContext.conversacionDeuda?.pendiente)
        val comparacion = enviar("500 mil")
        assertTrue(comparacion.text.contains("\$200.000"))
        assertTrue(comparacion.text.contains("menos de lo que quieres guardar"))
        assertEquals(true, contexto.conversacionDeuda?.ingresosInciertos)
        assertTrue(enviar("reserva: 800 mil").text.contains("\$800.000"))
        enviar("Cancelar")
        assertNull(contexto.conversacionDeuda)
        assertEquals(70_000L, responder("Pagué 70 mil en comida", emptyMap(), emptyList(), contexto).action?.amount)
    }

    @Test fun aceptaDatosEtiquetadosJuntosYNoOfreceUsarUnaReservaInexistente() {
        val r = continuarDeuda("deuda: 700 mil; ahorros: 200 mil; reserva: 500 mil")
        assertEquals(700_000L, r.estado?.deuda)
        assertEquals(200_000L, r.estado?.ahorros)
        assertEquals(500_000L, r.estado?.reserva)
        assertTrue(r.respuesta!!.contains("no te alcanza para abonar"))
        assertTrue(r.respuesta!!.contains("necesitas guardar **\$500.000** y cuentas con **\$200.000**"))
    }

    @Test fun noTrataCuotasAmbiguasComoSaldoTotalYPermiteCambiarAUnGasto() {
        val r = continuarDeuda("Mi deuda tiene una cuota de 70000")
        assertNull(r.estado?.deuda)
        val siguiente = continuarDeuda("Pagué 70000 en comida", r.estado)
        assertNull(siguiente.estado)
        assertNull(siguiente.respuesta)
    }

    @Test fun noProponeRegistrarMontosDeSituacion() {
        for (texto in listOf("No pagué 70000", "Mi sueldo es 1500000", "Tengo ahorrado 200000", "No registres 70000 en comida")) {
            assertNull(texto, detectarMovimiento(texto, emptyList(), emptyList(), emptyList(), LEXICO_VACIO, AsesorContext(), AHORA).propuesta)
        }
    }

    private val visa = Cajita(id = "visa", nombre = "Visa Davivienda", icon = "CreditCard", tipo = "tarjeta", createdAt = "")
    private val master = Cajita(id = "master", nombre = "Mastercard Bancolombia", icon = "CreditCard", tipo = "tarjeta", createdAt = "")
    private val prestamo = Cajita(id = "prestamo", nombre = "Préstamo mamá", icon = "CreditCard", tipo = "deuda", createdAt = "")
    private val pagada = Cajita(id = "pagada", nombre = "Falabella", icon = "CreditCard", tipo = "tarjeta", createdAt = "")
    private val registradas = listOf(visa, master, prestamo, pagada)
    private val saldos = mapOf("visa" to 1_200_000L, "master" to 800_000L, "prestamo" to 500_000L, "pagada" to 0L)
    private val inicio = "Mira siento que tengo una deuda muy grande, ya viene diciembre y quiero ver como me puedo cuadrar, hoy me llega mi pago con prima pero no se si pagarlo todo"

    @Test fun muestraLoRegistradoYSumaLasTarjetasCuandoSeLasNombra() {
        val primera = continuarDeuda(inicio, null, registradas, saldos)
        assertEquals(CampoDeuda.DEUDA, primera.estado?.pendiente)
        assertTrue(primera.respuesta!!.contains("«Visa Davivienda» \$1.200.000"))
        assertTrue(primera.respuesta!!.contains("en total **\$2.500.000**"))
        assertFalse(primera.respuesta!!.contains("Falabella"))
        val r = continuarDeuda("Pues el saldo son las de mis tarjetas de credito", primera.estado, registradas, saldos)
        assertEquals(2_000_000L, r.estado?.deuda)
        assertEquals(CampoDeuda.AHORROS, r.estado?.pendiente)
        assertTrue(r.respuesta!!.contains("Tomé **\$2.000.000** del saldo registrado de tus tarjetas de crédito"))
        assertFalse(r.respuesta!!.contains("no alcancé a entender"))
    }

    @Test fun unSiALaListaYTodasMisDeudasUsanElTotal() {
        val primera = continuarDeuda(inicio, null, registradas, saldos)
        assertEquals(2_500_000L, continuarDeuda("Sí", primera.estado, registradas, saldos).estado?.deuda)
        val r = continuarDeuda("Ayúdame a pagar todas mis deudas", null, registradas, saldos)
        assertEquals(2_500_000L, r.estado?.deuda)
        assertTrue(r.respuesta!!.contains("prima"))
    }

    @Test fun deudaNombradaSolaYCifraEscritaManda() {
        assertEquals(500_000L, continuarDeuda("Me conviene pagar el préstamo mamá?", null, registradas, saldos).estado?.deuda)
        assertNull(continuarDeuda("El saldo de mis tarjetas es 3 millones", ConversacionDeuda(pendiente = CampoDeuda.DEUDA), registradas, saldos).estado?.deuda)
        assertEquals(3_000_000L, continuarDeuda("3 millones", ConversacionDeuda(pendiente = CampoDeuda.DEUDA), registradas, saldos).estado?.deuda)
    }

    @Test fun preguntaCualSiHayVariasTarjetasYAvisaSiNoHay() {
        val r = continuarDeuda("Me recomiendas pagar la tarjeta", null, registradas, saldos)
        assertNull(r.estado?.deuda)
        assertTrue(r.respuesta!!.contains("varias tarjetas"))
        assertEquals(1_200_000L, continuarDeuda("La Visa Davivienda", r.estado, registradas, saldos).estado?.deuda)
        val sin = continuarDeuda("Son las de mis tarjetas", ConversacionDeuda(pendiente = CampoDeuda.DEUDA), listOf(prestamo), saldos)
        assertNull(sin.estado?.deuda)
        assertTrue(sin.respuesta!!.contains("No tengo tarjetas de crédito con saldo registradas"))
        assertEquals(2_000_000L, continuarDeuda("La prima es 2 millones", ConversacionDeuda(deuda = 900_000, pendiente = CampoDeuda.AHORROS)).estado?.ahorros)
    }

    @Test fun sumaAhorrosYPrimaDichosEnLaMismaFrase() {
        val r = continuarDeuda("Tengo 600.000 en ahorros y espero que me llegue 1.400.000 en prima", ConversacionDeuda(deuda = 1_972_382, pendiente = CampoDeuda.AHORROS), registradas, saldos)
        assertEquals(2_000_000L, r.estado?.ahorros)
        assertEquals(CampoDeuda.RESERVA, r.estado?.pendiente)
        assertTrue(r.respuesta!!.contains("Sumé **\$600.000** de ahorros y **\$1.400.000** de prima: cuentas con **\$2.000.000**"))
        assertTrue(r.respuesta!!.contains("todavía no te llega"))
        assertFalse(r.respuesta!!.contains("no alcancé a entender"))
    }

    @Test fun leeElDineroDisponibleEnFrasesNaturales() {
        for ((texto, esperado) in listOf(
            "Tengo 600 mil ahorrados y una prima de 1,4 millones" to 2_000_000L,
            "Mis ahorros son 600 mil" to 600_000L,
            "Ahorros: 600 mil, prima: 1 millón" to 1_600_000L,
            "Tengo 2 millones en cesantías" to 2_000_000L,
        )) {
            assertEquals(texto, esperado, continuarDeuda(texto, ConversacionDeuda(deuda = 900_000, pendiente = CampoDeuda.AHORROS)).estado?.ahorros)
        }
        for (texto in listOf("Mi sueldo es 2 millones", "La cuota es 70000 y la tasa 2%")) {
            val r = continuarDeuda(texto, ConversacionDeuda(deuda = 900_000, pendiente = CampoDeuda.AHORROS))
            assertNull(texto, r.estado?.ahorros)
            assertTrue(texto, r.respuesta!!.contains("600 mil en ahorros y 1,4 millones de prima"))
        }
    }

    @Test fun responderAsesorLePasaLasDeudasRegistradas() {
        val r = responder("Pues el saldo son las de mis tarjetas de credito", saldos, registradas, AsesorContext(conversacionDeuda = ConversacionDeuda(pendiente = CampoDeuda.DEUDA)))
        assertEquals(2_000_000L, r.newContext.conversacionDeuda?.deuda)
        assertNull(r.action)
    }

    // ── Frases de situación, montos con puntos y conversaciones reabiertas ──
    private val visaSit = Cajita(id = "visa", nombre = "Visa Davivienda", icon = "CreditCard", tipo = "tarjeta", createdAt = "")
    private val masterSit = Cajita(id = "master", nombre = "Mastercard Bancolombia", icon = "CreditCard", tipo = "tarjeta", createdAt = "")
    private val deudasSit = listOf(visaSit, masterSit)
    private val saldosSit = mapOf("visa" to 1_172_382L, "master" to 800_000L)
    private val frase = "Tengo 600.000 en ahorros y espero que me llegue 1.400.000 en prima"
    private val historialSit = listOf(
        "Mira siento que tengo una deuda muy grande, ya viene diciembre y quiero ver como me puedo cuadrar y quitarme todas mis deudas, hoy me llega mi pago con prima pero no se si pagarlo todo",
        "Pues el saldo son las de mis tarjetas de credito",
    )

    @Test fun laFraseExactaNuncaProponeRegistrar() {
        val r = responder(frase, emptyMap(), emptyList(), AsesorContext())
        assertNull(r.action)
        assertNull(r.actions)
        assertTrue(r.text.contains("no registré ningún movimiento"))
        assertFalse(r.text.contains("\$600"))
        assertNull(detectarMovimiento(frase, emptyList(), emptyList(), emptyList(), LEXICO_VACIO, AsesorContext(), AHORA).propuesta)
    }

    @Test fun conDeudasRegistradasLaFraseAbreLaConsulta() {
        val r = responder(frase, saldosSit, deudasSit, AsesorContext())
        assertNull(r.action)
        assertEquals(2_000_000L, r.newContext.conversacionDeuda?.ahorros)
        assertEquals(CampoDeuda.DEUDA, r.newContext.conversacionDeuda?.pendiente)
        assertTrue(r.text.contains("no registré ningún movimiento"))
        assertTrue(r.text.contains("Sumé **\$600.000** de ahorros y **\$1.400.000** de prima"))
        assertTrue(r.text.contains("en total **\$1.972.382**"))
        val sigue = responder("Sí", saldosSit, deudasSit, r.newContext)
        assertEquals(1_972_382L, sigue.newContext.conversacionDeuda?.deuda)
        assertEquals(CampoDeuda.RESERVA, sigue.newContext.conversacionDeuda?.pendiente)
    }

    @Test fun alReabrirLaConversacionSigueEsperandoLosAhorros() {
        val estado = reconstruirConsultaDeuda(historialSit, deudasSit, saldosSit)
        assertEquals(1_972_382L, estado?.deuda)
        assertEquals(CampoDeuda.AHORROS, estado?.pendiente)
        val r = responder(frase, saldosSit, deudasSit, AsesorContext(conversacionDeuda = estado))
        assertEquals(2_000_000L, r.newContext.conversacionDeuda?.ahorros)
        assertEquals(CampoDeuda.RESERVA, r.newContext.conversacionDeuda?.pendiente)
        assertTrue(r.text.contains("Sumé **\$600.000** de ahorros y **\$1.400.000** de prima: cuentas con **\$2.000.000**"))
        assertTrue(r.text.contains("cuánto quieres guardar"))
        assertNull(r.action)
        assertNull(r.actions)
        assertTrue(responder("500 mil", saldosSit, deudasSit, r.newContext).text.contains("Puedes abonar hasta **\$1.500.000**"))
    }

    @Test fun noReconstruyeConsultasCerradasNiOtrosTemas() {
        assertNull(reconstruirConsultaDeuda(historialSit + "cancelar", deudasSit, saldosSit))
        assertNull(reconstruirConsultaDeuda(listOf("Pagué 50 mil en comida", "cuanto gaste este mes"), deudasSit, saldosSit))
        assertNull(reconstruirConsultaDeuda(historialSit + listOf("Tengo 2 millones de ahorros", "reserva 500 mil"), deudasSit, saldosSit))
    }

    @Test fun entiendeLaReservaDichaDeVariasFormas() {
        for (texto in listOf("Tengo que guardar 500 mil", "Debo dejar 500 mil", "Quiero conservar 500.000")) {
            assertEquals(texto, 500_000L, continuarDeuda(texto, ConversacionDeuda(deuda = 1_972_382, ahorros = 2_000_000, pendiente = CampoDeuda.RESERVA)).estado?.reserva)
        }
    }

    @Test fun partirConservaPuntosYComasDeLosMontos() {
        assertEquals(listOf("Tengo 600.000 en ahorros", "espero que me llegue 1.400.000 en prima"), partirEnMovimientos(frase))
        assertEquals(listOf("Gasté 1,5 millones en arriendo", "20.000 en taxi", "3.500 en pan"), partirEnMovimientos("Gasté 1,5 millones en arriendo, 20.000 en taxi y 3.500 en pan"))
        val r = detectarMovimiento("Gasté 600.000 en mercado y 1.400.000 en arriendo", emptyList(), emptyList(), emptyList(), LEXICO_VACIO, AsesorContext(), AHORA)
        assertEquals(listOf(600_000L, 1_400_000L), r.propuesta?.actions?.map { it.amount })
        assertFalse(r.propuesta!!.actions!!.any { it.description.contains("000") })
    }

    @Test fun mezclaDeMovimientoYSituacionSoloProponeElMovimiento() {
        val r = detectarMovimiento("Gasté 50.000 en comida y tengo 200.000 en Nequi", emptyList(), emptyList(), emptyList(), LEXICO_VACIO, AsesorContext(), AHORA)
        assertEquals(50_000L, r.propuesta?.action?.amount ?: r.propuesta?.actions?.firstOrNull()?.amount)
        assertTrue(r.propuesta?.actions.orEmpty().isEmpty())
    }

    @Test fun ingresosQueYaPasaronSiSeProponenYLoFuturoNo() {
        for (texto in listOf("Me pagaron la prima de 1.400.000", "Me llegó la prima de 1.400.000", "Recibí 600.000 de cesantías")) {
            val r = detectarMovimiento(texto, emptyList(), emptyList(), emptyList(), LEXICO_VACIO, AsesorContext(), AHORA)
            assertNotNull(texto, r.propuesta)
            assertEquals(texto, "ingreso", r.intent.kind)
        }
        for (texto in listOf("Tengo que pagar 500 mil de arriendo", "Me van a pagar 2 millones el viernes", "Tengo 300.000 en Nequi", "Espero 1.400.000 de prima")) {
            assertNull(texto, detectarMovimiento(texto, emptyList(), emptyList(), emptyList(), LEXICO_VACIO, AsesorContext(), AHORA).propuesta)
            val r = responder(texto, emptyMap(), emptyList(), AsesorContext())
            assertNull(texto, r.action)
            assertNull(texto, r.actions)
        }
    }

    @Test fun esConsultaDeudaYRegistroExplicito() {
        assertTrue(esConsultaDeuda("Me recomiendas pagar la tarjeta"))
        assertFalse(esConsultaDeuda("Pagué la tarjeta de crédito"))
        assertTrue(esRegistroExplicito("Ayer gasté 20 mil"))
        assertNotNull(continuarDeuda("Me recomiendas pagar la tarjeta").estado)
    }

    // ── Una conversación que suena a persona ──────────────────────────────────────────
    private val visaTasa = Cajita(id = "visa", nombre = "Visa Davivienda", icon = "CreditCard", tipo = "tarjeta", tasaEaPct = 28.5, createdAt = "")
    private val masterTasa = Cajita(id = "master", nombre = "Mastercard Bancolombia", icon = "CreditCard", tipo = "tarjeta", tasaEaPct = 24.0, createdAt = "")
    private val deudasHum = listOf(visaTasa, masterTasa)
    private val saldosHum = mapOf("visa" to 1_172_382L, "master" to 800_000L)
    private fun gasto(mes: String, monto: Long) = Transaccion(
        id = "g$mes", kind = "gasto", amountCop = monto, category = "comida", description = "mercado",
        occurredOn = "$mes-10", cuentaId = null, createdAt = "",
    )
    // AHORA es agosto de 2026: julio, junio y mayo promedian un millón; agosto va a medias y no cuenta.
    private val historialHum = listOf(gasto("2026-07", 1_200_000), gasto("2026-06", 1_000_000), gasto("2026-05", 800_000), gasto("2026-08", 9_000_000))
    private val enReserva = AsesorContext(
        conversacionDeuda = ConversacionDeuda(deuda = 1_972_382, ahorros = 2_000_000, pendiente = CampoDeuda.RESERVA, deudaIds = listOf("visa", "master"), dineroPorLlegar = true),
    )
    private val airFryer = "Eso no lo se me encantaria comprar una air fryer para regalo de mis papas que puede estar costando como 300000 entonces no se que hacer"
    private fun hablar(texto: String, contexto: AsesorContext, transacciones: List<Transaccion> = historialHum, cajitas: List<Cajita> = deudasHum) =
        responderAsesor(texto, transacciones, cajitas, saldosHum, emptyList(), LEXICO_VACIO, contexto, ahora = AHORA)

    @Test fun entiendeNoSeYLaAirFryerYProponeCuantoGuardar() {
        val r = hablar(airFryer, enReserva)
        assertFalse(r.text.contains("no alcancé a entender"))
        assertTrue(r.text, r.text.contains("Aparto **\$300.000** para la air fryer para tus papás"))
        assertTrue(r.text.contains("Tranqui, lo calculamos juntos"))
        assertTrue(r.text, r.text.contains("en un mes gastas unos **\$1.000.000**"))
        assertTrue(r.text.contains("serían **\$1.300.000**"))
        assertFalse(r.text.contains("Deuda: **"))
        assertEquals(listOf("Sí", "Cancelar"), r.suggestions)
        assertNull(r.action)
        val estado = r.newContext.conversacionDeuda!!
        assertEquals(CampoDeuda.RESERVA, estado.pendiente)
        assertEquals(1_300_000L, estado.reservaSugerida)
        assertEquals(listOf(CompromisoDeuda("la air fryer para tus papás", 300_000)), estado.compromisos)

        val final = hablar("Sí", r.newContext)
        assertEquals(1_300_000L, final.newContext.conversacionDeuda?.reserva)
        assertNull(final.newContext.conversacionDeuda?.pendiente)
        assertTrue(final.text, final.text.contains("Guardas **\$1.300.000**: **\$1.000.000** para tus gastos y **\$300.000** de la air fryer para tus papás"))
        assertTrue(final.text.contains("Puedes abonar hasta **\$700.000**"))
        assertTrue(final.text.contains("Te quedarían **\$1.272.382** por pagar"))
        assertTrue(final.text, final.text.contains("Empieza por «Visa Davivienda», que es la que más interés cobra (28,5% E.A.)"))
        assertTrue(final.text.contains("Espera a que ese pago esté en tu cuenta"))
        assertEquals(listOf("Terminar consulta"), final.suggestions)
    }

    @Test fun sinGastosGuiaElCalculoYSumaLaCompra() {
        val r = hablar(airFryer, enReserva, transacciones = emptyList())
        assertTrue(r.text.contains("Piensa en lo que gastas en un mes normal"))
        assertTrue(r.text.contains("Después le sumo **\$300.000** de la air fryer para tus papás"))
        assertEquals(listOf("No sé", "Cancelar"), r.suggestions)
        assertEquals(1_300_000L, hablar("1 millón", r.newContext, transacciones = emptyList()).newContext.conversacionDeuda?.reserva)
    }

    @Test fun corrigeElPrecioDeLaCompraSinApartarlaDosVeces() {
        val r = hablar(airFryer, enReserva)
        for (correccion in listOf("La air fryer cuesta 250 mil", "mejor cuesta 250000")) {
            val c = hablar(correccion, r.newContext)
            assertEquals(correccion, listOf(CompromisoDeuda("la air fryer para tus papás", 250_000)), c.newContext.conversacionDeuda?.compromisos)
            assertEquals(correccion, 1_250_000L, c.newContext.conversacionDeuda?.reservaSugerida)
            assertTrue(correccion, c.text.contains("Corregí el precio de la air fryer para tus papás"))
        }
    }

    @Test fun confirmaSoloElDatoNuevo() {
        val r = continuarDeuda("1 millón", ConversacionDeuda(deuda = 900_000, pendiente = CampoDeuda.AHORROS))
        assertTrue(r.respuesta!!.contains("Perfecto, cuentas con **\$1.000.000**."))
        assertFalse(r.respuesta!!.contains("Deuda: **"))
        assertTrue(r.respuesta!!.contains("Última pregunta"))
    }

    @Test fun alTerminarOtraPreguntaSaleDeLaConsulta() {
        val final = hablar("500 mil", enReserva, transacciones = emptyList())
        assertNull(final.newContext.conversacionDeuda?.pendiente)
        val otra = hablar("cuanto gaste en comida este mes", final.newContext)
        assertNull(otra.newContext.conversacionDeuda)
        assertFalse(otra.text.contains("Listo, con tus números"))
        assertTrue(hablar("quiero guardar 600 mil", final.newContext, transacciones = emptyList()).text.contains("Guardas **\$600.000**"))
        val termina = hablar("Terminar consulta", final.newContext, transacciones = emptyList())
        assertNull(termina.newContext.conversacionDeuda)
        assertTrue(termina.text.contains("Cerramos la consulta"))
    }

    @Test fun sinTasasAconsejaIgual() {
        val sinTasa = listOf(visaTasa.copy(tasaEaPct = null), masterTasa.copy(tasaEaPct = null))
        val final = hablar("500 mil", enReserva, transacciones = emptyList(), cajitas = sinTasa)
        assertTrue(final.text.contains("Si registras la tasa de cada tarjeta en Deudas, te digo cuál es"))
    }

    @Test fun valeNoEsUnaCompra() {
        assertNull(continuarDeuda("vale, 500 mil", ConversacionDeuda(deuda = 900_000, ahorros = 2_000_000, pendiente = CampoDeuda.RESERVA)).estado?.compromisos)
    }

    // ── Aclaraciones a mitad de la consulta y preguntas aparte ───────────────────────
    private val prestamoAcl = Cajita(id = "prestamo", nombre = "Préstamo mamá", icon = "CreditCard", tipo = "deuda", createdAt = "")
    private val saldosAcl = mapOf("visa" to 1_172_382L, "master" to 800_000L, "prestamo" to 500_000L)
    private val primeroAcl = "Mira siento que tengo una deuda muy grande, ya viene diciembre y quiero ver como me puedo cuadrar y quitarme todas mis deudas, hoy me llega mi pago con prima pero no se si pagarlo todo"

    @Test fun sonLasDeMisTarjetasConfirmaEnVezDeNoEntender() {
        val inicio = responder(primeroAcl, saldosAcl, deudasSit, AsesorContext())
        assertEquals(1_972_382L, inicio.newContext.conversacionDeuda?.deuda)
        assertEquals(CampoDeuda.AHORROS, inicio.newContext.conversacionDeuda?.pendiente)
        val r = responder("Pues el saldo son las de mis tarjetas de credito", saldosAcl, deudasSit, inicio.newContext)
        assertFalse(r.text.contains("no alcancé a entender"))
        assertTrue(r.text, r.text.contains("Sí, ya estoy usando el saldo de tus tarjetas de crédito: **\$1.972.382**"))
        assertTrue(r.text.contains("¿Con cuánto dinero cuentas"))
        assertFalse(r.sinRespuestaPropia)
        assertEquals(CampoDeuda.AHORROS, r.newContext.conversacionDeuda?.pendiente)
    }

    @Test fun soloMisTarjetasCambiaLaDeudaSiHabiaUnPrestamo() {
        val cajitas = deudasSit + prestamoAcl
        val inicio = responder(primeroAcl, saldosAcl, cajitas, AsesorContext())
        assertEquals(2_472_382L, inicio.newContext.conversacionDeuda?.deuda)
        val r = responder("Pues el saldo son las de mis tarjetas de credito", saldosAcl, cajitas, inicio.newContext)
        assertTrue(r.text.contains("Listo, ahora tomo solo tus tarjetas de crédito"))
        assertEquals(1_972_382L, r.newContext.conversacionDeuda?.deuda)
        assertEquals(listOf("visa", "master"), r.newContext.conversacionDeuda?.deudaIds)
        assertEquals(CampoDeuda.AHORROS, r.newContext.conversacionDeuda?.pendiente)
    }

    @Test fun unaPreguntaAparteVaALaIASinPerderLaConsulta() {
        val contexto = AsesorContext(conversacionDeuda = ConversacionDeuda(deuda = 1_972_382, pendiente = CampoDeuda.AHORROS))
        val r = responder("Eres una IA?", saldosAcl, deudasSit, contexto)
        assertTrue(r.sinRespuestaPropia)
        assertTrue(r.text.contains("¿Con cuánto dinero cuentas"))
        assertEquals(CampoDeuda.AHORROS, r.newContext.conversacionDeuda?.pendiente)
        val sigue = responder("Seguir con mi consulta", saldosAcl, deudasSit, r.newContext)
        assertTrue(sigue.text.contains("Dale, sigamos."))
        assertFalse(sigue.sinRespuestaPropia)
        assertEquals(CampoDeuda.AHORROS, sigue.newContext.conversacionDeuda?.pendiente)
    }
}
