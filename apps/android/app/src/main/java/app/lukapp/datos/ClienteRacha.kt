package app.lukapp.datos

import app.lukapp.dominio.AlcanceRanking
import app.lukapp.dominio.EstadoServidorRacha
import app.lukapp.dominio.PremioRacha
import app.lukapp.dominio.RankingRacha
import app.lukapp.dominio.ResultadoReclamo
import app.lukapp.dominio.RetoEspacio
import app.lukapp.dominio.aplicarSincronizacion
import app.lukapp.dominio.leerEspaciosDeReto
import app.lukapp.dominio.leerFilasRetoEspacio
import app.lukapp.dominio.leerPremiosRacha
import app.lukapp.dominio.leerRanking
import app.lukapp.dominio.leerReclamo
import app.lukapp.dominio.leerSincronizacionRacha
import io.github.jan.supabase.SupabaseClient
import io.github.jan.supabase.auth.auth
import io.github.jan.supabase.postgrest.from
import io.github.jan.supabase.postgrest.postgrest
import io.github.jan.supabase.postgrest.query.Columns
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject

/**
 * Lo de la racha que vive en el servidor (`useRachaServidor.ts` y `useRankingRacha.ts`): protectores 🛡️,
 * días protegidos, premios de Premium por hito y los rankings. La racha de los demás no se puede calcular
 * aquí porque RLS esconde sus movimientos; por eso el ranking lo arma la base.
 *
 * El estado es uno solo para toda la app, como el módulo de la web: Inicio y Dinero pintan la misma racha
 * y no tiene sentido sincronizarla dos veces.
 */
class ClienteRacha(private val supabase: SupabaseClient) {
    private val _estado = MutableStateFlow(EstadoServidorRacha())
    val estado: StateFlow<EstadoServidorRacha> = _estado.asStateFlow()

    private var claveSincronizada = ""
    // Encadena en vez de descartar: anotar el primer movimiento del día cambia la clave justo mientras
    // la sincronización del arranque sigue en vuelo, y esa segunda vuelta es la que libera premios.
    private val turno = Mutex()

    private fun usuario(): String? = supabase.auth.currentUserOrNull()?.id

    /**
     * `clave` cambia cuando conviene volver a preguntar (otro día, o ya anotó hoy): ahí el servidor aplica un
     * protector pendiente y mira qué premios hay. Cualquier fallo deja el estado como estaba.
     */
    suspend fun sincronizar(clave: String) = turno.withLock {
        val uid = usuario() ?: return@withLock
        val claveUsuario = "$uid:$clave"
        if (claveSincronizada == claveUsuario) return@withLock
        if (_estado.value.usuario != uid) _estado.value = EstadoServidorRacha(usuario = uid)
        try {
            val fila = leerSincronizacionRacha(supabase.postgrest.rpc("sincronizar_racha").data) ?: return@withLock
            claveSincronizada = claveUsuario
            val premios = leerPremios()
            if (usuario() == uid) _estado.value = aplicarSincronizacion(_estado.value, uid, fila, premios)
        } catch (e: CancellationException) { throw e } catch (_: Exception) { }
    }

    private suspend fun leerPremios(): List<PremioRacha>? = try {
        leerPremiosRacha(supabase.postgrest.rpc("estado_premios_racha").data)
    } catch (e: CancellationException) { throw e } catch (_: Exception) { null }

    /** Activa el Premium de un hito. Solo pasa cuando la persona toca el botón: el servidor ya no lo regala solo. */
    suspend fun reclamar(hito: Int): ResultadoReclamo {
        val resultado = try {
            leerReclamo(supabase.postgrest.rpc("reclamar_premio_racha", buildJsonObject { put("p_hito", JsonPrimitive(hito)) }).data)
        } catch (e: CancellationException) { throw e } catch (_: Exception) { null } ?: return ResultadoReclamo.Fallo("sin_conexion")
        leerPremios()?.let { premios -> _estado.value = _estado.value.copy(premios = premios) }
        return resultado
    }

    /** `ranking_racha` o `ranking_semanal`, los 20 primeros. Lanza para que la pantalla ofrezca reintentar. */
    suspend fun ranking(alcance: AlcanceRanking): RankingRacha {
        val funcion = if (alcance == AlcanceRanking.SEMANA) "ranking_semanal" else "ranking_racha"
        val texto = try { supabase.postgrest.rpc(funcion, buildJsonObject { put("limite", JsonPrimitive(20)) }).data }
        catch (e: CancellationException) { throw e } catch (e: Exception) { throw traducirError("No pudimos cargar el ranking", e) }
        return leerRanking(texto) ?: throw ErrorLukApp("No pudimos cargar el ranking")
    }

    /** Ocultarse del ranking o volver a aparecer. true si la base lo guardó. */
    suspend fun fijarVisibilidad(visible: Boolean): Boolean = try {
        supabase.postgrest.rpc("fijar_visibilidad_ranking", buildJsonObject { put("visible", JsonPrimitive(visible)) })
        true
    } catch (e: CancellationException) { throw e } catch (_: Exception) { false }

    /** La racha de los integrantes de cada espacio compartido al que pertenece la persona. */
    suspend fun retosEspacios(): List<RetoEspacio> {
        val uid = usuario() ?: throw ErrorLukApp("Sesión no disponible")
        return try {
            val texto = supabase.from("espacios_integrantes")
                .select(Columns.raw("espacio_id, espacios_compartidos(id,nombre,icono)")) { filter { eq("user_id", uid) } }.data
            coroutineScope {
                leerEspaciosDeReto(texto).map { (id, nombre, icono) ->
                    async {
                        val filas = supabase.postgrest.rpc("ranking_racha_espacio", buildJsonObject { put("p_espacio", JsonPrimitive(id)) }).data
                        RetoEspacio(id, nombre, icono, leerFilasRetoEspacio(filas) ?: throw ErrorLukApp("No pudimos cargar tus retos"))
                    }
                }.awaitAll()
            }
        } catch (e: CancellationException) { throw e } catch (e: ErrorLukApp) { throw e } catch (e: Exception) { throw traducirError("No pudimos cargar tus retos", e) }
    }
}
