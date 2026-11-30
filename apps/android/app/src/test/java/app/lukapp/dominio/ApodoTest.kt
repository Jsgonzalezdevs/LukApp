package app.lukapp.dominio

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Casos de `src/lib/apodo.test.ts`. */
class ApodoTest {
    private fun valido(entrada: String?) = validarApodo(entrada) is ResultadoApodo.Valido

    @Test fun aceptaNombresNormalesYLosDejaLimpios() {
        assertEquals(ResultadoApodo.Valido("María José"), validarApodo("  María  José "))
        assertEquals(ResultadoApodo.Valido("juan_23"), validarApodo("juan_23"))
    }

    @Test fun rechazaCortosLargosOSinLetras() {
        assertFalse(valido("jo"))
        assertFalse(valido("a".repeat(25)))
        assertFalse(valido("12345"))
        assertFalse(valido(null))
    }

    @Test fun rechazaSimbolosQueRompenElRanking() {
        assertFalse(valido("<script>"))
        assertFalse(valido("hola@correo"))
    }

    @Test fun noDejaHacersePasarPorElEquipo() {
        assertFalse(valido("Admin"))
        assertFalse(valido("Soporte LukApp"))
        assertFalse(valido("luki_oficial"))
        assertFalse(valido("L.u.k.i"))
    }
}

/** Casos de `CuentaView.apodo.test.tsx`, sobre el flujo sin pantalla. */
class CambiarApodoTest {
    private class ServidorFalso {
        val cuerpos = mutableListOf<String>()
        suspend fun enviar(cuerpo: String): RespuestaServidor {
            cuerpos += cuerpo
            return if (cuerpo.contains("\"Ocupado\"")) {
                RespuestaServidor(409, """{"error":"Ese nombre ya lo tiene otra persona. Prueba con otro."}""")
            } else {
                val apodo = Regex("\"apodo\":\"([^\"]*)\"").find(cuerpo)!!.groupValues[1]
                RespuestaServidor(200, """{"ok":true,"apodo":"$apodo"}""")
            }
        }
    }

    @Test fun guardaElNuevoNombrePorElServidor() = runBlocking {
        val servidor = ServidorFalso()
        val r = cambiarApodo("  Pepa Pig ", servidor::enviar)
        assertEquals(ResultadoCambioApodo.Guardado("Pepa Pig"), r)
        assertEquals(listOf("""{"apodo":"Pepa Pig"}"""), servidor.cuerpos)
    }

    @Test fun avisaSinLlamarAlServidorSiNoCumpleLasReglas() = runBlocking {
        val servidor = ServidorFalso()
        val r = cambiarApodo("Soporte LukApp", servidor::enviar)
        assertTrue(r is ResultadoCambioApodo.Fallo && r.error.contains("reservado") && !r.llegoAlServidor)
        assertTrue(servidor.cuerpos.isEmpty())
    }

    @Test fun muestraElMotivoCuandoElNombreYaEstaEnUso() = runBlocking {
        val r = cambiarApodo("Ocupado", ServidorFalso()::enviar)
        assertTrue(r is ResultadoCambioApodo.Fallo && r.error.contains("otra persona") && r.llegoAlServidor)
    }

    @Test fun sinRedOSinCuerpoQuedaUnMensajeClaro() = runBlocking {
        val sinRed = cambiarApodo("Pepa") { throw IllegalStateException("Sin conexión. Revisa tu internet y vuelve a intentarlo.") }
        assertEquals(ResultadoCambioApodo.Fallo("Sin conexión. Revisa tu internet y vuelve a intentarlo.", llegoAlServidor = false), sinRed)
        val roto = cambiarApodo("Pepa") { RespuestaServidor(500, "<html>") }
        assertEquals(ResultadoCambioApodo.Fallo(ERROR_CAMBIAR_APODO, llegoAlServidor = true), roto)
    }
}
