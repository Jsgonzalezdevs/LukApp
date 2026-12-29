package app.lukapp.dominio

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Paridad con lo que el cliente web hace con las respuestas visuales del Asesor:
 * `bloquesAsesor` (casos de `resolverBloquesAsesor.test.ts` y `hallazgoAsesor.test.ts`
 * que tocan funciones del cliente), `RespuestaAsesor.sugerencias.test.tsx` y `AsesorView.test.tsx`.
 */
class BloquesAsesorTest {
    private fun json(texto: String): JsonElement = Json.parseToJsonElement(texto)

    private val hallazgo = HallazgoAsesor(
        id = "concentracion:salud:2026-11", tono = TonoAsesor.NEUTRAL,
        titulo = "Salud se llevó el 92 % de tus gastos", detalle = "Casi todo lo que salió fue a una sola categoría.",
        pregunta = "Ayúdame a ponerle tope a Salud",
    )

    // ------------------------------------------------- respuesta guardada ---

    @Test fun laRespuestaVisualSobreviveAlViajePorLaBaseDeDatos() {
        val bloques = listOf(
            BloqueAsesor.Cifras("noviembre 2026", 750_000, 369_933, 380_067),
            BloqueAsesor.Alerta(TonoAsesor.ATENTO, "Ojo", "Gastaste todo lo que entró."),
        )
        val guardado = serializarRespuestaVisual(RespuestaVisualAsesor("Mes justo.", bloques))
        assertEquals(RespuestaVisualAsesor("Mes justo.", bloques), leerRespuestaVisual(guardado))
    }

    @Test fun unaRespuestaSinBloquesSeGuardaComoTextoNormal() {
        assertEquals("Hola", serializarRespuestaVisual(RespuestaVisualAsesor("Hola")))
        assertNull(leerRespuestaVisual("Hola"))
    }

    @Test fun seguimientosYHallazgoSobrevivenAlViajeJuntos() {
        val conPropuesta = hallazgo.copy(propuesta = PropuestaSugeridaAsesor.Presupuesto("Salud", 50_000))
        val r = RespuestaVisualAsesor("Hola", seguimientos = listOf("¿Y el mes pasado?"), hallazgo = conPropuesta)
        assertEquals(r, leerRespuestaVisual(serializarRespuestaVisual(r)))
    }

    @Test fun leeLoQueGuardoLaWebYDescartaLoQueNoEstaEnElCatalogo() {
        val guardado = """{"formato":"luki-bloques-v1","texto":"Vas bien.","bloques":[
            {"tipo":"barras_categorias","periodo":"noviembre 2026","items":[{"nombre":"Salud","valorCop":340000},{"nombre":"Comida","valorCop":13400}]},
            {"tipo":"tendencia","items":[{"mes":"2026-10","ingresosCop":750000,"gastosCop":70000,"balanceCop":680000,"etiqueta":"oct 26"},{"mes":"2026-11","ingresosCop":750000,"gastosCop":359400,"balanceCop":390600,"etiqueta":"nov 26"}]},
            {"tipo":"html","contenido":"<script>"},
            {"tipo":"accion","etiqueta":"Ver mis topes","seccion":"mes"}]}"""
        val r = leerRespuestaVisual(guardado)!!
        assertEquals("Vas bien.", r.texto)
        assertEquals(3, r.bloques.size)
        assertEquals(listOf("Salud", "Comida"), (r.bloques[0] as BloqueAsesor.BarrasCategorias).items.map { it.nombre })
        assertEquals(listOf("oct 26", "nov 26"), (r.bloques[1] as BloqueAsesor.Tendencia).items.map { it.etiqueta })
        assertEquals(BloqueAsesor.Accion("Ver mis topes", SeccionAccionAsesor.MES), r.bloques[2])
    }

    @Test fun otroFormatoOJsonDanadoNoSeLeeComoVisual() {
        assertNull(leerRespuestaVisual("""{"formato":"otro","texto":"x","bloques":[]}"""))
        assertNull(leerRespuestaVisual("""{"formato":"luki-bloques-v1","texto":"""))
    }

    // ------------------------------------------------------------ bloques ---

    @Test fun lasCifrasExigenLosTresNumerosYNoAceptanTexto() {
        assertNull(validarBloque(json("""{"tipo":"cifras","periodo":"x","ingresosCop":"750000","gastosCop":1,"balanceCop":1}""")))
        assertEquals(BloqueAsesor.Cifras("x", 750_000, 2, -1), validarBloque(json("""{"tipo":"cifras","periodo":"x","ingresosCop":749999.6,"gastosCop":2,"balanceCop":-1}""")))
    }

