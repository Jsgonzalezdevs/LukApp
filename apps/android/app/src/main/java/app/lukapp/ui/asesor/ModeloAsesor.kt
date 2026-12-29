package app.lukapp.ui.asesor

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.lukapp.datos.ClienteAsesor
import app.lukapp.datos.TurnoChat
import app.lukapp.dominio.AVISO_CATEGORIA_NO_ENCONTRADA
import app.lukapp.dominio.AsesorContext
import app.lukapp.dominio.BloqueAsesor
import app.lukapp.dominio.Catalogo
import app.lukapp.dominio.EstadoReporte
import app.lukapp.dominio.HallazgoAsesor
import app.lukapp.dominio.MotivoReporte
import app.lukapp.dominio.PropuestaSugeridaAsesor
import app.lukapp.dominio.RespuestaVisualAsesor
import app.lukapp.dominio.convertirPropuestaSugerida
import app.lukapp.dominio.esPreguntaDeHallazgo
import app.lukapp.dominio.leerRespuestaVisual
import app.lukapp.dominio.pideAnalisisIA
import app.lukapp.dominio.serializarRespuestaVisual
import app.lukapp.dominio.textoEntregaPropuesta
import app.lukapp.dominio.ConexionIA
import app.lukapp.dominio.EntradaMotorFinanciero
import app.lukapp.dominio.PropuestaAsesor
import app.lukapp.dominio.detectarMovimiento
import app.lukapp.dominio.detectarPropuestaAsesor
import app.lukapp.dominio.voz.ParsedTransaction
import app.lukapp.dominio.voz.aprenderDe
import app.lukapp.dominio.elegirIndiceImagenLuki
import app.lukapp.dominio.bogotaDate
import app.lukapp.dominio.consultaPrevia
import app.lukapp.dominio.esRespuestaFallbackAsesor
import app.lukapp.dominio.libroDeConsulta
import app.lukapp.dominio.idsPasivos
import app.lukapp.dominio.reconstruirConsultaDeuda
import app.lukapp.dominio.responderAsesor
import app.lukapp.dominio.responderAyudaLukApp
import app.lukapp.dominio.saldosPorCajita
import app.lukapp.dominio.simularPregunta
import app.lukapp.ui.VistaInicio
import app.lukapp.datos.Transcripcion
import app.lukapp.nativo.GrabadoraVoz
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

data class MensajeAsesor(
    val id: String, val esUsuario: Boolean, val texto: String, val sugerencias: List<String> = emptyList(), val proveedor: String? = null,
    val propuesta: PropuestaAsesor? = null, val accion: ParsedTransaction? = null, val acciones: List<ParsedTransaction> = emptyList(), val propuestaGuardando: Boolean = false, val propuestaConfirmada: Boolean = false, val propuestaError: String? = null,
    /** Vista visual que el servidor ya llenó con cifras reales. */
    val bloques: List<BloqueAsesor> = emptyList(),
    /** Lo que Luki notó del expediente sin que se lo preguntaran. */
    val hallazgo: HallazgoAsesor? = null,
)

/**
 * Estado del chat del Asesor, con el orden de resolución de AsesorView.handleSend:
 * guía de LukApp, simulación, motor local si sabe responder, IA del servidor y,
 * si la IA falla, el motor local como respaldo con «Reintentar con IA».
 * Guarda cada mensaje en la conversación del servidor (como la web) y deja leer las anteriores.
 * Pendiente (no se simula): «Revisar y editar movimiento».
 */
