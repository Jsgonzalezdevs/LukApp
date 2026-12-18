package app.lukapp.nativo

import android.app.Notification
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationManagerCompat
import app.lukapp.BuildConfig
import app.lukapp.dominio.APPS_DE_BANCOS
import app.lukapp.dominio.BandejaDetectados
import app.lukapp.dominio.NotificacionRecibida
import app.lukapp.dominio.PAQUETE_PRUEBAS
import app.lukapp.dominio.agregar
import app.lukapp.dominio.leerNotificacionBanco
import app.lukapp.dominio.resolver
import app.lukapp.seguridad.AlmacenCifrado
import java.time.Instant
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.json.Json

/**
 * Registro automático: el puente entre el servicio que escucha las notificaciones y la app.
 *
 * - «Activo» lo decide la persona dentro de LukApp (después del aviso). Aparte, Android tiene que darle a LukApp el acceso
 *   a las notificaciones; sin las dos cosas no se lee nada.
 * - Los pendientes se guardan cifrados con una llave del Keystore y nunca se envían: al confirmar uno, lo que se guarda es
 *   el movimiento, igual que si se hubiera anotado a mano.
 * - El servicio y la app viven en el mismo proceso, así que la tarjeta de Inicio se actualiza al instante.
 */
object RegistroAutomatico {
    private const val PREFS = "registro_automatico"
    private const val CLAVE_BANDEJA = "bandeja"
    private val json = Json { ignoreUnknownKeys = true }
    private val candado = Any()

    @Volatile private var estado: MutableStateFlow<BandejaDetectados>? = null
    @Volatile private var almacen: AlmacenCifrado? = null

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private fun almacen(c: Context): AlmacenCifrado =
        almacen ?: synchronized(candado) { almacen ?: AlmacenCifrado(c.applicationContext, "detectados").also { almacen = it } }

    private fun flujo(c: Context): MutableStateFlow<BandejaDetectados> = estado ?: synchronized(candado) {
        estado ?: MutableStateFlow(
            almacen(c).leer(CLAVE_BANDEJA)?.let { runCatching { json.decodeFromString<BandejaDetectados>(it) }.getOrNull() } ?: BandejaDetectados(),
        ).also { estado = it }
    }

    /** Lo pendiente de confirmar, para la tarjeta de Inicio. */
    fun bandeja(c: Context): StateFlow<BandejaDetectados> = flujo(c).asStateFlow()

    /** La persona lo activó en LukApp (después de leer el aviso). */
    fun activo(c: Context): Boolean = prefs(c).getBoolean("activo", false)

    /** Android le dio a LukApp el acceso a las notificaciones. */
    fun tieneAcceso(c: Context): Boolean = NotificationManagerCompat.getEnabledListenerPackages(c).contains(c.packageName)

    fun activar(c: Context, activo: Boolean) {
        prefs(c).edit().putBoolean("activo", activo).apply()
        if (activo && tieneAcceso(c)) {
            // Si Android ya había dado el acceso, se pide volver a conectar para leer lo que ya está en la barra.
            runCatching { NotificationListenerService.requestRebind(ComponentName(c, LectorNotificacionesBanco::class.java)) }
        }
    }

    /** La pantalla de Android donde se da (o se quita) el acceso; desde Android 11, directo en el interruptor de LukApp. */
    fun intencionAjustes(c: Context): Intent =
        if (Build.VERSION.SDK_INT >= 30) {
            Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
                .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, ComponentName(c, LectorNotificacionesBanco::class.java).flattenToString())
        } else {
            Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS")
        }.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    private fun guardar(c: Context, cambio: (BandejaDetectados) -> BandejaDetectados) = synchronized(candado) {
        val f = flujo(c)
        val nueva = cambio(f.value)
        if (nueva == f.value) return@synchronized
        almacen(c).guardar(CLAVE_BANDEJA, json.encodeToString(BandejaDetectados.serializer(), nueva))
        f.value = nueva
    }

    /** Una notificación que ya pasó el filtro de paquete. Si es un movimiento, queda pendiente. */
    internal fun recibir(c: Context, n: NotificacionRecibida) {
        if (!activo(c)) return
        val detectado = leerNotificacionBanco(n, aceptarPruebas = BuildConfig.DEBUG) ?: return
        guardar(c) { it.agregar(detectado) }
    }

    /** Confirmado o descartado. */
    fun resolver(c: Context, id: String) = guardar(c) { it.resolver(id) }

    /** Al cerrar sesión: se apaga y se borra lo pendiente, que era de otra cuenta. */
    fun olvidar(c: Context) = synchronized(candado) {
        prefs(c).edit().clear().apply()
        almacen(c).borrar(CLAVE_BANDEJA)
        estado?.value = BandejaDetectados()
    }

    /** ¿Vale la pena leer esta notificación? Se decide solo por quién la publicó, antes de mirar su texto. */
    internal fun esDeUnBanco(paquete: String): Boolean =
        paquete in APPS_DE_BANCOS || (BuildConfig.DEBUG && paquete == PAQUETE_PRUEBAS)
}

/**
 * El servicio que Android conecta cuando la persona da el acceso a las notificaciones. Cualquier notificación que no sea
 * de la app de un banco se descarta sin leer su contenido; las de los bancos se leen aquí mismo y no salen del celular.
 */
class LectorNotificacionesBanco : NotificationListenerService() {

    override fun onListenerConnected() {
        // Lo que ya estaba en la barra cuando se dio el acceso también cuenta.
        runCatching { activeNotifications?.forEach(::procesar) }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) = procesar(sbn)

    private fun procesar(sbn: StatusBarNotification) {
        if (!RegistroAutomatico.esDeUnBanco(sbn.packageName)) return
        val notificacion = sbn.notification ?: return
        if (notificacion.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
        if (notificacion.flags and Notification.FLAG_ONGOING_EVENT != 0) return
        val extras = notificacion.extras ?: return
        val titulo = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val texto = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString().orEmpty()
        if (titulo.isBlank() && texto.isBlank()) return
        RegistroAutomatico.recibir(applicationContext, NotificacionRecibida(sbn.packageName, titulo, texto, Instant.ofEpochMilli(sbn.postTime)))
    }
}
