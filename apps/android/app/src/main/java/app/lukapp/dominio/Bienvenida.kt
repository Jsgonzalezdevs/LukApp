package app.lukapp.dominio

import java.text.Normalizer

/**
 * Origen: `src/lib/datosPersonales.ts`. Nombre y celular de la persona; viven en `user_metadata`, igual que en la web.
 */
const val CLAVE_NOMBRE_PERSONA = "finanzas:onboarding:nombre"
const val CLAVE_TELEFONO = "finanzas:perfil:telefono"
const val NOMBRE_MAXIMO = 60

/** El valor listo para guardar, o el error que se le muestra a la persona. */
data class DatoValidado(val valor: String?, val error: String?)

/** Origen: `nombreDeMetadatos`. El que la persona escribió manda; si no hay, el que entrega Google. */
fun nombreDeMetadatos(leer: (String) -> String?): String =
    listOf(CLAVE_NOMBRE_PERSONA, "full_name", "name").firstNotNullOfOrNull { leer(it)?.trim()?.ifEmpty { null } } ?: ""

/** Origen: `validarNombre`. */
fun validarNombre(entrada: String): DatoValidado {
    val valor = Normalizer.normalize(entrada, Normalizer.Form.NFC).replace(Regex("\\s+"), " ").trim()
    return when {
        Regex("\\p{L}").findAll(valor).count() < 2 -> DatoValidado(null, "Escribe tu nombre.")
        valor.length > NOMBRE_MAXIMO -> DatoValidado(null, "Usa máximo $NOMBRE_MAXIMO caracteres.")
        !Regex("[\\p{L}\\p{M} .'’-]+").matches(valor) -> DatoValidado(null, "Escribe tu nombre solo con letras.")
        else -> DatoValidado(valor, null)
    }
}

/** Origen: `validarTelefono`. Sin indicativo se asume Colombia; con `+` se acepta cualquier país. */
fun validarTelefono(entrada: String): DatoValidado {
    val limpio = entrada.replace(Regex("[\\s().-]"), "")
    val digitos = limpio.removePrefix("+")
    return when {
        Regex("3[0-9]{9}").matches(limpio) -> DatoValidado("+57$limpio", null)
        Regex("573[0-9]{9}").matches(digitos) -> DatoValidado("+$digitos", null)
        limpio.startsWith("+") && !digitos.startsWith("57") && Regex("[1-9][0-9]{7,14}").matches(digitos) -> DatoValidado(limpio, null)
        else -> DatoValidado(null, "Escribe los 10 números de tu celular, por ejemplo 300 123 4567.")
    }
}
