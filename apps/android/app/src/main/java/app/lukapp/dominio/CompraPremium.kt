package app.lukapp.dominio

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import java.security.MessageDigest

/*
 * La compra de Premium con Google Play, sin nada de la librería de Play: lo que se puede
 * decidir con datos simples vive aquí para probarlo con JUnit. `datos/ClienteFacturacion`
 * traduce los objetos de Play a estos tipos y de vuelta.
 */

/** El producto de suscripción tal como está creado en Play Console; el servidor verifica contra este mismo id. */
const val PRODUCTO_PREMIUM = "lukapp_premium"

/** Play abre su propia pantalla de suscripciones ya filtrada en LukApp: cancelar o cambiar de tarjeta se hace allá. */
const val URL_ADMINISTRAR_SUSCRIPCION = "https://play.google.com/store/account/subscriptions?sku=$PRODUCTO_PREMIUM&package=lukApp.App"

const val TEXTO_COMPRA_NO_DISPONIBLE = "La compra de Premium no está disponible en este momento."
const val TEXTO_RENOVACION = "Se renueva automáticamente. Cancélalo cuando quieras desde Google Play."
const val TEXTO_YA_ERES_PREMIUM = "¡Ya eres Premium! 💜"
const val TEXTO_PAGO_PENDIENTE = "Tu pago quedó pendiente. Premium se activa apenas Google lo confirme."

/** Los planes base de `lukapp_premium`. El orden es el de los botones. */
enum class PlanPremium(val idPlanBase: String, val titulo: String, val sufijo: String) {
    MENSUAL("mensual", "Premium mensual", "/mes"),
    ANUAL("anual", "Premium anual", "/año"),
}

/**
 * Una fase de precio de Play (`PricingPhase`). `modoRecurrencia` usa los valores de Play:
 * 1 se repite sin fin (el precio normal), 2 unos ciclos (una promoción), 3 no se repite (una prueba).
 */
data class FasePrecio(val precioFormateado: String, val micros: Long, val periodo: String, val modoRecurrencia: Int)

/** Una oferta de un plan base (`SubscriptionOfferDetails`). Sin `idOferta` es el plan base a secas. */
data class OfertaPremium(val idPlanBase: String, val idOferta: String?, val token: String, val fases: List<FasePrecio>)

const val RECURRENCIA_INFINITA = 1

/**
 * Qué oferta se compra para un plan base. Si el plan trae varias (por ejemplo, la base y una
 * prueba gratis), se toma la base sin oferta: el precio que se enseña es el que de verdad se
 * cobra cada mes. Si solo hay una, esa, tenga o no promoción, porque es la única que Play vende.
 */
fun elegirOferta(ofertas: List<OfertaPremium>, idPlanBase: String): OfertaPremium? {
    val delPlan = ofertas.filter { it.idPlanBase == idPlanBase && it.token.isNotBlank() }
    if (delPlan.size <= 1) return delPlan.firstOrNull()
    return delPlan.firstOrNull { it.idOferta == null } ?: delPlan.first()
}

/**
 * El precio que va en el botón: el que se repite sin fin, tal como lo formatea Google en la
 * moneda de la persona. Una prueba gratis o un descuento de entrada no son «el precio por mes».
 */
fun precioMostrado(oferta: OfertaPremium): String? {
    val fase = oferta.fases.lastOrNull { it.modoRecurrencia == RECURRENCIA_INFINITA } ?: oferta.fases.lastOrNull()
    return fase?.precioFormateado?.trim()?.takeIf { it.isNotEmpty() }
}

/** Una opción lista para pintar: plan, precio de Google y el token de la oferta que se lanza. */
data class OpcionPremium(val plan: PlanPremium, val precio: String, val tokenOferta: String)

/** Las opciones que se pueden vender. Un plan sin oferta o sin precio no sale: mejor uno solo que un botón roto. */
fun opcionesDeCompra(ofertas: List<OfertaPremium>): List<OpcionPremium> = PlanPremium.entries.mapNotNull { plan ->
    val oferta = elegirOferta(ofertas, plan.idPlanBase) ?: return@mapNotNull null
    val precio = precioMostrado(oferta) ?: return@mapNotNull null
    OpcionPremium(plan, precio, oferta.token)
}

/*
 * Códigos de `BillingClient.BillingResponseCode`, copiados para que el dominio no dependa de
 * la librería. `CompraPremiumTest` comprueba que sigan siendo los mismos de Play.
 */
object CodigoPlay {
    const val SERVICIO_DESCONECTADO = -1
    const val FUNCION_NO_SOPORTADA = -2
    const val SERVICIO_SIN_RESPUESTA = -3
    const val OK = 0
    const val CANCELADO = 1
    const val SERVICIO_NO_DISPONIBLE = 2
    const val FACTURACION_NO_DISPONIBLE = 3
    const val PRODUCTO_NO_DISPONIBLE = 4
    const val ERROR_DESARROLLADOR = 5
    const val ERROR = 6
    const val YA_LO_TIENE = 7
    const val NO_LO_TIENE = 8
    const val ERROR_RED = 12
}

/** Fallos de conexión con Play que se arreglan solos si se reintenta en un momento. */
fun esReintentable(codigo: Int): Boolean = codigo in setOf(
    CodigoPlay.SERVICIO_DESCONECTADO, CodigoPlay.SERVICIO_SIN_RESPUESTA,
    CodigoPlay.SERVICIO_NO_DISPONIBLE, CodigoPlay.ERROR_RED, CodigoPlay.ERROR,
)

