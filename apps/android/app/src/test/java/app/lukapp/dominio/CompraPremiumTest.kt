package app.lukapp.dominio

import com.android.billingclient.api.BillingClient.BillingResponseCode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CompraPremiumTest {
    private fun fase(precio: String, recurrencia: Int, micros: Long = 14_900_000_000, periodo: String = "P1M") =
        FasePrecio(precio, micros, periodo, recurrencia)

    private val baseMensual = OfertaPremium("mensual", null, "tok-mensual", listOf(fase("$14.900", RECURRENCIA_INFINITA)))
    private val pruebaMensual = OfertaPremium(
        "mensual", "prueba-7-dias", "tok-prueba",
        listOf(fase("Gratis", 3, micros = 0, periodo = "P1W"), fase("$14.900", RECURRENCIA_INFINITA)),
    )
    private val baseAnual = OfertaPremium("anual", null, "tok-anual", listOf(fase("$149.000", RECURRENCIA_INFINITA, periodo = "P1Y")))

    @Test fun conVariasOfertasSeTomaLaBaseSinOferta() {
        assertEquals(baseMensual, elegirOferta(listOf(pruebaMensual, baseMensual, baseAnual), "mensual"))
    }

    @Test fun siSoloHayUnaOfertaSeTomaAunqueTengaPrueba() {
        assertEquals(pruebaMensual, elegirOferta(listOf(pruebaMensual, baseAnual), "mensual"))
    }

    @Test fun variasOfertasSinBaseTomaLaPrimera() {
        val otra = pruebaMensual.copy(idOferta = "descuento", token = "tok-desc")
        assertEquals(pruebaMensual, elegirOferta(listOf(pruebaMensual, otra), "mensual"))
    }

    @Test fun planSinOfertasOSinTokenNoSeElige() {
        assertNull(elegirOferta(listOf(baseAnual), "mensual"))
        assertNull(elegirOferta(listOf(baseMensual.copy(token = " ")), "mensual"))
    }

    @Test fun elPrecioMostradoEsElQueSeRepiteNoLaPrueba() {
        assertEquals("$14.900", precioMostrado(pruebaMensual))
        assertEquals("$149.000", precioMostrado(baseAnual))
    }

    @Test fun sinFaseInfinitaSeUsaLaUltimaYSinFasesNoHayPrecio() {
        val prepago = OfertaPremium("mensual", null, "t", listOf(fase("$10.000", 2), fase("$12.000", 3)))
        assertEquals("$12.000", precioMostrado(prepago))
        assertNull(precioMostrado(prepago.copy(fases = emptyList())))
        assertNull(precioMostrado(prepago.copy(fases = listOf(fase("  ", RECURRENCIA_INFINITA)))))
    }

    @Test fun opcionesEnOrdenMensualYAnualConElPrecioDeGoogle() {
        val opciones = opcionesDeCompra(listOf(baseAnual, pruebaMensual, baseMensual))
        assertEquals(listOf(PlanPremium.MENSUAL, PlanPremium.ANUAL), opciones.map { it.plan })
        assertEquals(listOf("$14.900", "$149.000"), opciones.map { it.precio })
        assertEquals(listOf("tok-mensual", "tok-anual"), opciones.map { it.tokenOferta })
        assertEquals(listOf("/mes", "/año"), opciones.map { it.plan.sufijo })
    }

    @Test fun unPlanQueFaltaEnPlayNoSaleYSinNadaLaListaQuedaVacia() {
        assertEquals(listOf(PlanPremium.ANUAL), opcionesDeCompra(listOf(baseAnual)).map { it.plan })
        assertTrue(opcionesDeCompra(emptyList()).isEmpty())
    }

    @Test fun losCodigosSonLosDePlay() {
        assertEquals(BillingResponseCode.SERVICE_DISCONNECTED, CodigoPlay.SERVICIO_DESCONECTADO)
        assertEquals(BillingResponseCode.FEATURE_NOT_SUPPORTED, CodigoPlay.FUNCION_NO_SOPORTADA)
        @Suppress("DEPRECATION")
        assertEquals(BillingResponseCode.SERVICE_TIMEOUT, CodigoPlay.SERVICIO_SIN_RESPUESTA)
        assertEquals(BillingResponseCode.OK, CodigoPlay.OK)
        assertEquals(BillingResponseCode.USER_CANCELED, CodigoPlay.CANCELADO)
        assertEquals(BillingResponseCode.SERVICE_UNAVAILABLE, CodigoPlay.SERVICIO_NO_DISPONIBLE)
        assertEquals(BillingResponseCode.BILLING_UNAVAILABLE, CodigoPlay.FACTURACION_NO_DISPONIBLE)
        assertEquals(BillingResponseCode.ITEM_UNAVAILABLE, CodigoPlay.PRODUCTO_NO_DISPONIBLE)
        assertEquals(BillingResponseCode.DEVELOPER_ERROR, CodigoPlay.ERROR_DESARROLLADOR)
        assertEquals(BillingResponseCode.ERROR, CodigoPlay.ERROR)
        assertEquals(BillingResponseCode.ITEM_ALREADY_OWNED, CodigoPlay.YA_LO_TIENE)
        assertEquals(BillingResponseCode.ITEM_NOT_OWNED, CodigoPlay.NO_LO_TIENE)
        assertEquals(BillingResponseCode.NETWORK_ERROR, CodigoPlay.ERROR_RED)
    }

    @Test fun cancelarYaTenerloYOkNoSonErrores() {
        assertNull(mensajeRespuestaPlay(CodigoPlay.OK))
        assertNull(mensajeRespuestaPlay(CodigoPlay.CANCELADO))
        assertNull(mensajeRespuestaPlay(CodigoPlay.YA_LO_TIENE))
    }

    @Test fun cadaFalloTieneUnTextoClaroEnEspanol() {
        assertTrue(mensajeRespuestaPlay(CodigoPlay.ERROR_RED)!!.contains("internet"))
        assertTrue(mensajeRespuestaPlay(CodigoPlay.SERVICIO_NO_DISPONIBLE)!!.contains("Google Play no respondió"))
        assertTrue(mensajeRespuestaPlay(CodigoPlay.SERVICIO_DESCONECTADO)!!.contains("Google Play no respondió"))
        assertTrue(mensajeRespuestaPlay(CodigoPlay.FACTURACION_NO_DISPONIBLE)!!.contains("no puede cobrar"))
        assertEquals(TEXTO_COMPRA_NO_DISPONIBLE, mensajeRespuestaPlay(CodigoPlay.PRODUCTO_NO_DISPONIBLE))
        assertEquals(TEXTO_COMPRA_NO_DISPONIBLE, mensajeRespuestaPlay(CodigoPlay.ERROR_DESARROLLADOR))
        assertTrue(mensajeRespuestaPlay(999)!!.contains("No se pudo completar la compra"))
    }

    @Test fun soloLosFallosPasajerosSeReintentan() {
        assertTrue(esReintentable(CodigoPlay.SERVICIO_DESCONECTADO))
        assertTrue(esReintentable(CodigoPlay.ERROR_RED))
        assertFalse(esReintentable(CodigoPlay.FACTURACION_NO_DISPONIBLE))
        assertFalse(esReintentable(CodigoPlay.CANCELADO))
    }

    @Test fun sha256HexEnMinusculas() {
        assertEquals("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855", sha256Hex(""))
        assertEquals("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", sha256Hex("abc"))
        val id = sha256Hex("6f1c2d3e-4b5a-4c6d-8e7f-001122334455")
        assertEquals(64, id.length)
        assertEquals(id.lowercase(), id)
    }

    @Test fun elIdDeCuentaSigueSiendoElMismoPrefijo() {
        assertEquals(sha256Hex("abc").take(20), idDeCuenta("abc"))
    }

    @Test fun verificacionActivaYPendiente() {
        assertEquals(ResultadoVerificacion.Activa, leerVerificacion(200, """{"ok":true,"estado":"activa"}"""))
        assertEquals(ResultadoVerificacion.Pendiente, leerVerificacion(200, """{"ok":true,"estado":"pendiente"}"""))
    }

    @Test fun elErrorDelServidorSeMuestraTalCual() {
        assertEquals(
            ResultadoVerificacion.Fallo("Esta compra pertenece a otra cuenta de LukApp."),
            leerVerificacion(409, """{"error":"Esta compra pertenece a otra cuenta de LukApp."}"""),
        )
    }

    @Test fun respuestasRarasNoActivanPremium() {
        val fallo = ResultadoVerificacion.Fallo(TEXTO_VERIFICACION_FALLIDA)
        assertEquals(fallo, leerVerificacion(500, "<html>caído</html>"))
        assertEquals(fallo, leerVerificacion(200, """{"ok":"true","estado":"activa"}"""))
        assertEquals(fallo, leerVerificacion(200, """{"ok":false,"estado":"activa"}"""))
        assertEquals(fallo, leerVerificacion(200, """{"ok":true,"estado":"cancelada"}"""))
        assertEquals(fallo, leerVerificacion(200, ""))
        assertEquals(fallo, leerVerificacion(400, """{"error":"   "}"""))
    }

    @Test fun administrarSoloParaPremiumDeGoogle() {
        assertFalse(administraEnPlay(esPremium = false, origenServidor = "google_play", suscritoEnPlay = true))
        assertTrue(administraEnPlay(esPremium = true, origenServidor = "google_play", suscritoEnPlay = false))
        assertTrue(administraEnPlay(esPremium = true, origenServidor = "Google", suscritoEnPlay = false))
        // El servidor manda: quien pagó en la web o tiene un regalo no administra nada en Play.
        assertFalse(administraEnPlay(esPremium = true, origenServidor = "wompi", suscritoEnPlay = true))
        assertFalse(administraEnPlay(esPremium = true, origenServidor = "manual", suscritoEnPlay = true))
        // Sin origen del servidor, decide lo que Play ve en este teléfono.
        assertTrue(administraEnPlay(esPremium = true, origenServidor = null, suscritoEnPlay = true))
        assertFalse(administraEnPlay(esPremium = true, origenServidor = null, suscritoEnPlay = false))
    }

    @Test fun laUrlDeAdministrarApuntaALaSuscripcionDeLukApp() {
        assertEquals(
            "https://play.google.com/store/account/subscriptions?sku=lukapp_premium&package=lukApp.App",
            URL_ADMINISTRAR_SUSCRIPCION,
        )
    }

    @Test fun losTextosParaLaPersona() {
        assertEquals("La compra de Premium no está disponible en este momento.", TEXTO_COMPRA_NO_DISPONIBLE)
        assertEquals("Se renueva automáticamente. Cancélalo cuando quieras desde Google Play.", TEXTO_RENOVACION)
        assertEquals("¡Ya eres Premium! 💜", TEXTO_YA_ERES_PREMIUM)
        assertFalse(listOf(TEXTO_COMPRA_NO_DISPONIBLE, TEXTO_RENOVACION, TEXTO_PAGO_PENDIENTE, TEXTO_VERIFICACION_FALLIDA).any { "web" in it.lowercase() })
    }

    @Test fun ocupadaSoloMientrasPagaOVerifica() {
        assertTrue(EstadoCompra.Pagando.ocupada)
        assertTrue(EstadoCompra.Verificando.ocupada)
        assertFalse(EstadoCompra.Libre.ocupada)
        assertFalse(EstadoCompra.Error("x").ocupada)
    }

    @Test fun elOrigenDeLaSuscripcionSeLeeDelPlan() {
        val plan = leerPlanBeneficios("""{"codigo":"premium","beneficiosPremium":[],"suscripcion":{"ciclo":"mensual","venceEn":"2026-12-30T00:00:00Z","origen":"google_play"}}""")
        assertEquals("google_play", plan?.suscripcion?.origen)
        val sinOrigen = leerPlanBeneficios("""{"codigo":"premium","beneficiosPremium":[],"suscripcion":{"ciclo":"mensual","venceEn":"2026-12-30T00:00:00Z"}}""")
        assertNull(sinOrigen?.suscripcion?.origen)
    }
}
