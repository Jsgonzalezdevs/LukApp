package app.lukapp.datos

import app.lukapp.BuildConfig
import app.lukapp.dominio.EstadoPlan
import app.lukapp.dominio.PlanBeneficios
import app.lukapp.dominio.leerPlanBeneficios
import app.lukapp.dominio.RegaloPremium
import app.lukapp.dominio.leerRegaloPremium
import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.postgrest.query.Columns
import io.ktor.client.HttpClient
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.http.ContentType
import io.ktor.http.contentType
import app.lukapp.dominio.RespuestaServidor
import app.lukapp.dominio.ResultadoVerificacion
import app.lukapp.dominio.TEXTO_VERIFICACION_FALLIDA
import app.lukapp.dominio.leerVerificacion
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import io.ktor.client.statement.bodyAsText
import kotlinx.coroutines.CancellationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull

/** Lo que la pantalla Cuenta pide al servidor: el apodo, el plan, el regalo de Premium y la eliminación de la cuenta. */
class ClienteCuenta(private val supabase: SupabaseClient, private val http: HttpClient) {
    private fun objeto(texto: String): JsonObject? = runCatching { Json.parseToJsonElement(texto) as? JsonObject }.getOrNull()
    private fun token(): String = supabase.auth.currentAccessTokenOrNull() ?: throw ErrorLukApp("Sesión no disponible")

    /** `perfiles.usuario`. null si no hay o no se pudo leer: la pantalla cae al correo. */
    suspend fun apodo(userId: String): String? = try {
        supabase.from("perfiles").select(Columns.list("usuario")) { filter { eq("id", userId) } }
            .decodeList<JsonObject>().firstOrNull()?.get("usuario")?.let { (it as? JsonPrimitive)?.contentOrNull }
    } catch (e: CancellationException) { throw e } catch (_: Exception) { null }

    /**
     * `POST /api/mi-cuenta/apodo`: el servidor valida, revisa que nadie más lo tenga y deja auditoría;
     * por eso no es un UPDATE directo a `perfiles`. Lanza solo si no hubo respuesta.
     */
    suspend fun enviarApodo(cuerpo: String): RespuestaServidor {
        val r = try {
            http.post("${BuildConfig.API_URL}/api/mi-cuenta/apodo") {
                header("Authorization", "Bearer ${token()}")
                contentType(ContentType.Application.Json)
                setBody(cuerpo)
            }
        } catch (e: CancellationException) { throw e } catch (e: ErrorLukApp) { throw e } catch (e: Exception) {
            // El mensaje técnico de red no le dice nada a la persona.
            throw ErrorLukApp(if (traducirError("", e) is SinConexion) "Sin conexión. Revisa tu internet y vuelve a intentarlo." else "No se pudo cambiar tu nombre.")
        }
        return RespuestaServidor(r.status.value, r.bodyAsText())
    }

    /**
     * `POST /api/registrar-ultimo-acceso`: «Abrió LukApp» en Auditoría y «Último acceso» en el superadmin, como
     * hace la web al cargar. Devuelve si quedó anotada; un fallo aquí nunca le llega a la persona.
     */
    suspend fun registrarApertura(): Boolean = try {
        val r = http.post("${BuildConfig.API_URL}/api/registrar-ultimo-acceso") { header("Authorization", "Bearer ${token()}") }
        r.status.value in 200..299
    } catch (e: CancellationException) { throw e } catch (_: Exception) { false }

    /** `GET /api/mi-plan`. Lanza con el mensaje del servidor para poder enseñarlo y reintentar. */
    suspend fun plan(): EstadoPlan {
        val r = try { http.get("${BuildConfig.API_URL}/api/mi-plan") { header("Authorization", "Bearer ${token()}") } }
        catch (e: CancellationException) { throw e } catch (e: ErrorLukApp) { throw e } catch (e: Exception) { throw traducirError("No se pudo consultar tu plan.", e) }
        val cuerpo = objeto(r.bodyAsText())
        if (r.status.value !in 200..299) throw ErrorLukApp((cuerpo?.get("error") as? JsonPrimitive)?.contentOrNull ?: "No se pudo consultar tu plan.")
        cuerpo ?: throw ErrorLukApp("No se pudo consultar tu plan.")
        fun activos(clave: String) = (cuerpo[clave] as? JsonArray).orEmpty().mapNotNull { it as? JsonObject }
            .filter { (it["activo"] as? JsonPrimitive)?.booleanOrNull == true }.mapNotNull { (it["titulo"] as? JsonPrimitive)?.contentOrNull }
        val suscripcion = cuerpo["suscripcion"] as? JsonObject
        return EstadoPlan(
            codigo = (cuerpo["codigo"] as? JsonPrimitive)?.contentOrNull ?: "normal",
            nombre = (cuerpo["nombre"] as? JsonPrimitive)?.contentOrNull ?: "",
            venceEn = (suscripcion?.get("venceEn") as? JsonPrimitive)?.contentOrNull,
            beneficios = activos("beneficios"), beneficiosPremium = activos("beneficiosPremium").size,
            origen = (suscripcion?.get("origen") as? JsonPrimitive)?.contentOrNull,
        )
    }

