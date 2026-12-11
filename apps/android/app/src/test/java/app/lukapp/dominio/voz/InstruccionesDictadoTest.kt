package app.lukapp.dominio.voz

import app.lukapp.dominio.CategoriaPersonal
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

/** Casos sueltos de las órdenes dentro del dictado; la paridad con la web está en ParidadWebTest. */
class InstruccionesDictadoTest {
    private val hoy = LocalDate.of(2026, 12, 11)
    private val cuentas = listOf(CuentaConocida("nequi", "Nequi"), CuentaConocida("nu", "Tarjeta Nu"))
    private val categorias = listOf(
        CategoriaPersonal(id = "cat-mascotas", nombre = "Mascotas", icon = "tag", color = "#000000", createdAt = "2026-01-01"),
    )

    private fun leer(t: String) = parseTransaction(t, cuentas, categorias, hoy = hoy)

    @Test fun `obedece categoría, tipo y cuenta con la descripción limpia`() {
        val r = leer("Me gasté 50 mil en comida para el perro y porfa anótalo en la categoría de mascotas y necesito que lo coloques como gasto en Nequi")
        assertEquals("cat-mascotas", r.category)
        assertEquals("nequi", r.cuentaId)
        assertEquals("gasto", r.kind)
        assertEquals("Comida para el perro", r.description)
        assertEquals(false, r.needsReview)
    }

    @Test fun `la categoría pedida gana a la adivinanza`() {
        assertEquals("transporte", leer("me gasté 40 mil en almuerzo pero ponlo en la categoría de transporte").category)
    }

    @Test fun `avisa lo que no existe`() {
        val r = leer("gasté 20 mil en almuerzo, sácalo de Daviplata")
        assertEquals("Daviplata", r.instrucciones?.cuentaNoEncontrada)
        assertNull(r.cuentaId)
        assertTrue(r.needsReview)
    }

    @Test fun `resumen para la confirmación`() {
        val r = leer("gasté 40 mil en almuerzo, ponlo en transporte, no en comida, y sácalo de Nequi")
        val lineas = resumirInstrucciones(
            r.instrucciones, r.kind, r.category, r.cuentaId, r.description,
            { ETIQUETAS_CATEGORIA[it] ?: it }, { id -> cuentas.firstOrNull { it.id == id }?.nombre },
        ).map { it.texto }
        assertEquals(listOf("Categoría Transporte, como pediste", "No quedó en Comida", "Cuenta Nequi, como pediste"), lineas)
    }

    @Test fun `si cambia la categoría en pantalla deja de decir que obedeció`() {
        val r = leer("gasté 40 mil en almuerzo, ponlo en transporte")
        val lineas = resumirInstrucciones(r.instrucciones, r.kind, "comida", r.cuentaId, r.description, { it }, { null })
        assertTrue(lineas.isEmpty())
    }
}
