package app.lukapp.datos

import android.app.Activity
import android.content.Context
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import com.android.billingclient.api.queryProductDetails
import com.android.billingclient.api.queryPurchasesAsync
import app.lukapp.dominio.CatalogoPremium
import app.lukapp.dominio.CodigoPlay
import app.lukapp.dominio.EstadoCompra
import app.lukapp.dominio.FasePrecio
import app.lukapp.dominio.OfertaPremium
import app.lukapp.dominio.OpcionPremium
import app.lukapp.dominio.PRODUCTO_PREMIUM
import app.lukapp.dominio.ResultadoVerificacion
import app.lukapp.dominio.TEXTO_COMPRA_NO_DISPONIBLE
import app.lukapp.dominio.esReintentable
import app.lukapp.dominio.mensajeRespuestaPlay
import app.lukapp.dominio.opcionesDeCompra
import app.lukapp.dominio.sha256Hex
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * La compra de Premium con Google Play.
 *
 * Vive en el Contenedor y no en una pantalla: Play puede avisar de una compra (o de un pago
 * pendiente que se confirmó) en cualquier momento, y esa compra hay que llevarla al servidor
 * aunque la persona ya haya cerrado Cuenta. La app nunca reconoce la compra ante Play: lo hace
 * el servidor después de verificarla, así una compra que no llegó al servidor se reembolsa sola
 * a los tres días en vez de quedar cobrada sin Premium.
 */
