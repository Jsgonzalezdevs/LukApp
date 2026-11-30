package app.lukapp.ui.mas

import app.lukapp.datos.ErrorLukApp
import org.junit.Assert.assertEquals
import org.junit.Test

class MensajeErrorPlanTest {
    @Test fun sinRedNoMuestraElErrorTecnico() {
        val e = java.net.UnknownHostException("Unable to resolve host \"focus-62nt.onrender.com\": No address associated with hostname")
        assertEquals("Sin conexión. Revisa tu internet y vuelve a intentar.", mensajeErrorPlan(e))
    }

    @Test fun unErrorParaLaPersonaSaleTalCual() {
        assertEquals("Tu sesión venció. Vuelve a entrar.", mensajeErrorPlan(ErrorLukApp("Tu sesión venció. Vuelve a entrar.")))
    }
}
