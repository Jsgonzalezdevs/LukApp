package app.lukapp.dominio

/** Origen: `components/AsesorView.tsx` (`SUGERENCIAS_INICIALES`). */
val SUGERENCIAS_ASESOR = listOf(
    "Dime mi resumen", "¿Cuánto puedo gastar?", "¿Debo declarar renta?",
    "¿Pagaré 4x1000 este mes?", "Mis suscripciones", "Sorpréndeme",
)

const val SALUDO_ASESOR = "¡Hola! Soy Luki, tu amigo contador. Me alegra verte por aquí. Podemos charlar un momento o revisar tus gastos, balance y metas con calma. ¿Cómo vas?"

/** Origen: `IMAGENES_LUKI_ASESOR`, en el mismo orden (el índice 10 es el easter egg del baile). */
val POSES_LUKI = listOf(
    "luki-nutria-saludo-transparente.png" to "Luki, la mascota de LukApp, saludando",
    "luki-leyendo-transparente.webp" to "Luki, la mascota de LukApp, revisando tus números con una lupa",
    "luki-escribiendo-transparente.webp" to "Luki, la mascota de LukApp, mirando el celular",
    "luki-abierto-transparente.webp" to "Luki, la mascota de LukApp, con los brazos abiertos",
    "luki-gesto-chistoso.webp" to "Luki, la mascota de LukApp, con gafas de sol y el pulgar arriba",
    "luki-durmiendo-transparente.webp" to "Luki, la mascota de LukApp, durmiendo",
    "luki-sorprendida-transparente.webp" to "Luki, la mascota de LukApp, asustada al ver la billetera vacía",
    "luki-pensando-transparente.webp" to "Luki, la mascota de LukApp, pensando",
    "luki-saltando-transparente.webp" to "Luki, la mascota de LukApp, saltando de alegría",
    "luki-timida-transparente.webp" to "Luki, la mascota de LukApp, rascándose la cabeza con timidez",
    "luki-bailando.webp" to "Luki, la mascota de LukApp, bailando con audífonos",
    "luki-alcancia.webp" to "Luki, la mascota de LukApp, echando una moneda en la alcancía",
    "luki-idea.webp" to "Luki, la mascota de LukApp, con una idea",
    "luki-preocupada.webp" to "Luki, la mascota de LukApp, preocupada",
    "luki-relajada.webp" to "Luki, la mascota de LukApp, relajada con las manos detrás de la cabeza",
)

/** Las que salen al azar después del saludo; el gesto chistoso (4) y el baile (10) son secretos. */
private val POSES_COMUNES = listOf(1, 2, 3, 5, 6, 7, 8, 9, 11, 12, 13, 14)

private const val PROBABILIDAD_LENGUA = 0.00001
private const val PROBABILIDAD_LUKI_LOCO = 0.0001

/** Origen: `elegirIndiceImagenLuki`. El saludo pesa 40 %; el gesto chistoso y el baile son casi invisibles. */
fun elegirIndiceImagenLuki(azar: Double): Int {
    if (azar < PROBABILIDAD_LENGUA) return 10
    if (azar < PROBABILIDAD_LENGUA + PROBABILIDAD_LUKI_LOCO) return 4
    val comun = (azar - PROBABILIDAD_LENGUA - PROBABILIDAD_LUKI_LOCO) / (1 - PROBABILIDAD_LENGUA - PROBABILIDAD_LUKI_LOCO)
    if (comun < 0.40) return 0
    // El resto se reparte parejo, igual que la web.
    return POSES_COMUNES[minOf(POSES_COMUNES.size - 1, ((comun - 0.40) / (0.60 / POSES_COMUNES.size)).toInt())]
}

/** Origen: `limpiarTextoChat`: quita los bloques de «pensamiento» que algún modelo deja escapar. */
fun limpiarTextoChat(t: String): String =
    t.replace(Regex("<think>[\\s\\S]*?</think>", RegexOption.IGNORE_CASE), "")
        .replace(Regex("<think>[\\s\\S]*", RegexOption.IGNORE_CASE), "")
        .replace(Regex("^Here('s| is) a thinking process:[\\s\\S]*?\\n\\n", RegexOption.IGNORE_CASE), "")
        .trim()

/** Origen: `etiquetaConexion`/estados del pill: en-linea, despertando, local. */
enum class ConexionIA { EN_LINEA, DESPERTANDO, LOCAL }