    @Test fun losSaldosDeHoySeLeenYSobrevivenAlGuardado() {
        val bloque = validarBloque(json("""{"tipo":"saldos_cuentas","totalCop":1500000,"items":[{"nombre":"Nequi","grupo":"cuenta","saldoCop":1200000},{"nombre":"Viaje","grupo":"ahorro","saldoCop":300000},{"nombre":"Dañada","saldoCop":"1"}]}"""))
        assertEquals(BloqueAsesor.SaldosCuentas(1_500_000, listOf(SaldoCuentaAsesor("Nequi", false, 1_200_000), SaldoCuentaAsesor("Viaje", true, 300_000))), bloque)
        val r = RespuestaVisualAsesor("Hoy tienes **$ 1.500.000** en total.", listOf(bloque!!))
        assertEquals(r, leerRespuestaVisual(serializarRespuestaVisual(r)))
        assertNull(validarBloque(json("""{"tipo":"saldos_cuentas","totalCop":0,"items":[]}""")))
    }

    @Test fun unaTendenciaDeUnSoloMesNoSeMuestraYUnaAccionSinSeccionConocidaTampoco() {
        assertNull(validarBloque(json("""{"tipo":"tendencia","items":[{"mes":"2026-11","etiqueta":"nov 26"}]}""")))
        assertNull(validarBloque(json("""{"tipo":"accion","etiqueta":"Ir","seccion":"superadmin"}""")))
        assertEquals(TonoAsesor.NEUTRAL, (validarBloque(json("""{"tipo":"alerta","tono":"raro","titulo":"T","detalle":"D"}""")) as BloqueAsesor.Alerta).tono)
    }

    @Test fun nuncaPasaDeTresBloques() {
        val alerta = """{"tipo":"alerta","tono":"bien","titulo":"T","detalle":"D"}"""
        assertEquals(MAX_BLOQUES_ASESOR, validarBloques(json("[$alerta,$alerta,$alerta,$alerta]")).size)
    }

    // -------------------------------------------------------- seguimientos ---

    @Test fun seguimientosRecortadosSinRepetidosSinTecnicismosYSinLaPreguntaQueYaHizo() {
        val crudo = json("""["¿Cómo bajo lo de Salud?","¿como bajo lo de salud","Dame mi resumen","¿Qué es Supabase?","Ayúdame a crear una meta","Otra más"]""")
        assertEquals(listOf("¿Cómo bajo lo de Salud?", "Ayúdame a crear una meta", "Otra más"), validarSeguimientos(crudo, listOf("Dame mi resumen")))
    }

    @Test fun seguimientosQuitanVinetasYDescartanLosMuyCortos() {
        assertEquals(listOf("¿Y el mes pasado?"), validarSeguimientos(json("""["- ¿Y el mes pasado?","ok",3]""")))
    }

    // ----------------------------------------------------------- propuestas ---

    @Test fun aceptaLaPropuestaDelModeloSoloSiEstaCompleta() {
        assertEquals(PropuestaSugeridaAsesor.Presupuesto("Comida", 300_000), validarPropuestaSugerida(json("""{"tipo":"presupuesto","categoria":"Comida","montoCop":300000.4}""")))
        assertEquals(PropuestaSugeridaAsesor.Meta("Viaje", 2_000_000, null), validarPropuestaSugerida(json("""{"tipo":"meta","nombre":"Viaje","objetivoCop":2000000,"fechaObjetivo":"pronto"}""")))
        assertNull(validarPropuestaSugerida(json("""{"tipo":"presupuesto","categoria":"Comida","montoCop":-5}""")))
        assertNull(validarPropuestaSugerida(json("""{"tipo":"borrar_todo"}""")))
    }

    @Test fun laCategoriaPropuestaSeTraduceASuClaveOSeDescarta() {
        val catalogo = hacerCatalogo(emptyList())
        val salud = catalogo.lista.first { normalizarPreguntaAsesor(it.nombre) == "salud" }
        assertEquals(PropuestaAsesor.Presupuesto(salud.clave, 50_000), convertirPropuestaSugerida(PropuestaSugeridaAsesor.Presupuesto("SALUD", 50_000), catalogo))
        assertNull(convertirPropuestaSugerida(PropuestaSugeridaAsesor.Presupuesto("Criptomonedas", 50_000), catalogo))
        assertEquals(PropuestaAsesor.Meta("Viaje", 1, null), convertirPropuestaSugerida(PropuestaSugeridaAsesor.Meta("Viaje", 1, null), catalogo))
    }

    @Test fun elBotonDeLaPropuestaDiceQueCreaYCuanto() {
        assertEquals("Crear tope de $50.000", etiquetaPropuesta(PropuestaSugeridaAsesor.Presupuesto("Salud", 50_000)))
        assertEquals("Crear meta «Fondo de emergencia»", etiquetaPropuesta(PropuestaSugeridaAsesor.Meta("Fondo de emergencia", 700_000, null)))
    }

