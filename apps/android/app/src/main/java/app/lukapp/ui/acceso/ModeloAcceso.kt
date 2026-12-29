package app.lukapp.ui.acceso

import android.content.Context
import android.os.SystemClock
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.lukapp.datos.Preferencias
import app.lukapp.dominio.ESPERA_REENVIO_MS
import app.lukapp.dominio.LARGO_CODIGO_CORREO
import app.lukapp.dominio.limpiarCodigoCorreo
import app.lukapp.seguridad.AccesoGoogle
import app.lukapp.sesion.CORREO_SIN_CONFIRMAR
import app.lukapp.sesion.ServicioSesion
import io.github.jan.supabase.auth.status.SessionStatus
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

enum class ModoAcceso { ENTRAR, REGISTRARSE, RECUPERAR, ACTUALIZAR }
enum class FaseCodigo { ESCRIBIENDO, COMPROBANDO, ERROR }
enum class EstadoApodo { VACIO, CORTO, COMPROBANDO, LIBRE, COGIDO }

data class EstadoAcceso(
    val modo: ModoAcceso = ModoAcceso.ENTRAR,
    val identidad: String = "",
    val contrasena: String = "",
    val usuario: String = "",
    val verContrasena: Boolean = false,
    val recordarme: Boolean = true,
    val apodo: EstadoApodo = EstadoApodo.VACIO,
    val ocupado: Boolean = false,
    val abriendoGoogle: Boolean = false,
    val error: String? = null,
    val enviado: Boolean = false,
    val recuperadoEnviado: Boolean = false,
    val contrasenaActualizada: Boolean = false,
    val codigo: String = "",
    val faseCodigo: FaseCodigo = FaseCodigo.ESCRIBIENDO,
    val avisoCodigo: String? = null,
    val avisoCodigoEsError: Boolean = false,
    val reenviando: Boolean = false,
    /** Cuándo se puede pedir otro correo, en `elapsedRealtime`. */
    val reenvioEn: Long = 0,
)