class ClienteFacturacion(
    contexto: Context,
    private val cuenta: ClienteCuenta,
    private val idUsuario: () -> String?,
) : PurchasesUpdatedListener {
    // Main: el listener de Play llega en el hilo principal y la hoja de pago se lanza desde ahí.
    private val ambito = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private val cliente: BillingClient = BillingClient.newBuilder(contexto.applicationContext)
        .setListener(this)
        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().enablePrepaidPlans().build())
        .enableAutoServiceReconnection()
        .build()

    private val _catalogo = MutableStateFlow<CatalogoPremium>(CatalogoPremium.Cargando)
    val catalogo: StateFlow<CatalogoPremium> = _catalogo.asStateFlow()
    private val _estado = MutableStateFlow<EstadoCompra>(EstadoCompra.Libre)
    val estado: StateFlow<EstadoCompra> = _estado.asStateFlow()
    private val _suscritoEnPlay = MutableStateFlow(false)
    /** La cuenta de Google de este teléfono tiene `lukapp_premium` activa. */
    val suscritoEnPlay: StateFlow<Boolean> = _suscritoEnPlay.asStateFlow()
    private val _activada = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    /** Una compra quedó activa en el servidor: hay que recargar el plan. */
    val activada: SharedFlow<Unit> = _activada.asSharedFlow()

    private var detalles: ProductDetails? = null
    private val conexion = Mutex()
    private var cargandoCatalogo = false
    /** Tokens ya activados en esta sesión: revisar al volver a Cuenta no debe golpear al servidor otra vez. */
    private val verificados = mutableSetOf<String>()

    /**
     * Conecta con Play si hace falta. `enableAutoServiceReconnection` reconecta tras una caída, pero
     * la primera conexión (o una que Play rechazó) se reintenta aquí con una espera corta.
     */
    private suspend fun conectar(): Int = conexion.withLock {
        var codigo = CodigoPlay.SERVICIO_DESCONECTADO
        repeat(3) { intento ->
            if (cliente.isReady) return@withLock CodigoPlay.OK
            codigo = iniciarConexion()
            if (codigo == CodigoPlay.OK || !esReintentable(codigo)) return@withLock codigo
            delay(800L * (intento + 1))
        }
        codigo
    }

    private suspend fun iniciarConexion(): Int {
        val listo = CompletableDeferred<Int>()
        cliente.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(resultado: BillingResult) { listo.complete(resultado.responseCode) }
            // Si se cae antes de terminar, cuenta como desconexión; después ya lo maneja la reconexión automática.
            override fun onBillingServiceDisconnected() { listo.complete(CodigoPlay.SERVICIO_DESCONECTADO) }
        })
        return listo.await()
    }

    /** Pide a Play los precios de `lukapp_premium`. Una vez cargados no se vuelven a pedir en la sesión. */
    fun cargarCatalogo() {
        if (_catalogo.value is CatalogoPremium.Listo || cargandoCatalogo) return
        cargandoCatalogo = true
        _catalogo.value = CatalogoPremium.Cargando
        ambito.launch {
            try {
                _catalogo.value = consultarCatalogo()
            } catch (e: CancellationException) { throw e } catch (_: Exception) {
                _catalogo.value = CatalogoPremium.NoDisponible
            } finally { cargandoCatalogo = false }
        }
    }

    private suspend fun consultarCatalogo(): CatalogoPremium {
        if (conectar() != CodigoPlay.OK) return CatalogoPremium.NoDisponible
        if (cliente.isFeatureSupported(BillingClient.FeatureType.SUBSCRIPTIONS).responseCode != CodigoPlay.OK) return CatalogoPremium.NoDisponible
        val parametros = QueryProductDetailsParams.newBuilder().setProductList(
            listOf(QueryProductDetailsParams.Product.newBuilder().setProductId(PRODUCTO_PREMIUM).setProductType(BillingClient.ProductType.SUBS).build()),
        ).build()
        val resultado = cliente.queryProductDetails(parametros)
        if (resultado.billingResult.responseCode != CodigoPlay.OK) return CatalogoPremium.NoDisponible
        val producto = resultado.productDetailsList.orEmpty().firstOrNull { it.productId == PRODUCTO_PREMIUM } ?: return CatalogoPremium.NoDisponible
        val opciones = opcionesDeCompra(ofertasDe(producto))
        if (opciones.isEmpty()) return CatalogoPremium.NoDisponible
        detalles = producto
        return CatalogoPremium.Listo(opciones)
    }

    private fun ofertasDe(producto: ProductDetails): List<OfertaPremium> = producto.subscriptionOfferDetails.orEmpty().map { oferta ->
        OfertaPremium(
            idPlanBase = oferta.basePlanId, idOferta = oferta.offerId, token = oferta.offerToken,
            fases = oferta.pricingPhases.pricingPhaseList.map { FasePrecio(it.formattedPrice, it.priceAmountMicros, it.billingPeriod, it.recurrenceMode) },
        )
    }

    /** Abre la hoja de pago de Google para un plan. El resultado llega por `onPurchasesUpdated`. */
    fun comprar(actividad: Activity, opcion: OpcionPremium) {
        if (_estado.value.ocupada) return
        val producto = detalles
        val usuario = idUsuario()
        if (producto == null) { _estado.value = EstadoCompra.Error(TEXTO_COMPRA_NO_DISPONIBLE); return }
        if (usuario == null) { _estado.value = EstadoCompra.Error("Tu sesión se cerró. Vuelve a entrar para pasarte a Premium."); return }
        _estado.value = EstadoCompra.Pagando
        ambito.launch {
            if (conectar() != CodigoPlay.OK) {
                _estado.value = EstadoCompra.Error(mensajeRespuestaPlay(CodigoPlay.SERVICIO_NO_DISPONIBLE)!!)
                return@launch
            }
            val parametros = BillingFlowParams.newBuilder()
                .setProductDetailsParamsList(listOf(
                    BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(producto).setOfferToken(opcion.tokenOferta).build(),
                ))
                // El servidor compara este hash con el de quien verifica: así una compra no se le abona a otra cuenta de LukApp.
                .setObfuscatedAccountId(sha256Hex(usuario))
                .build()
            val codigo = cliente.launchBillingFlow(actividad, parametros).responseCode
            if (codigo != CodigoPlay.OK) atenderCodigo(codigo)
        }
    }

    override fun onPurchasesUpdated(resultado: BillingResult, compras: MutableList<Purchase>?) {
        val codigo = resultado.responseCode
        if (codigo == CodigoPlay.OK) ambito.launch { procesar(compras.orEmpty(), soloSinReconocer = false) }
        else atenderCodigo(codigo)
    }

    private fun atenderCodigo(codigo: Int) {
        when (codigo) {
            CodigoPlay.CANCELADO -> _estado.value = EstadoCompra.Libre
            // Ya la tiene: puede ser una compra que nunca llegó al servidor. Se verifica en vez de cobrar otra vez.
            CodigoPlay.YA_LO_TIENE -> revisarCompras(forzar = true)
            else -> _estado.value = EstadoCompra.Error(mensajeRespuestaPlay(codigo) ?: TEXTO_COMPRA_NO_DISPONIBLE)
        }
    }

    /**
     * Revisa lo que Play tiene de esta cuenta de Google. Al abrir la app solo se llevan al servidor
     * las compras sin reconocer (las que se quedaron a medio camino); con `forzar` se verifican
     * todas, porque Play dijo que la persona ya tiene la suscripción y el servidor debe saberlo.
     */
    fun revisarCompras(forzar: Boolean = false) {
        if (idUsuario() == null) return
        ambito.launch {
            try {
                if (conectar() != CodigoPlay.OK) {
                    if (forzar) _estado.value = EstadoCompra.Error(mensajeRespuestaPlay(CodigoPlay.SERVICIO_NO_DISPONIBLE)!!)
                    return@launch
                }
                val resultado = cliente.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build())
                if (resultado.billingResult.responseCode != CodigoPlay.OK) {
                    if (forzar) atenderCodigo(resultado.billingResult.responseCode)
                    return@launch
                }
                procesar(resultado.purchasesList, soloSinReconocer = !forzar)
                if (forzar && _estado.value == EstadoCompra.Pagando) _estado.value = EstadoCompra.Libre
            } catch (e: CancellationException) { throw e } catch (_: Exception) {
                if (forzar) _estado.value = EstadoCompra.Error(mensajeRespuestaPlay(CodigoPlay.ERROR)!!)
            }
        }
    }

    private suspend fun procesar(compras: List<Purchase>, soloSinReconocer: Boolean) {
        val premium = compras.filter { PRODUCTO_PREMIUM in it.products }
        _suscritoEnPlay.value = premium.any { it.purchaseState == Purchase.PurchaseState.PURCHASED }
        if (premium.isEmpty() && !soloSinReconocer) { _estado.value = EstadoCompra.Libre; return }
        for (compra in premium) when (compra.purchaseState) {
            Purchase.PurchaseState.PURCHASED -> {
                if (soloSinReconocer && (compra.isAcknowledged || compra.purchaseToken in verificados)) continue
                verificar(compra.purchaseToken)
            }
            Purchase.PurchaseState.PENDING -> _estado.value = EstadoCompra.Pendiente
        }
    }

    private suspend fun verificar(tokenCompra: String) {
        _estado.value = EstadoCompra.Verificando
        _estado.value = when (val r = cuenta.verificarCompraGoogle(tokenCompra, PRODUCTO_PREMIUM)) {
            ResultadoVerificacion.Activa -> {
                verificados += tokenCompra
                _suscritoEnPlay.value = true
                _activada.tryEmit(Unit)
                EstadoCompra.Activa
            }
            ResultadoVerificacion.Pendiente -> EstadoCompra.Pendiente
            is ResultadoVerificacion.Fallo -> EstadoCompra.Error(r.mensaje)
        }
    }

    /** Al entrar con una cuenta: el aviso de una compra anterior no le corresponde a quien entra ahora. */
    fun olvidarEstado() {
        if (_estado.value.ocupada) return
        _estado.value = EstadoCompra.Libre
        verificados.clear()
    }
}
