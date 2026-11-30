package app.lukapp.dominio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BeneficiosPremiumTest {
    private val cuerpoRegalo = """
        {"codigo":"premium","nombre":"Premium","beneficios":[],
         "suscripcion":{"ciclo":"cortesia","venceEn":"2026-12-23T04:59:00Z"},
         "beneficiosPremium":[
           {"clave":"dictado","titulo":"Registros por voz","detalle":"al mes","tipoValor":"cupo","limite":300,"activo":true},
           {"clave":"asesor_ia","titulo":"Asesor IA","detalle":"consultas al mes","tipoValor":"cupo","limite":null,"activo":true},
           {"clave":"pulso_premium","titulo":"Pulso Premium","detalle":"","tipoValor":"incluido","limite":null,"activo":true},
           {"clave":"extracto","titulo":"Extractos","detalle":"al mes","tipoValor":"cupo","limite":5,"activo":false}
         ]}
    """.trimIndent()

    @Test fun leeElPlanConSuRegalo() {
        val plan = leerPlanBeneficios(cuerpoRegalo)!!
        assertTrue(plan.esPremium)
        assertTrue(plan.esRegalo)
        assertEquals("2026-12-23T04:59:00Z", plan.suscripcion?.venceEn)
        assertEquals(4, plan.beneficiosPremium.size)
    }

    @Test fun soloSeMuestranLosActivos() {
        val plan = leerPlanBeneficios(cuerpoRegalo)!!
        assertEquals(listOf("dictado", "asesor_ia", "pulso_premium"), plan.activos.map { it.clave })
    }

    @Test fun elCupoEnGrande() {
        val (dictado, asesor, pulso) = leerPlanBeneficios(cuerpoRegalo)!!.activos
        assertEquals("300", valorEnGrande(dictado))
        assertEquals("Sin límite", valorEnGrande(asesor))
        assertEquals("Incluido", valorEnGrande(pulso))
        assertEquals("1.500", valorEnGrande(dictado.copy(limite = 1500)))
    }

    @Test fun unPlanPagadoNoEsRegalo() {
        val plan = leerPlanBeneficios("""{"codigo":"premium","beneficiosPremium":[],"suscripcion":{"ciclo":"anual","venceEn":"2027-01-01T00:00:00Z"}}""")!!
        assertTrue(plan.esPremium)
        assertFalse(plan.esRegalo)
    }

    @Test fun elPlanNormalNoTraeSuscripcion() {
        val plan = leerPlanBeneficios("""{"codigo":"normal","beneficiosPremium":[],"suscripcion":null}""")!!
        assertFalse(plan.esPremium)
        assertNull(plan.suscripcion)
        assertNull(leerPlanBeneficios("""{"codigo":"normal","beneficiosPremium":[]}""")!!.suscripcion)
    }

    @Test fun sinCodigoOSinListaEsError() {
        assertNull(leerPlanBeneficios("""{"codigo":"oro","beneficiosPremium":[]}"""))
        assertNull(leerPlanBeneficios("""{"beneficiosPremium":[]}"""))
        assertNull(leerPlanBeneficios("""{"codigo":"premium"}"""))
        assertNull(leerPlanBeneficios("""{"codigo":"premium","beneficiosPremium":{}}"""))
        assertNull(leerPlanBeneficios(""))
        assertNull(leerPlanBeneficios("no es json"))
        assertNull(leerPlanBeneficios("[]"))
    }

    @Test fun unBeneficioRaroSeSaltaSinTumbarLaPagina() {
        val plan = leerPlanBeneficios(
            """{"codigo":"premium","beneficiosPremium":[
                 42, {"titulo":"Sin clave","activo":true}, {"clave":"dictado","activo":true},
                 {"clave":"extracto","titulo":"Extractos","activo":"true"},
                 {"clave":"insights_ia","titulo":"Ideas","tipoValor":"raro","limite":"10","activo":true}
               ]}""",
        )!!
        assertEquals(listOf("extracto", "insights_ia"), plan.beneficiosPremium.map { it.clave })
        // `"true"` como texto no enciende nada.
        assertEquals(listOf("insights_ia"), plan.activos.map { it.clave })
        val ideas = plan.activos.single()
        assertEquals("cupo", ideas.tipoValor)
        assertNull(ideas.limite)
    }

    @Test fun cadaBeneficioDelCatalogoTieneSuGuia() {
        val claves = listOf("dictado", "asesor_ia", "extracto", "espacios_compartidos", "integrantes_espacio", "insights_ia", "pulso_premium")
        assertEquals(claves.toSet(), GUIA_BENEFICIOS.keys)
        assertEquals(DestinoBeneficio.ASESOR, GUIA_BENEFICIOS["asesor_ia"]?.destino)
        assertEquals(DestinoBeneficio.EXTRACTOS, GUIA_BENEFICIOS["extracto"]?.destino)
        assertEquals(DestinoBeneficio.ESPACIOS, GUIA_BENEFICIOS["integrantes_espacio"]?.destino)
    }

    // --- v11.8.0: tarjeta de socio y medidor de uso del mes (BeneficiosPremium.test.tsx) ---

    private val cuerpoConConsumo = """
        {"codigo":"premium","suscripcion":{"ciclo":"cortesia","venceEn":"2026-12-08T04:59:59.000Z"},
         "consumo":{"dictados":45,"asesorIa":3,"extractos":0},
         "beneficiosPremium":[
           {"clave":"dictado","titulo":"Registro por voz","detalle":"registros al mes","tipoValor":"cupo","limite":200,"activo":true},
           {"clave":"asesor_ia","titulo":"Asesor IA","detalle":"consultas al mes","tipoValor":"cupo","limite":null,"activo":true},
           {"clave":"pulso_premium","titulo":"Pulso Premium","detalle":"margen diario","tipoValor":"incluido","limite":null,"activo":true},
           {"clave":"extracto","titulo":"Extractos PDF","detalle":"al mes","tipoValor":"cupo","limite":50,"activo":false}
         ]}
    """.trimIndent()

    @Test fun muestraCuantoDelCupoVaUsadoEsteMes() {
        val cupos = cuposDelMes(leerPlanBeneficios(cuerpoConConsumo)!!)
        // Pulso es «incluido» (no se gasta) y Extractos está apagado: solo quedan dos medidores.
        assertEquals(listOf("dictado", "asesor_ia"), cupos.map { it.beneficio.clave })
        val (voz, asesor) = cupos
        assertEquals(45L, voz.usado)
        assertEquals(200L, voz.limite)
        assertEquals("de 200", voz.contra)
        assertEquals(0.225f, voz.proporcion, 0.0001f)
        assertEquals("Te quedan 155 este mes", voz.textoQuedan)
        assertEquals("consultas al Asesor", asesor.contra)
        assertEquals("Sin límite este mes", asesor.textoQuedan)
        assertEquals(0f, asesor.proporcion)
    }

    @Test fun elCupoAgotadoNoPasaDelTope() {
        val voz = cuposDelMes(leerPlanBeneficios(cuerpoConConsumo.replace("\"dictados\":45", "\"dictados\":260"))!!).first()
        assertEquals(1f, voz.proporcion)
        assertEquals(0L, voz.quedan)
        assertEquals("Ya usaste todo el cupo de este mes", voz.textoQuedan)
        assertEquals("Te quedan 1.234 este mes", voz.copy(usado = 0, beneficio = voz.beneficio.copy(limite = 1234)).textoQuedan)
    }

    @Test fun sinConsumoOSinPremiumNoHayMedidores() {
        assertTrue(cuposDelMes(leerPlanBeneficios(cuerpoRegalo)!!).isEmpty())
        val normal = leerPlanBeneficios(cuerpoConConsumo.replace("\"codigo\":\"premium\"", "\"codigo\":\"normal\""))!!
        assertTrue(cuposDelMes(normal).isEmpty())
    }

    @Test fun unConsumoRaroCuentaComoCero() {
        val plan = leerPlanBeneficios(
            """{"codigo":"premium","beneficiosPremium":[],"consumo":{"dictados":-4,"asesorIa":"7","extractos":null}}""",
        )!!
        assertEquals(ConsumoPlan(0, 0, 0), plan.consumo)
    }

    @Test fun losDiasQueTeQuedanSeCuentanEnBogota() {
        val vence = "2026-12-08T04:59:59.000Z" // 7 de diciembre, 23:59 en Bogotá
        assertEquals(7, diasDeRegalo(java.time.Instant.parse("2026-11-30T15:00:00Z"), vence))
        // Ya es 30 en Bogotá aunque en UTC siga siendo 1 de diciembre a las 3 a. m.: no cambia el día.
        assertEquals(7, diasDeRegalo(java.time.Instant.parse("2026-12-01T03:00:00Z"), vence))
        // El último día sigue contando como uno.
        assertEquals(1, diasDeRegalo(java.time.Instant.parse("2026-12-07T20:00:00Z"), vence))
        assertEquals(0, diasDeRegalo(java.time.Instant.parse("2026-11-30T15:00:00Z"), "mañana"))
        assertEquals("7 de diciembre de 2026", fechaVencimientoRegalo(vence))
        assertEquals("días", palabraDias(7))
    }
}