/** La lógica de LoginPanel.tsx: modos, apodo en vivo, recordarme y envío. */
class ModeloAcceso(
    private val sesion: ServicioSesion,
    private val google: AccesoGoogle,
    private val preferencias: Preferencias,
) : ViewModel() {

    private val _estado = MutableStateFlow(EstadoAcceso())
    val estado: StateFlow<EstadoAcceso> = _estado.asStateFlow()
    private var comprobacion: Job? = null

    init {
        viewModelScope.launch {
            val recordar = preferencias.recordarUsuario.first()
            val correo = preferencias.correoGuardado.first()
            _estado.update { it.copy(recordarme = recordar, identidad = correo) }
        }
        viewModelScope.launch {
            sesion.enRecuperacion.collect { if (it) cambiarModo(ModoAcceso.ACTUALIZAR) }
        }
        viewModelScope.launch {
            // Confirmado (con el código o con el enlace): este modelo sobrevive a la sesión, y sin limpiarlo al salir de
            // la cuenta reaparecería la pantalla del código.
            sesion.estado.collect {
                if (it is SessionStatus.Authenticated && _estado.value.modo == ModoAcceso.REGISTRARSE) {
                    _estado.update { e -> e.copy(contrasena = "") }
                    cambiarModo(ModoAcceso.ENTRAR)
                }
            }
        }
    }

    fun cambiarModo(modo: ModoAcceso) = _estado.update {
        it.copy(modo = modo, error = null, enviado = false, recuperadoEnviado = false, contrasenaActualizada = false,
            codigo = "", faseCodigo = FaseCodigo.ESCRIBIENDO, avisoCodigo = null, avisoCodigoEsError = false)
    }

    private fun pedirCodigo(reenvioEn: Long) {
        // Si Supabase no pide confirmar, el registro ya abrió la sesión.
        if (sesion.estado.value is SessionStatus.Authenticated) return cambiarModo(ModoAcceso.ENTRAR)
        cambiarModo(ModoAcceso.REGISTRARSE)
        _estado.update { it.copy(ocupado = false, enviado = true, reenvioEn = reenvioEn) }
    }

    fun codigo(v: String) {
        val e = _estado.value
        if (e.faseCodigo != FaseCodigo.ESCRIBIENDO) return
        val limpio = limpiarCodigoCorreo(v)
        val completo = limpio.length == LARGO_CODIGO_CORREO
        _estado.update {
            it.copy(
                codigo = limpio,
                faseCodigo = if (completo) FaseCodigo.COMPROBANDO else FaseCodigo.ESCRIBIENDO,
                avisoCodigo = if (limpio.isEmpty()) it.avisoCodigo else null,
            )
        }
        if (!completo) return
        viewModelScope.launch {
            // Si es correcto no hay nada que hacer aquí: al abrirse la sesión, la app cambia sola de pantalla.
            val error = sesion.verificarCodigo(e.identidad, limpio) ?: return@launch
            _estado.update { it.copy(faseCodigo = FaseCodigo.ERROR, avisoCodigo = error, avisoCodigoEsError = true) }
            delay(PAUSA_ERROR_MS)
            _estado.update { it.copy(codigo = "", faseCodigo = FaseCodigo.ESCRIBIENDO) }
        }
    }

    fun reenviarCodigo() {
        val e = _estado.value
        if (e.reenviando) return
        viewModelScope.launch {
            _estado.update { it.copy(reenviando = true, avisoCodigo = null) }
            val error = sesion.reenviarCodigo(e.identidad)
            _estado.update {
                it.copy(
                    reenviando = false,
                    avisoCodigo = error ?: "Te mandamos un código nuevo.",
                    avisoCodigoEsError = error != null,
                    reenvioEn = if (error == null) SystemClock.elapsedRealtime() + ESPERA_REENVIO_MS else it.reenvioEn,
                )
            }
        }
    }

    fun identidad(v: String) = _estado.update { it.copy(identidad = v) }
    fun contrasena(v: String) = _estado.update { it.copy(contrasena = v) }
    fun verContrasena() = _estado.update { it.copy(verContrasena = !it.verContrasena) }
    fun recordarme(v: Boolean) = _estado.update { it.copy(recordarme = v) }

    fun usuario(v: String) {
        _estado.update { it.copy(usuario = v) }
        comprobacion?.cancel()
        val limpio = v.trim()
        when {
            limpio.isEmpty() -> _estado.update { it.copy(apodo = EstadoApodo.VACIO) }
            limpio.length < APODO_MINIMO -> _estado.update { it.copy(apodo = EstadoApodo.CORTO) }
            else -> {
                _estado.update { it.copy(apodo = EstadoApodo.COMPROBANDO) }
                // Mismo antirrebote de 450 ms: no consultar la base por cada letra.
                comprobacion = viewModelScope.launch {
                    delay(450)
                    val libre = sesion.usuarioDisponible(limpio)
                    _estado.update { it.copy(apodo = if (libre) EstadoApodo.LIBRE else EstadoApodo.COGIDO) }
                }
            }
        }
    }

    fun listo(e: EstadoAcceso = _estado.value): Boolean = when (e.modo) {
        ModoAcceso.ENTRAR -> e.identidad.trim().isNotEmpty() && e.contrasena.isNotEmpty()
        ModoAcceso.REGISTRARSE -> correoValido(e.identidad) && errorContrasena(e) == null && e.apodo == EstadoApodo.LIBRE && !e.ocupado
        ModoAcceso.RECUPERAR -> correoValido(e.identidad) && !e.ocupado
        ModoAcceso.ACTUALIZAR -> errorContrasena(e) == null && !e.ocupado
    }

    fun enviar() {
        val e = _estado.value
        if (!listo(e)) return
        viewModelScope.launch {
            _estado.update { it.copy(ocupado = true, error = null) }
            when (e.modo) {
                ModoAcceso.ENTRAR -> {
                    if (e.recordarme && e.identidad.isNotBlank()) {
                        preferencias.guardar(Preferencias.Claves.CORREO_GUARDADO, e.identidad.trim())
                        preferencias.guardar(Preferencias.Claves.RECORDAR_USUARIO, true)
                    } else {
                        preferencias.guardar(Preferencias.Claves.CORREO_GUARDADO, null)
                        preferencias.guardar(Preferencias.Claves.RECORDAR_USUARIO, false)
                    }
                    val error = sesion.entrar(e.identidad.trim(), e.contrasena)
                    // Salir a mirar el correo puede cerrar la app: al volver y entrar, se retoma el código.
                    if (error == CORREO_SIN_CONFIRMAR && correoValido(e.identidad)) pedirCodigo(reenvioEn = 0)
                    else _estado.update { it.copy(ocupado = false, error = error) }
                }
                ModoAcceso.REGISTRARSE -> {
                    val error = sesion.registrarse(e.identidad.trim(), e.contrasena, e.usuario.trim())
                    if (error == null) pedirCodigo(SystemClock.elapsedRealtime() + ESPERA_REENVIO_MS)
                    else _estado.update { it.copy(ocupado = false, error = error) }
                }
                ModoAcceso.RECUPERAR -> {
                    val error = sesion.recuperarContrasena(e.identidad.trim())
                    _estado.update { it.copy(ocupado = false, error = error, recuperadoEnviado = error == null) }
                }
                ModoAcceso.ACTUALIZAR -> {
                    val error = sesion.actualizarContrasena(e.contrasena)
                    _estado.update { it.copy(ocupado = false, error = error, contrasenaActualizada = error == null) }
                }
            }
        }
    }

    fun entrarConGoogle(contexto: Context) {
        viewModelScope.launch {
            _estado.update { it.copy(abriendoGoogle = true, error = null) }
            val resultado = google.entrar(contexto)
            _estado.update {
                it.copy(
                    abriendoGoogle = false,
                    error = (resultado as? AccesoGoogle.Resultado.Error)?.mensaje,
                )
            }
        }
    }

    fun terminarRecuperacion() {
        sesion.finalizarRecuperacion()
        cambiarModo(ModoAcceso.ENTRAR)
    }

    companion object {
        const val APODO_MINIMO = 3
        /** Lo que dura el código en rojo antes de vaciar las casillas. */
        private const val PAUSA_ERROR_MS = 1_100L
        private val CORREO = Regex("""^[^\s@]+@[^\s@]+\.[^\s@]+$""")
        fun correoValido(texto: String) = CORREO.matches(texto.trim())

        fun errorContrasena(e: EstadoAcceso): String? = when (e.modo) {
            ModoAcceso.REGISTRARSE -> app.lukapp.dominio.validarContrasenaSegura(e.contrasena, listOf(e.usuario, e.identidad))
            ModoAcceso.ACTUALIZAR -> app.lukapp.dominio.validarContrasenaSegura(e.contrasena)
            else -> null
        }
    }
}
