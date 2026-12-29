package app.lukapp.dominio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CodigoCorreoTest {
    @Test fun `al pegar solo quedan los seis digitos`() {
        assertEquals("123456", limpiarCodigoCorreo("123 456"))
        assertEquals("048213", limpiarCodigoCorreo("Tu código es 048213. Escríbelo en LukApp"))
        assertEquals("123456", limpiarCodigoCorreo("12345678"))
        assertEquals("", limpiarCodigoCorreo("sin código"))
    }

    @Test fun `la espera cuenta hacia arriba y nunca es negativa`() {
        assertEquals(60, segundosParaReenviar(60_000, 0))
        assertEquals(1, segundosParaReenviar(60_000, 59_999))
        assertEquals(0, segundosParaReenviar(60_000, 60_000))
        assertEquals(0, segundosParaReenviar(0, 5_000))
    }

    @Test fun `el reloj se lee en minutos y segundos`() {
        assertEquals("1:00", relojReenvio(60))
        assertEquals("0:07", relojReenvio(7))
    }

    @Test fun `distingue un codigo malo de un fallo de red`() {
        assertTrue(esCodigoInvalido("Token has expired or is invalid"))
        assertTrue(esCodigoInvalido("otp_expired"))
        assertFalse(esCodigoInvalido("Unable to resolve host"))
    }
}