/**
 * Lo que se le dice a la persona por cada respuesta de Play. null cuando no hay nada que
 * decir: todo salió bien, o la persona cerró la hoja de pago (eso no es un error).
 * `YA_LO_TIENE` tampoco lleva texto: se resuelve verificando la compra que ya existe.
 */
fun mensajeRespuestaPlay(codigo: Int): String? = when (codigo) {
    CodigoPlay.OK, CodigoPlay.CANCELADO, CodigoPlay.YA_LO_TIENE -> null
    CodigoPlay.ERROR_RED -> "Sin conexión con Google Play. Revisa tu internet y vuelve a intentarlo."
    CodigoPlay.SERVICIO_DESCONECTADO, CodigoPlay.SERVICIO_NO_DISPONIBLE, CodigoPlay.SERVICIO_SIN_RESPUESTA ->
        "Google Play no respondió. Inténtalo de nuevo en un momento."
    CodigoPlay.FACTURACION_NO_DISPONIBLE, CodigoPlay.FUNCION_NO_SOPORTADA ->
        "Google Play no puede cobrar en este teléfono. Revisa que tengas una cuenta de Google y la Play Store al día."
    CodigoPlay.PRODUCTO_NO_DISPONIBLE, CodigoPlay.ERROR_DESARROLLADOR -> TEXTO_COMPRA_NO_DISPONIBLE
    CodigoPlay.NO_LO_TIENE -> "Google Play no encontró tu suscripción. Inténtalo de nuevo."
    else -> "No se pudo completar la compra con Google Play. Inténtalo de nuevo."
}

/**
 * El id de cuenta que Play guarda con la compra: el SHA-256 del id de Supabase, en hex minúsculas.
 * El servidor calcula lo mismo para saber de quién es la compra sin que Google vea el id real.
 */
fun sha256Hex(texto: String): String =
    MessageDigest.getInstance("SHA-256").digest(texto.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }

/** Lo que respondió `POST /api/pagos/google/verificar`. */
sealed interface ResultadoVerificacion {
    data object Activa : ResultadoVerificacion
    data object Pendiente : ResultadoVerificacion
    data class Fallo(val mensaje: String) : ResultadoVerificacion
}

const val TEXTO_VERIFICACION_FALLIDA = "No pudimos confirmar tu compra. La volvemos a revisar la próxima vez que abras LukApp."

/**
 * Lee la respuesta del servidor. Un 2xx sin `ok: true` o con un estado desconocido no se da por
 * activo: Premium solo se celebra cuando el servidor lo dice claro. El texto de error del
 * servidor ya viene escrito para la persona; si no hay, uno propio que no asuste.
 */
fun leerVerificacion(estado: Int, cuerpo: String): ResultadoVerificacion {
    val json = runCatching { Json.parseToJsonElement(cuerpo) as? JsonObject }.getOrNull()
    fun texto(clave: String) = (json?.get(clave) as? JsonPrimitive)?.takeIf { it.isString }?.contentOrNull?.trim()?.takeIf { it.isNotEmpty() }
    if (estado !in 200..299) return ResultadoVerificacion.Fallo(texto("error") ?: TEXTO_VERIFICACION_FALLIDA)
    val ok = (json?.get("ok") as? JsonPrimitive)?.takeIf { !it.isString }?.contentOrNull == "true"
    return when {
        !ok -> ResultadoVerificacion.Fallo(texto("error") ?: TEXTO_VERIFICACION_FALLIDA)
        texto("estado") == "activa" -> ResultadoVerificacion.Activa
        texto("estado") == "pendiente" -> ResultadoVerificacion.Pendiente
        else -> ResultadoVerificacion.Fallo(TEXTO_VERIFICACION_FALLIDA)
    }
}

/**
 * Si la tarjeta de plan ofrece «Administrar suscripción»: solo a quien es Premium y lo paga con
 * Google. Lo sabe el servidor (si manda el origen de la suscripción) o, si no, este teléfono,
 * porque Play le muestra una suscripción activa. Quien pagó en la web o recibió un regalo no
 * tiene nada que administrar en Play.
 */
fun administraEnPlay(esPremium: Boolean, origenServidor: String?, suscritoEnPlay: Boolean): Boolean {
    if (!esPremium) return false
    val origen = origenServidor?.lowercase()
    if (origen != null && origen in ORIGENES_GOOGLE) return true
    if (origen != null && origen.isNotBlank()) return false
    return suscritoEnPlay
}

private val ORIGENES_GOOGLE = setOf("google", "google_play", "play")

/** Los precios de Play para los botones. */
sealed interface CatalogoPremium {
    data object Cargando : CatalogoPremium
    /** Play no está en el teléfono, no hay cuenta de Google o el producto aún no existe en Play Console. */
    data object NoDisponible : CatalogoPremium
    data class Listo(val opciones: List<OpcionPremium>) : CatalogoPremium
}

/** En qué va la compra. `Error` lleva el texto ya listo para la persona. */
sealed interface EstadoCompra {
    data object Libre : EstadoCompra
    /** La hoja de pago de Google está abierta o a punto de abrirse. */
    data object Pagando : EstadoCompra
    data object Verificando : EstadoCompra
    data object Activa : EstadoCompra
    data object Pendiente : EstadoCompra
    data class Error(val mensaje: String) : EstadoCompra

    /** Mientras tanto los botones no responden: un segundo toque abriría otra hoja de pago encima. */
    val ocupada get() = this == Pagando || this == Verificando
}
