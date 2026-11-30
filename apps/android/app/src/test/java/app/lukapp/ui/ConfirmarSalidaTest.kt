package app.lukapp.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ConfirmarSalidaTest {
    @Test fun sinPendientesTranquiliza() {
        assertEquals("Tus datos quedan guardados en tu cuenta. Para volver, entra con tu correo o con Google.", textoConfirmarSalida(0))
    }

    @Test fun conPendientesAvisaQueSePierden() {
        assertTrue(textoConfirmarSalida(1).startsWith("Tienes 1 cambio que aún no se ha subido"))
        assertTrue(textoConfirmarSalida(3).startsWith("Tienes 3 cambios que aún no se han subido"))
        assertTrue("se pierden" in textoConfirmarSalida(3))
    }
}