class ModeloAsesor(
    aplicacion: android.app.Application,
    private val cliente: ClienteAsesor,
    private val transcripcion: Transcripcion,
) : androidx.lifecycle.AndroidViewModel(aplicacion) {
    val mensajes = MutableStateFlow<List<MensajeAsesor>>(emptyList())
    val pensando = MutableStateFlow(false)
    val conexion = MutableStateFlow(ConexionIA.DESPERTANDO)
    val error = MutableStateFlow<String?>(null)
    /** Pose de Luki del saludo, elegida una vez por apertura de la app (en la web, por sesión). */
    val poseLuki = elegirIndiceImagenLuki(Math.random())

    private var consulta: Job? = null
    private var ultimoTexto: String? = null
    private var contexto = AsesorContext()
    /** Una conversación abierta desde el historial: su consulta guiada se rehace con el libro (`cargarConversacion` en la web). */
    private var reconstruirConsulta = false
    private var contador = 0
    private fun nuevoId() = "msg-${System.currentTimeMillis()}-${contador++}"

    /** Dictado de la pregunta (`useDictation` de AsesorView): graba, transcribe y deja el texto en la caja, sin enviar. */
    enum class FaseDictadoAsesor { REPOSO, ESCUCHANDO, PROCESANDO }
    val faseDictado = MutableStateFlow(FaseDictadoAsesor.REPOSO)
    val errorDictado = MutableStateFlow<String?>(null)
    /** Lo transcrito, hasta que la pantalla lo agregue a la caja (`manejarDictadoFinal`) y lo consuma. */
    val textoDictado = MutableStateFlow<String?>(null)
    fun consumirTextoDictado() { textoDictado.value = null }
    private val grabadora = GrabadoraVoz(aplicacion)

    /** `alternarDictado`: empieza a escuchar, o termina y transcribe. Con el permiso ya concedido (la pantalla lo pide). */
    fun alternarDictado() {
        when (faseDictado.value) {
            FaseDictadoAsesor.PROCESANDO -> return
            FaseDictadoAsesor.ESCUCHANDO -> {
                val audio = grabadora.terminar()
                if (audio == null) { faseDictado.value = FaseDictadoAsesor.REPOSO; errorDictado.value = "No se grabó nada. Mantén la app abierta mientras hablas."; return }
                faseDictado.value = FaseDictadoAsesor.PROCESANDO
                viewModelScope.launch {
                    when (val r = transcripcion.transcribir(audio, emptyList())) {
                        is Transcripcion.Resultado.Texto -> { if (r.texto.isNotBlank()) textoDictado.value = r.texto.trim() }
                        is Transcripcion.Resultado.Error -> errorDictado.value = r.mensaje
                    }
                    faseDictado.value = FaseDictadoAsesor.REPOSO
                }
            }
            FaseDictadoAsesor.REPOSO -> {
                errorDictado.value = null
                runCatching { grabadora.iniciar() }.onSuccess { faseDictado.value = FaseDictadoAsesor.ESCUCHANDO }
                    .onFailure { errorDictado.value = "No se pudo usar el micrófono. Escríbelo a mano." }
            }
        }
    }

    override fun onCleared() { grabadora.cancelar() }

    val conversaciones = MutableStateFlow<List<ClienteAsesor.Conversacion>>(emptyList())
    val conversacionId = MutableStateFlow<String?>(null)
    val historialAbierto = MutableStateFlow(false)
    val cargandoConversacion = MutableStateFlow(false)
    val aviso = MutableStateFlow<String?>(null)
    private var memoria = emptyList<ClienteAsesor.DatoMemoria>()
    private var recordar = true
    private val candado = Mutex()
    /** El id con que quedó guardado cada mensaje de la pantalla. Lo que se habla sin cuenta no está aquí. */
    private val idsGuardados = mutableMapOf<String, String>()

    /** Insignia «Premium» del encabezado. Va ANTES del `init`: sin sesión la consulta termina al instante y la escribe. */
    val premium = MutableStateFlow(false)
    val valoraciones = MutableStateFlow<Map<String, Boolean>>(emptyMap())
    /** Las que llegaron con la conversación guardada: al reabrirla, la pantalla no debe saltar hasta un 👎 viejo. */
    val valoracionesPrevias = MutableStateFlow<Set<String>>(emptySet())
    /** Cómo va el reporte de cada respuesta marcada con 👎. Sin entrada: todavía no eligió motivo. */
    val reportes = MutableStateFlow<Map<String, EstadoReporte>>(emptyMap())
    /** Lo que Luki cuenta al abrir, antes de que la persona escriba (v11.16.0). Vacío si no hay sesión o falló. */
    val resumenProactivo = MutableStateFlow<List<HallazgoAsesor>>(emptyList())
    /** La respuesta que se está escribiendo en pantalla: lo visual y las sugerencias esperan a que termine. */
    val escribiendoId = MutableStateFlow<String?>(null)
    /** Avisos breves de la pantalla (un toast), como `mostrarToast` en la web. */
    val toast = MutableStateFlow<String?>(null)

    init { verificar() }

    private var cuentaCargada: String? = null

    /**
     * El modelo nace con la actividad, muchas veces antes de entrar: lo que dependa de la sesión se pide aquí, cada vez
     * que se abre una cuenta. Si se pidiera en el `init`, quien entra sin cerrar la app se quedaba sin resumen ni historial.
     */
    fun abrirCuenta(usuario: String) {
        if (usuario == cuentaCargada) return
        if (cuentaCargada != null) { nuevaConversacion(); conversaciones.value = emptyList(); resumenProactivo.value = emptyList() }
        cuentaCargada = usuario
        verificar()
        viewModelScope.launch {
            memoria = cliente.memoria().orEmpty()
            cliente.conversaciones()?.let { conversaciones.value = it }
        }
        // Es un cálculo sobre los datos, sin IA: si falla, la pantalla queda como siempre.
        viewModelScope.launch { resumenProactivo.value = cliente.resumenProactivo() }
    }

    fun terminoEscritura(id: String) = escribiendoId.update { if (it == id) null else it }

    private fun hallazgosConocidos(): List<HallazgoAsesor?> = resumenProactivo.value + mensajes.value.map { it.hallazgo }

    /** Guarda en orden (usuario antes que respuesta) y crea la conversación con el primer mensaje, como `guardarMensaje`. */
    private fun guardar(m: MensajeAsesor) {
        if (!recordar) return
        viewModelScope.launch {
            candado.withLock {
                var id = conversacionId.value
                if (id == null) {
                    val nueva = cliente.crearConversacion(m.texto.take(70)) ?: return@withLock
                    id = nueva.id
                    conversacionId.value = id
                    conversaciones.update { listOf(nueva) + it.filter { c -> c.id != nueva.id } }
                }
                // Con lo visual dentro: así el historial y el SuperAdmin conservan la vista.
                val texto = if (m.esUsuario) m.texto else serializarRespuestaVisual(RespuestaVisualAsesor(m.texto, m.bloques, m.sugerencias, m.hallazgo))
                val guardado = cliente.guardarMensaje(id, !m.esUsuario, texto, m.proveedor)
                if (guardado != null) {
                    if (guardado.isNotEmpty()) idsGuardados[m.id] = guardado
                    val ahora = java.time.Instant.now().toString()
                    conversaciones.update { l -> l.map { if (it.id == id) it.copy(actualizadoEn = ahora) else it }.sortedByDescending { it.actualizadoEn } }
                }
            }
        }
    }

    fun abrirHistorial() { historialAbierto.value = true }
    fun cerrarHistorial() { historialAbierto.value = false }

    fun abrirConversacion(c: ClienteAsesor.Conversacion) {
        if (cargandoConversacion.value) return
        cargandoConversacion.value = true
        viewModelScope.launch {
            val guardados = cliente.mensajes(c.id)
            if (guardados == null) aviso.value = "No pudimos abrir esa conversación."
            else {
                consulta?.cancel(); pensando.value = false; limpiarEstado()
                mensajes.value = guardados.map {
                    val visual = if (it.rol == "assistant") leerRespuestaVisual(it.texto) else null
                    MensajeAsesor(
                        it.id, it.rol != "assistant", visual?.texto ?: it.texto, visual?.seguimientos.orEmpty(), it.proveedor,
                        bloques = visual?.bloques.orEmpty(), hallazgo = visual?.hallazgo,
                    )
                }
                valoraciones.value = guardados.mapNotNull { g -> g.util?.let { g.id to it } }.toMap()
                valoracionesPrevias.value = valoraciones.value.keys
                reportes.value = guardados.filter { it.util == false && it.conMotivo }.associate { it.id to EstadoReporte.ENVIADO }
                guardados.forEach { idsGuardados[it.id] = it.id }
                escribiendoId.value = null
                conversacionId.value = c.id; recordar = c.recordar; contexto = AsesorContext(); historialAbierto.value = false
                // Aquí no están las cuentas: la consulta en curso se rehace al enviar el próximo mensaje.
                reconstruirConsulta = true
            }
            cargandoConversacion.value = false
        }
    }

    fun actualizarPlan() { viewModelScope.launch { premium.value = cliente.prestaciones().let { it.esPremium && it.asesorIa } } }

    fun verificar() {
        actualizarPlan()
        conexion.value = ConexionIA.DESPERTANDO
        viewModelScope.launch { conexion.value = if (cliente.disponible()) ConexionIA.EN_LINEA else ConexionIA.LOCAL }
    }

    /**
     * Útil (true) / no útil (false) por mensaje; tocar el mismo la quita. Queda guardada con la conversación: el [candado]
     * hace que espere a que la respuesta termine de guardarse y que dos toques seguidos lleguen en orden.
     */
    fun valorar(id: String, util: Boolean) {
        val anterior = valoraciones.value[id]
        val nueva = util.takeIf { it != anterior }
        fun poner(m: Map<String, Boolean>, v: Boolean?) = if (v == null) m - id else m + (id to v)
        valoraciones.update { poner(it, nueva) }
        valoracionesPrevias.update { it - id }
        reportes.update { if (it[id] == EstadoReporte.ENVIANDO) it else it - id }
        viewModelScope.launch {
            candado.withLock {
                val guardado = idsGuardados[id] ?: return@withLock
                if (cliente.valorar(guardado, nueva)) return@withLock
                // Si entretanto cambió de opinión, manda el último toque.
                valoraciones.update { if (it[id] == nueva) poner(it, anterior) else it }
                toast.value = "No se pudo guardar tu valoración."
            }
        }
    }

    /** Manda al equipo la respuesta marcada con 👎, con la pregunta que la originó. */
    fun reportar(id: String, motivo: MotivoReporte) {
        val l = mensajes.value
        val i = l.indexOfFirst { it.id == id }
        if (i == -1 || reportes.value[id].let { it == EstadoReporte.ENVIANDO || it == EstadoReporte.ENVIADO }) return
        val pregunta = l.subList(0, i).lastOrNull { it.esUsuario }?.texto
        reportes.update { it + (id to EstadoReporte.ENVIANDO) }
        viewModelScope.launch {
            // Con el candado: el 👎 pudo quedar en camino y su motivo tiene que llegar después.
            val ok = candado.withLock { cliente.reportar(motivo, pregunta, l[i].texto, idsGuardados[id]) }
            reportes.update { it + (id to if (ok) EstadoReporte.ENVIADO else EstadoReporte.FALLO) }
        }
    }

    /** Como `handleRegenerar`: vuelve a mandar la pregunta anterior a esa respuesta, o un resumen si no hay. */
    fun regenerar(idRespuesta: String, vista: VistaInicio) {
        val l = mensajes.value
        val i = l.indexOfFirst { it.id == idRespuesta }
        if (i == -1) return
        val pregunta = l.subList(0, i).lastOrNull { it.esUsuario }?.texto ?: "Dame un resumen de mis finanzas"
        enviar(pregunta, vista)
    }

    fun enviar(texto: String, vista: VistaInicio) = procesar(texto.trim(), vista, esReintento = false)

    /** «Reintentar con IA»: quita el respaldo local anterior y vuelve a preguntar. */
    fun reintentar(vista: VistaInicio) { ultimoTexto?.let { procesar(it, vista, esReintento = true) } }

    private fun agregarBot(
        texto: String, sugerencias: List<String> = emptyList(), proveedor: String? = null, propuesta: PropuestaAsesor? = null, accion: ParsedTransaction? = null, acciones: List<ParsedTransaction>? = null,
        bloques: List<BloqueAsesor> = emptyList(), hallazgo: HallazgoAsesor? = null, escribir: Boolean = false,
    ) {
        val m = MensajeAsesor(nuevoId(), false, texto, sugerencias, proveedor, propuesta, accion, acciones.orEmpty(), bloques = bloques, hallazgo = hallazgo)
        if (escribir) escribiendoId.value = m.id
        mensajes.update { it + m }
        guardar(m)
    }

    /**
     * `usarPropuesta`: abre la propuesta editable. Desde un mensaje se pega a él; desde el resumen inicial llega como
     * una respuesta nueva de Luki. Nada se guarda hasta que la persona pulse Confirmar.
     */
    fun usarPropuesta(sugerida: PropuestaSugeridaAsesor, catalogo: Catalogo, mensajeId: String? = null) {
        val propuesta = convertirPropuestaSugerida(sugerida, catalogo)
        if (propuesta == null) { toast.value = AVISO_CATEGORIA_NO_ENCONTRADA; return }
        if (mensajeId != null) {
            cambiar(mensajeId) { it.copy(propuesta = propuesta, propuestaConfirmada = false, propuestaError = null) }
            return
        }
        val m = MensajeAsesor(nuevoId(), false, textoEntregaPropuesta(propuesta), proveedor = "Luki", propuesta = propuesta)
        mensajes.update { it + m }
    }

    private fun limpiarEstado() { error.value = null; ultimoTexto = null }

    private fun procesar(t: String, vista: VistaInicio, esReintento: Boolean) {
        if (t.isEmpty() || pensando.value) return
        // El historial que ve la IA es el anterior a esta pregunta, como `messages.slice(-5)` en la web.
        val historial = mensajes.value.map { TurnoChat(it.id, if (it.esUsuario) "user" else "bot", it.texto) }
        val textosPrevios = mensajes.value.filter { it.esUsuario }.map { it.texto }
        if (esReintento) mensajes.update { if (it.lastOrNull()?.esUsuario == false) it.dropLast(1) else it }
        else MensajeAsesor(nuevoId(), true, t).let { u -> mensajes.update { it + u }; guardar(u) }

        val deHallazgo = esPreguntaDeHallazgo(t, hallazgosConocidos())
        val hallazgosVistos = hallazgosConocidos().mapNotNull { it?.id }
        if (!deHallazgo) responderAyudaLukApp(t)?.let { agregarBot(it, proveedor = "Guía de LukApp"); limpiarEstado(); return }

        pensando.value = true
        consulta = viewModelScope.launch {
            try {
                val libro = vista.libro
                val saldos = saldosPorCajita(libro.movimientos, libro.transacciones, idsPasivos(libro.cajitas))
                val lexico = aprenderDe(libro.transacciones)
                if (reconstruirConsulta && !esReintento) {
                    reconstruirConsulta = false
                    val reconstruida = withContext(Dispatchers.Default) { reconstruirConsultaDeuda(textosPrevios, libro.cajitas, saldos, libro.transacciones) }
                    contexto = contexto.copy(conversacionDeuda = reconstruida)
                }
                // Mientras la consulta guiada espera un dato, la respuesta es para ella: ni la
                // simulación ni la IA deben contestar por encima y dejarla colgada.
                val consultaGuiadaActiva = contexto.conversacionDeuda?.pendiente != null && !deHallazgo
                val propuesta = detectarPropuestaAsesor(t, libro.categorias, lexico)
                // Sale de la conversación y no de la última respuesta local: así el seguimiento
                // también sirve al reabrir el chat o si antes contestó la IA.
                contexto = withContext(Dispatchers.Default) {
                    contexto.copy(ultimaConsulta = consultaPrevia(textosPrevios, libroDeConsulta(libro.transacciones, libro.cajitas, libro.categorias), bogotaDate()))
                }
                suspend fun local() = withContext(Dispatchers.Default) {
                    responderAsesor(t, libro.transacciones, libro.cajitas, saldos, libro.categorias, lexico, contexto, vista.contexto.liquidez.disponibleDiarioCop)
                }
                val simulacion = if (deHallazgo || consultaGuiadaActiva) null else withContext(Dispatchers.Default) { simularPregunta(t, EntradaMotorFinanciero(libro, vista.hoy, vista.ajustes.periodo)) }
                // Una respuesta instantánea no dice nada sobre la IA: por eso no cambia el indicador a «Respuestas
                // locales» (v11.13.3), que confundía al ver que la IA sí estaba.
                if (simulacion != null) {
                    agregarBot(simulacion.respuesta, proveedor = "Luki"); limpiarEstado(); return@launch
                }
                // Los análisis («Dime mi resumen») los responde la IA con tarjetas y gráficas; el motor local queda de respaldo.
                if (!esReintento && (consultaGuiadaActiva || (propuesta == null && !deHallazgo && !pideAnalisisIA(t)))) {
                    val rapida = local()
                    if (!esRespuestaFallbackAsesor(rapida)) {
                        contexto = rapida.newContext
                        agregarBot(rapida.text, rapida.suggestions.orEmpty(), "Luki", accion = rapida.action, acciones = rapida.actions)
                        limpiarEstado(); return@launch
                    }
                }
                error.value = null; ultimoTexto = null
                val idConsulta = "asesor-${System.currentTimeMillis()}-${java.util.UUID.randomUUID()}"
                when (val r = cliente.consultar(t, historial, idConsulta, if (recordar) memoria.map { "${it.clave}: ${it.valor}" } else emptyList(), hallazgosVistos)) {
                    is ClienteAsesor.Respuesta.Texto -> {
                        // El modelo redacta, pero lo que se puede guardar lo decide el parser: sin movimiento real no hay botón.
                        val deteccion = withContext(Dispatchers.Default) { detectarMovimiento(t, libro.transacciones, libro.cajitas, libro.categorias, lexico, contexto) }
                        contexto = deteccion.newContext
                        // Si la IA contestó algo aparte en medio de la consulta de deudas, la consulta
                        // sigue esperando: se ofrece volver a ella.
                        val seguimientos = if (deteccion.newContext.conversacionDeuda?.pendiente != null) listOf("Seguir con mi consulta") + r.seguimientos else r.seguimientos
                        agregarBot(
                            r.texto, seguimientos, r.proveedor,
                            // Lo que la persona escribió manda sobre lo que Luki propone.
                            propuesta = propuesta ?: convertirPropuestaSugerida(r.propuesta, vista.catalogo),
                            accion = if (propuesta != null) null else deteccion.propuesta?.action, acciones = if (propuesta != null) null else deteccion.propuesta?.actions,
                            bloques = r.bloques, hallazgo = r.hallazgo, escribir = true,
                        )
                        conexion.value = ConexionIA.EN_LINEA
                    }
                    is ClienteAsesor.Respuesta.Error -> {
                        conexion.value = ConexionIA.LOCAL
                        error.value = r.mensaje; ultimoTexto = t
                        val respaldo = local()
                        contexto = respaldo.newContext
                        agregarBot(respaldo.text, respaldo.suggestions.orEmpty(), propuesta = propuesta, accion = if (propuesta != null) null else respaldo.action, acciones = if (propuesta != null) null else respaldo.actions)
                        // Para que Superadmin explique qué recibió la persona cuando la IA no estuvo disponible (telemetría de la web).
                        viewModelScope.launch { cliente.respaldoLocal(idConsulta, t, respaldo.text, r.mensaje) }
                    }
                }
            } finally { pensando.value = false }
        }
    }

    private fun cambiar(id: String, f: (MensajeAsesor) -> MensajeAsesor) = mensajes.update { l -> l.map { if (it.id == id) f(it) else it } }

    /** `actualizarPropuesta`: el monto nunca baja de 1, como en la web. */
    fun editarPropuesta(id: String, f: (PropuestaAsesor) -> PropuestaAsesor) =
        cambiar(id) { m -> if (m.propuesta == null || m.propuestaConfirmada) m else m.copy(propuesta = f(m.propuesta)) }

    /** `confirmarPropuesta`: guarda por la misma puerta que el resto de la app y nunca sin que la persona pulse el botón. */
    fun confirmarPropuesta(id: String, fijarPresupuesto: suspend (String, Long) -> Boolean, crearMeta: suspend (String, Long, String?) -> Boolean) {
        val p = mensajes.value.firstOrNull { it.id == id }?.propuesta ?: return
        cambiar(id) { it.copy(propuestaGuardando = true, propuestaError = null) }
        viewModelScope.launch {
            val ok = runCatching {
                when (p) {
                    is PropuestaAsesor.Presupuesto -> fijarPresupuesto(p.categoria, p.montoCop)
                    is PropuestaAsesor.Meta -> crearMeta(p.nombre, p.objetivoCop, p.fechaObjetivo)
                }
            }.getOrDefault(false)
            cambiar(id) { it.copy(propuestaGuardando = false, propuestaConfirmada = ok, propuestaError = if (ok) null else "No se pudo guardar; revisa tu conexión e inténtalo otra vez.") }
        }
    }

    fun nuevaConversacion() {
        consulta?.cancel()
        mensajes.value = emptyList(); limpiarEstado(); pensando.value = false; contexto = AsesorContext(); reconstruirConsulta = false; escribiendoId.value = null
        conversacionId.value = null; historialAbierto.value = false
    }
}
