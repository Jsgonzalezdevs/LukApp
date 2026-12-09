package app.lukapp.dominio

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MarcaAperturaTest {
    private val minuto = 60_000L

    @Test fun anotaLaPrimeraYNoRepiteDentroDelIntervalo() {
        val marca = MarcaApertura(30 * minuto)
        assertTrue(marca.tomar("u1", 0))
        assertFalse(marca.tomar("u1", 5 * minuto))
        assertFalse(marca.tomar("u1", 29 * minuto))
        assertTrue(marca.tomar("u1", 30 * minuto))
    }

    @Test fun otraPersonaEnElMismoTelefonoSeAnotaDeUna() {
        val marca = MarcaApertura(30 * minuto)
        assertTrue(marca.tomar("u1", 0))
        assertTrue(marca.tomar("u2", minuto))
    }

    @Test fun siElAvisoNoLlegoSeReintentaEnLaProximaApertura() {
        val marca = MarcaApertura(30 * minuto)
        assertTrue(marca.tomar("u1", 0))
        marca.soltar("u1")
        assertTrue(marca.tomar("u1", minuto))
        // Soltar a otra persona no borra la marca de quien está dentro.
        marca.soltar("u2")
        assertFalse(marca.tomar("u1", 2 * minuto))
    }
}
