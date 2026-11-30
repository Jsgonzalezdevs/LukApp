package app.lukapp.ui.mas

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import app.lukapp.datos.ClienteCuenta
import app.lukapp.datos.ClienteFacturacion
import app.lukapp.dominio.CatalogoPremium
import app.lukapp.dominio.EstadoCompra
import app.lukapp.dominio.OpcionPremium
import app.lukapp.dominio.URL_ADMINISTRAR_SUSCRIPCION
import app.lukapp.datos.Preferencias
import app.lukapp.dominio.EstadoPlan
import app.lukapp.dominio.PlanBeneficios
import app.lukapp.dominio.RegaloPremium
import app.lukapp.sesion.ServicioSesion
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** Estado de Cuenta (CuentaView.tsx): apodo, plan y los dos cambios delicados, contraseña y eliminación. */
class ModeloCuenta(
    private val cliente: ClienteCuenta, private val sesion: ServicioSesion, private val preferencias: Preferencias,
    private val facturacion: ClienteFacturacion,
) : ViewModel() {
    private val _apodo = MutableStateFlow<String?>(null)
    val apodo: StateFlow<String?> = _apodo.asStateFlow()
    private val _plan = MutableStateFlow<EstadoPlan?>(null)
    val plan: StateFlow<EstadoPlan?> = _plan.asStateFlow()
    private val _cargandoPlan = MutableStateFlow(false)
    val cargandoPlan: StateFlow<Boolean> = _cargandoPlan.asStateFlow()
    private val _errorPlan = MutableStateFlow<String?>(null)
    val errorPlan: StateFlow<String?> = _errorPlan.asStateFlow()

    val correo: String? get() = sesion.correo
    val idUsuario: String? get() = sesion.idUsuario

    fun cargar() {
        sesion.idUsuario?.let { id -> viewModelScope.launch { _apodo.value = cliente.apodo(id) } }
        cargarPlan()
    }

    fun cargarPlan() {
        _cargandoPlan.value = true
        _errorPlan.value = null
        viewModelScope.launch {
            runCatching { cliente.plan() }.onSuccess { _plan.value = it }.onFailure { _errorPlan.value = mensajeErrorPlan(it) }
            _cargandoPlan.value = false
        }
    }

    private val _regalo = MutableStateFlow<RegaloPremium?>(null)
    /** El regalo de Premium que falta celebrar (RegaloPremium.tsx). null si no hay o ya se vio. */
    val regalo: StateFlow<RegaloPremium?> = _regalo.asStateFlow()
    private var regaloConsultado = false
    private var regaloMarcado: Long? = null

    /** Una sola consulta por arranque: la celebración no se repite al volver de segundo plano. */
    fun consultarRegalo() {
        if (regaloConsultado) return
        val usuario = sesion.idUsuario ?: return
        regaloConsultado = true
        viewModelScope.launch {
            val pendiente = cliente.regaloPremium() ?: return@launch
            if (!preferencias.regaloPremiumVisto(usuario, pendiente.id)) _regalo.value = pendiente
        }
    }

    /**
     * Se marca como visto al aparecer, no al cerrar: si la persona cierra la app con el
     * pop-up abierto, ya lo vio y no debe repetirse. El teléfono también lo recuerda,
     * por si la marca del servidor no alcanzó a guardarse.
     */
    fun regaloMostrado(regalo: RegaloPremium) {
        if (regaloMarcado == regalo.id) return
        regaloMarcado = regalo.id
        val usuario = sesion.idUsuario ?: return
        viewModelScope.launch {
            preferencias.recordarRegaloPremiumVisto(usuario, regalo.id)
            cliente.marcarRegaloVisto(regalo.id)
        }
    }

    fun cerrarRegalo() { _regalo.value = null }

    /** La página «Beneficios de Premium» (BeneficiosPremium.tsx), encima de todo. */
    val beneficiosAbiertos = MutableStateFlow(false)
    private val _beneficios = MutableStateFlow<EstadoBeneficios>(EstadoBeneficios.Cargando)
    val beneficios: StateFlow<EstadoBeneficios> = _beneficios.asStateFlow()

    fun abrirBeneficios() {
        beneficiosAbiertos.value = true
        cargarBeneficios()
    }

    fun cerrarBeneficios() { beneficiosAbiertos.value = false }

    /** Los precios de Google Play para «Premium mensual» y «Premium anual». */
    val catalogoPremium: StateFlow<CatalogoPremium> get() = facturacion.catalogo
    val compra: StateFlow<EstadoCompra> get() = facturacion.estado
    val suscritoEnPlay: StateFlow<Boolean> get() = facturacion.suscritoEnPlay

    init {
        // Premium activo en el servidor: la tarjeta «Tu plan» y la página de beneficios cambian enseguida.
        viewModelScope.launch {
            facturacion.activada.collect {
                cargarPlan()
                if (beneficiosAbiertos.value) cargarBeneficios()
            }
        }
    }

    /** Se pide al abrir Cuenta o Beneficios: Play tarda un poco y los botones no deben aparecer vacíos. */
    fun prepararCompra() = facturacion.cargarCatalogo()

    fun comprarPremium(actividad: Activity, opcion: OpcionPremium) = facturacion.comprar(actividad, opcion)

    /** Al entrar a la app: compras que Play cobró y que nunca llegaron al servidor (se cerró la app, no había red…). */
    fun revisarComprasGoogle() {
        facturacion.olvidarEstado()
        facturacion.revisarCompras()
    }

    /** Cancelar, cambiar de plan o de medio de pago se hace en Play: LukApp no toca la suscripción. */
    fun administrarSuscripcion(contexto: Context) {
        runCatching {
            contexto.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(URL_ADMINISTRAR_SUSCRIPCION)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }

    /** Se consulta cada vez que se abre: el regalo pudo llegar hace un momento y los cupos cambian. */
    fun cargarBeneficios() {
        _beneficios.value = EstadoBeneficios.Cargando
        viewModelScope.launch {
            _beneficios.value = runCatching { cliente.planBeneficios() }
                .fold(onSuccess = { EstadoBeneficios.Listo(it) }, onFailure = { EstadoBeneficios.Error })
        }
    }

    /**
     * Devuelve el error para enseñarlo, o null si quedó guardado; el apodo nuevo se
     * refleja enseguida en la tarjeta de arriba sin volver a consultar.
     */
    suspend fun cambiarApodo(entrada: String): String? =
        when (val r = app.lukapp.dominio.cambiarApodo(entrada, cliente::enviarApodo)) {
            is app.lukapp.dominio.ResultadoCambioApodo.Guardado -> { _apodo.value = r.apodo; null }
            is app.lukapp.dominio.ResultadoCambioApodo.Fallo -> r.error
        }

    /** Devuelve el error para enseñarlo, o null si se guardó. */
    suspend fun cambiarContrasena(nueva: String): String? = sesion.cambiarContrasena(nueva)

    /** Devuelve el error, o null si la cuenta quedó eliminada (la pantalla entonces cierra la sesión). */
    suspend fun eliminarCuenta(): String? = cliente.eliminar()
}

sealed interface EstadoBeneficios {
    data object Cargando : EstadoBeneficios
    data object Error : EstadoBeneficios
    data class Listo(val plan: PlanBeneficios) : EstadoBeneficios
}

/** Sin red, el texto crudo de la excepción salía en pantalla («Unable to resolve host…»), en inglés y técnico. */
internal fun mensajeErrorPlan(error: Throwable): String = when (error) {
    is app.lukapp.datos.ErrorLukApp -> error.message ?: "No se pudo consultar tu plan."
    else -> when (val t = app.lukapp.datos.traducirError("No se pudo consultar tu plan", error)) {
        is app.lukapp.datos.SinConexion -> "Sin conexión. Revisa tu internet y vuelve a intentar."
        else -> t.message ?: "No se pudo consultar tu plan."
    }
}
