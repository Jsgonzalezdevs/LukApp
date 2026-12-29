package app.lukapp.dominio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Los mismos casos de `src/lib/datosPersonales.test.ts`. */
class BienvenidaTest {
    @Test fun tomaElNombreDeGoogleSiNoHayUnoEscrito() {
        assertEquals("Ana Pérez", nombreDeMetadatos(mapOf("full_name" to "Ana Pérez", "name" to "Ana")::get))
        assertEquals("Anita", nombreDeMetadatos(mapOf("full_name" to "Ana Pérez", CLAVE_NOMBRE_PERSONA to "Anita")::get))
        assertEquals("Ana Pérez", nombreDeMetadatos(mapOf("full_name" to "Ana Pérez", CLAVE_NOMBRE_PERSONA to "")::get))
        assertEquals("", nombreDeMetadatos { null })
    }
    @Test fun aceptaNombresRealesYRechazaLoQueNoLoEs() {
        assertEquals("María José O'Neill-Ñáñez", validarNombre("  María   José O'Neill-Ñáñez ").valor)
        listOf("", "  ", "A", "12345", "ana@correo.co").forEach { assertNull(it, validarNombre(it).valor) }
    }
    @Test fun elCelularSiempreQuedaConIndicativo() {
        listOf("3001234567", "300 123 4567", "(300) 123-4567", "+57 300 123 4567", "573001234567")
            .forEach { assertEquals(it, "+573001234567", validarTelefono(it).valor) }
        assertEquals("+34612345678", validarTelefono("+34 612 345 678").valor)
    }
    @Test fun rechazaCelularesIncompletosFijosYTexto() {
        listOf("", "300123456", "6011234567", "+57 601 123 4567", "abc", "+", "30012345678").forEach { assertNull(it, validarTelefono(it).valor) }
    }
}
