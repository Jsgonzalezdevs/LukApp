package app.lukapp.dominio

/**
 * Cuándo avisarle al servidor que se abrió la app: con eso salen «Abrió LukApp desde la app de Play Store» en
 * Auditoría y la columna «Último acceso» del superadmin.
 *
 * La web lo anota en cada carga de la página. Aquí el proceso puede vivir horas en segundo plano, así que
 * también cuenta volver a la app, pero no más de una vez cada [intervaloMs] por persona: si no, cada vistazo
 * de unos segundos sería una fila.
 */
class MarcaApertura(private val intervaloMs: Long = 30 * 60_000L) {
    private var usuario: String? = null
    private var en = 0L

    /** true si hay que anotarla ahora. Deja la marca puesta para que dos llamadas seguidas no la repitan. */
    @Synchronized
    fun tomar(uid: String, ahoraMs: Long): Boolean {
        if (uid == usuario && ahoraMs - en < intervaloMs) return false
        usuario = uid
        en = ahoraMs
        return true
    }

    /** El aviso no llegó (sin red, sesión vencida): la próxima apertura lo vuelve a intentar. */
    @Synchronized
    fun soltar(uid: String) {
        if (uid == usuario) usuario = null
    }
}