    @Test fun alGuardarDiceDondeQuedo() {
        assertEquals("✅ Guardado. Puedes verlo en Mes → Topes de gasto.", textoPropuestaGuardada(PropuestaAsesor.Presupuesto("transporte", 400_000)))
        assertEquals("✅ Guardado. Puedes verlo en Dinero → Metas de ahorro.", textoPropuestaGuardada(PropuestaAsesor.Meta("Viaje", 1, null)))
    }

    // ------------------------------------------------------------ hallazgos ---

    @Test fun elHallazgoNecesitaIdTituloYDetalleYSuEtiquetaSaleDelTono() {
        assertNull(validarHallazgo(json("""{"id":"x","titulo":"T"}""")))
        val h = validarHallazgo(json("""{"id":"concentracion:salud:2026-11","tono":"neutral","titulo":"Salud se llevó el 92 % de tus gastos","detalle":"Casi todo lo que salió fue a una sola categoría.","pregunta":"Ayúdame a ponerle tope a Salud"}"""))
        assertEquals(hallazgo, h)
        assertEquals("Algo que noté", etiquetaTono(h!!.tono))
        assertEquals("Ojo con esto", etiquetaTono(TonoAsesor.ATENTO))
        assertEquals("Buenas noticias", etiquetaTono(TonoAsesor.BIEN))
    }

    @Test fun elResumenInicialTraeComoMuchoTresHallazgos() {
        val uno = """{"id":"a","titulo":"T","detalle":"D"}"""
        assertEquals(3, validarHallazgos(json("[$uno,$uno,$uno,$uno,{\"id\":\"\"}]")).size)
    }

    // ------------------------------------------------ reglas de la pantalla ---

    @Test fun elResumenYLosAnalisisVanALaIA() {
        assertTrue(pideAnalisisIA("Dime mi resumen"))
        assertTrue(pideAnalisisIA("¿Cómo voy este mes?"))
        assertTrue(pideAnalisisIA("Analiza mis gastos"))
        assertFalse(pideAnalisisIA("Cuéntame algo sobre el ahorro"))
    }

    @Test fun laPreguntaDeUnHallazgoSeReconoceParaMandarlaALaIA() {
        assertTrue(esPreguntaDeHallazgo("Ayúdame a ponerle tope a Salud", listOf(null, hallazgo)))
        assertFalse(esPreguntaDeHallazgo("Dame mi resumen", listOf(hallazgo)))
        assertFalse(esPreguntaDeHallazgo("x", listOf(hallazgo.copy(pregunta = null))))
    }

    @Test fun losPasosDeEsperaSonLosDeLaWeb() {
        assertEquals(5, PASOS_PENSANDO.size)
        assertEquals("Leyendo tu pregunta…", PASOS_PENSANDO.first())
        assertEquals("Preparando tu respuesta…", PASOS_PENSANDO.last())
    }

    @Test fun lasCategoriasDeLasBarrasVanConMayusculaInicial() {
        assertEquals("Salud", capitalizarPalabras("salud"))
        assertEquals("Comida Rápida", capitalizarPalabras("comida rápida"))
    }

    // ------------------------------------------------------ texto que se escribe ---

    @Test fun losTrozosSonComoElSplitDeLaWeb() {
        assertEquals(listOf("Uno", " ", "dos"), trozosEscritura("Uno dos"))
        assertEquals(listOf("", " ", "a", " ", ""), trozosEscritura(" a "))
        assertEquals(listOf(""), trozosEscritura(""))
    }

    @Test fun unaRespuestaLargaNoTardaMasDeUnSegundoYMedio() {
        assertEquals(1, pasoEscritura(9))
        assertEquals(4, pasoEscritura(200))
        assertTrue(ceilDiv(200, pasoEscritura(200)) * MS_TIC_ESCRITURA <= 1_600 + MS_TIC_ESCRITURA)
    }

    @Test fun unasNegrillasAMedioEscribirNoMuestranAsteriscosSueltos() {
        val trozos = trozosEscritura("Vas **muy bien** este mes.")
        assertEquals("Vas **muy**", textoParcial(trozos, 3))
        assertEquals("Vas **muy bien** este mes.", textoParcial(trozos, trozos.size))
    }

    // -------------------------------------------------------------- markdown ---

    @Test fun lasNegrillasSePintanSinAsteriscos() {
        val s = segmentosMarkdown("Tu rubro más alto fue **Salud**, ojo.")
        assertEquals("Tu rubro más alto fue Salud, ojo.", s.joinToString("") { it.texto })
        assertEquals(listOf("Salud"), s.filter { it.negrilla }.map { it.texto })
    }

    @Test fun unaListaSaleConVinetas() {
        assertEquals("• Uno\n• *dos*".replace("*", ""), segmentosMarkdown("- Uno\n- *dos*").joinToString("") { it.texto })
        assertTrue(segmentosMarkdown("- Uno\n- *dos*").any { it.cursiva && it.texto == "dos" })
    }

    private fun ceilDiv(a: Int, b: Int) = (a + b - 1) / b
}