    /** `GET /api/mi-plan` leído para la página de beneficios: con cupos, detalle y el ciclo de la suscripción. */
    suspend fun planBeneficios(): PlanBeneficios {
        val r = try { http.get("${BuildConfig.API_URL}/api/mi-plan") { header("Authorization", "Bearer ${token()}") } }
        catch (e: CancellationException) { throw e } catch (e: ErrorLukApp) { throw e } catch (e: Exception) { throw traducirError("No pudimos cargar los beneficios.", e) }
        if (r.status.value !in 200..299) throw ErrorLukApp("No pudimos cargar los beneficios.")
        return leerPlanBeneficios(r.bodyAsText()) ?: throw ErrorLukApp("No pudimos cargar los beneficios.")
    }

    /**
     * `GET /api/mi-plan/regalo-premium`: el Premium de cortesía que falta celebrar.
     * Cualquier fallo es null: una celebración nunca se convierte en un aviso de error.
     */
    suspend fun regaloPremium(): RegaloPremium? = try {
        val token = supabase.auth.currentAccessTokenOrNull()
        if (token == null) null else {
            val r = http.get("${BuildConfig.API_URL}/api/mi-plan/regalo-premium") { header("Authorization", "Bearer $token") }
            if (r.status.value in 200..299) leerRegaloPremium(r.bodyAsText()) else null
        }
    } catch (e: CancellationException) { throw e } catch (_: Exception) { null }

    /** `POST /api/mi-plan/regalo-premium/:id/visto`. true si el servidor lo guardó. */
    suspend fun marcarRegaloVisto(id: Long): Boolean = try {
        val token = supabase.auth.currentAccessTokenOrNull()
        token != null && http.post("${BuildConfig.API_URL}/api/mi-plan/regalo-premium/$id/visto") { header("Authorization", "Bearer $token") }.status.value in 200..299
    } catch (e: CancellationException) { throw e } catch (_: Exception) { false }

    /**
     * `POST /api/pagos/google/verificar`: el servidor consulta la compra en Google, activa Premium y la
     * reconoce ante Play. Es idempotente, así que reintentar con el mismo token no cobra ni duplica nada.
     * Nunca lanza: sin red, la compra sigue a salvo en Play y se vuelve a verificar al abrir la app.
     */
    suspend fun verificarCompraGoogle(tokenCompra: String, idProducto: String): ResultadoVerificacion = try {
        val r = http.post("${BuildConfig.API_URL}/api/pagos/google/verificar") {
            header("Authorization", "Bearer ${token()}")
            contentType(ContentType.Application.Json)
            setBody(buildJsonObject { put("purchaseToken", tokenCompra); put("productId", idProducto) }.toString())
        }
        leerVerificacion(r.status.value, r.bodyAsText())
    } catch (e: CancellationException) { throw e } catch (e: ErrorLukApp) {
        ResultadoVerificacion.Fallo(TEXTO_VERIFICACION_FALLIDA)
    } catch (e: Exception) {
        ResultadoVerificacion.Fallo(
            if (traducirError("", e) is SinConexion) "Sin conexión. Tu pago está a salvo en Google Play: lo confirmamos la próxima vez que abras LukApp."
            else TEXTO_VERIFICACION_FALLIDA,
        )
    }

    /** `POST /api/mi-cuenta/eliminar`: borra la cuenta y todos sus datos. Devuelve el error, o null si se eliminó. */
    suspend fun eliminar(): String? = try {
        val r = http.post("${BuildConfig.API_URL}/api/mi-cuenta/eliminar") { header("Authorization", "Bearer ${token()}") }
        if (r.status.value in 200..299) null
        else (objeto(r.bodyAsText())?.get("error") as? JsonPrimitive)?.contentOrNull ?: "No se pudo eliminar la cuenta."
    } catch (e: CancellationException) { throw e } catch (e: ErrorLukApp) { e.message } catch (e: Exception) { traducirError("No se pudo eliminar la cuenta.", e).message }
}
