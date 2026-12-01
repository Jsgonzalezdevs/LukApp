package app.lukapp.ui.mas

import android.content.ClipData
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import app.lukapp.BuildConfig
import app.lukapp.datos.EstadoSincronizacion
import app.lukapp.dominio.NivelSync
import app.lukapp.dominio.administraEnPlay
import app.lukapp.dominio.detalleSync
import app.lukapp.dominio.estadoSync
import app.lukapp.dominio.fechaCorta
import app.lukapp.dominio.idDeCuenta
import app.lukapp.dominio.validarContrasenaSegura
import app.lukapp.dominio.LARGO_MAXIMO_APODO
import app.lukapp.dominio.ResultadoApodo
import app.lukapp.dominio.validarApodo
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.iconos.Icono
import app.lukapp.ui.iconos.IconoLucide
import app.lukapp.ui.iconos.Lucide
import app.lukapp.ui.tema.LukApp
import app.lukapp.ui.tema.Medidas
import app.lukapp.ui.tema.sobreFondo
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * CuentaView.tsx: quién eres, tu plan, si los datos están al día y las salidas: cerrar sesión (te vas y todo sigue
 * ahí) y eliminar cuenta (te vas y te llevas todo), que por eso pide una confirmación aparte.
 * Premium se compra aquí con Google Play (mensual o anual); Play no permite mandar a pagar por fuera
 * de la app, así que el pago en la web no se menciona.
 */
@Composable
fun PantallaCuenta(
    modelo: ModeloCuenta, estado: EstadoSincronizacion, errorSync: String?, cambiosPendientes: Int,
    alSincronizar: suspend () -> Unit, alCerrarSesion: () -> Unit, alCerrar: () -> Unit,
    alPedirCerrarSesion: () -> Unit = alCerrarSesion,
) {
    val c = LukApp.colores
    BackHandler(onBack = alCerrar)
    LaunchedEffect(Unit) { modelo.cargar() }
    val contexto = LocalContext.current
    val ambito = rememberCoroutineScope()
    val apodo by modelo.apodo.collectAsState()
    val plan by modelo.plan.collectAsState()
    val cargandoPlan by modelo.cargandoPlan.collectAsState()
    val errorPlan by modelo.errorPlan.collectAsState()
    val correo = modelo.correo
    val id = remember(modelo.idUsuario) { modelo.idUsuario?.let(::idDeCuenta) }
    var copiado by remember { mutableStateOf(false) }
    var sincronizando by remember { mutableStateOf(false) }
    var cambiando by rememberSaveable { mutableStateOf(false) }
    var nueva by rememberSaveable { mutableStateOf("") }
    var confirmar by rememberSaveable { mutableStateOf("") }
    var ver by rememberSaveable { mutableStateOf(false) }
    var guardando by remember { mutableStateOf(false) }
    var errorClave by remember { mutableStateOf<String?>(null) }
    var claveActualizada by remember { mutableStateOf(false) }
    var confirmandoBorrado by rememberSaveable { mutableStateOf(false) }
    var eliminando by remember { mutableStateOf(false) }
    var errorEliminar by remember { mutableStateOf<String?>(null) }
    var editandoApodo by rememberSaveable { mutableStateOf(false) }
    var nuevoApodo by rememberSaveable { mutableStateOf("") }
    var guardandoApodo by remember { mutableStateOf(false) }
    var errorApodo by remember { mutableStateOf<String?>(null) }
    var apodoGuardado by remember { mutableStateOf(false) }

    val hayError = estado == EstadoSincronizacion.ERROR || errorSync != null
    val (textoSync, nivel) = estadoSync(hayError, cambiosPendientes)

    Column(Modifier.fillMaxSize().background(c.bg).statusBarsPadding().navigationBarsPadding()) {
        Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 16.dp, top = 12.dp, bottom = 8.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Cuenta", Modifier.weight(1f), style = LukApp.tipo.tituloXl, color = c.ink)
            Box(Modifier.size(36.dp).clip(CircleShape).background(c.soft).semantics { contentDescription = "Cerrar" }.pulsable(alPulsar = alCerrar), contentAlignment = Alignment.Center) {
                Icono(Lucide.X, tamano = 20.dp, grosor = 2.5f, color = c.inkSoft)
            }
        }
        // Mucho aire entre grupos (28 dp) y poco dentro de ellos: así se lee qué va con qué sin necesitar rótulos.
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(top = 8.dp, bottom = 40.dp), verticalArrangement = Arrangement.spacedBy(28.dp)) {
            GrupoInset {
                Row(Modifier.fillMaxWidth().padding(20.dp), horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(56.dp).clip(CircleShape).background(c.soft).border(0.75.dp, c.line, CircleShape), contentAlignment = Alignment.Center) { Icono(Lucide.User, tamano = 26.dp, grosor = 2f, color = c.inkSoft) }
                    Column(Modifier.weight(1f)) {
                        Text(apodo ?: correo ?: "Tu cuenta", style = LukApp.tipo.de(20, 600, 1.25f, -0.01f), color = c.ink, maxLines = 1)
                        if (apodo != null) Text(correo ?: "", Modifier.padding(top = 2.dp), style = LukApp.tipo.de(14, 400, 1.4f), color = c.inkSoft, maxLines = 1)
                        if (apodoGuardado) Text("Listo, así te verán ahora ✨", Modifier.padding(top = 4.dp), style = LukApp.tipo.de(13, 600, 1.4f), color = c.entro)
                    }
                }
                if (correo != null && !editandoApodo) {
                    SeparadorFila()
                    FilaAjuste(
                        Lucide.Pencil, if (apodo != null) "Cambiar nombre" else "Ponerte nombre", chevron = true,
                        alPulsar = { nuevoApodo = apodo ?: ""; errorApodo = null; apodoGuardado = false; editandoApodo = true },
                    )
                }
                if (editandoApodo) Column(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, bottom = 20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    val foco = remember { FocusRequester() }
                    LaunchedEffect(Unit) { foco.requestFocus() }
                    Text("Tu nombre o apodo", style = LukApp.tipo.de(13, 600, 1.3f), color = c.inkSoft)
                    val guardar: () -> Unit = guardar@{
                        if (guardandoApodo) return@guardar
                        // Lo que no cumple las reglas se avisa aquí, sin gastar una llamada al servidor.
                        val validacion = validarApodo(nuevoApodo)
                        if (validacion is ResultadoApodo.Invalido) { errorApodo = validacion.error; return@guardar }
                        guardandoApodo = true; errorApodo = null
                        ambito.launch {
                            val error = modelo.cambiarApodo(nuevoApodo)
                            guardandoApodo = false
                            if (error != null) errorApodo = error else { editandoApodo = false; apodoGuardado = true }
                        }
                    }
                    BasicTextField(
                        value = nuevoApodo,
                        onValueChange = { nuevoApodo = it.take(LARGO_MAXIMO_APODO); errorApodo = null },
                        enabled = !guardandoApodo, singleLine = true,
                        textStyle = LukApp.tipo.de(16, 400, 1.3f).copy(color = c.ink), cursorBrush = SolidColor(c.accent),
                        keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
                        keyboardActions = KeyboardActions(onDone = { guardar() }),
                        modifier = Modifier.fillMaxWidth().focusRequester(foco).semantics { contentDescription = "Tu nombre o apodo" }
                            .clip(Medidas.formaControl).border(1.dp, c.line, Medidas.formaControl).background(c.bg).padding(horizontal = 12.dp, vertical = 12.dp),
                    )
                    Text("Así te ven los demás en el ranking de racha.", style = LukApp.tipo.de(12, 400, 1.4f), color = c.inkFaint)
                    errorApodo?.let { Text(it, Modifier.semantics { liveRegion = LiveRegionMode.Assertive }, style = LukApp.tipo.de(13, 500, 1.4f), color = c.salioInk) }
                    Row(Modifier.padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            Modifier.weight(1f).alpha(if (guardandoApodo) 0.6f else 1f).clip(Medidas.formaControl).background(c.accent)
                                .semantics { contentDescription = "Guardar" }.pulsable(habilitado = !guardandoApodo, alPulsar = guardar).padding(horizontal = 12.dp, vertical = 12.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically,
                        ) {
                            if (guardandoApodo) app.lukapp.ui.acceso.Girando(Lucide.Loader2, 16.dp, c.onAccent)
                            Text("Guardar", style = LukApp.tipo.de(14, 600, 1.3f), color = c.onAccent)
                        }
                        Box(
                            Modifier.clip(Medidas.formaControl).background(c.soft).semantics { contentDescription = "Cancelar" }
                                .pulsable(habilitado = !guardandoApodo, alPulsar = { editandoApodo = false; errorApodo = null }).padding(horizontal = 16.dp, vertical = 12.dp),
                            contentAlignment = Alignment.Center,
                        ) { Text("Cancelar", style = LukApp.tipo.de(14, 600, 1.3f), color = c.ink) }
                    }
                }
                SeparadorFila(desde = 20.dp)
                Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("ID de cuenta", style = LukApp.tipo.de(13, 600, 1.3f), color = c.inkSoft)
                        Text(
                            id ?: "—", Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                            style = LukApp.tipo.de(14, 400, 1.3f), color = c.ink, maxLines = 1, softWrap = false,
                        )
                    }
                    Row(
                        Modifier.alpha(if (id == null) 0.5f else 1f).clip(Medidas.formaPildora).background(c.soft).semantics { contentDescription = "Copiar ID de cuenta" }
                            .pulsable(habilitado = id != null, alPulsar = {
                                contexto.getSystemService(android.content.ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText("ID de cuenta", id))
                                copiado = true
                                ambito.launch { delay(2000); copiado = false }
                            }).padding(horizontal = 14.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icono(if (copiado) Lucide.Check else Lucide.Copy, tamano = 14.dp, grosor = 2.5f, color = c.ink)
                        Text(if (copiado) "Copiado" else "Copiar", style = LukApp.tipo.de(13, 600, 1.3f), color = c.ink)
                    }
                }
            }

            Column {
                EncabezadoGrupo("Tu plan")
                GrupoInset {
                    Column(Modifier.fillMaxWidth().padding(20.dp)) {
                        val p = plan
                        if (p == null && cargandoPlan) Text("Consultando tus beneficios…", style = LukApp.tipo.de(14, 400, 1.4f), color = c.inkSoft)
                        if (p != null) {
                            // El nombre del plan manda; lo que lo acompaña («gratis para siempre», «hasta…») baja de tono.
                            val (nombrePlan, detallePlan) = if (p.esPremium) "Premium" to (p.venceEn?.let { " hasta ${fechaCorta(it)}" } ?: "") else "Normal" to " — gratis para siempre"
                            Text(
                                androidx.compose.ui.text.buildAnnotatedString {
                                    append(nombrePlan)
                                    addStyle(LukApp.tipo.de(24, 700, 1.2f, -0.02f).toSpanStyle(), 0, length)
                                    val inicio = length
                                    append(detallePlan)
                                    addStyle(LukApp.tipo.de(15, 400, 1.2f).toSpanStyle().copy(color = c.inkSoft), inicio, length)
                                },
                                style = LukApp.tipo.de(24, 700, 1.3f), color = c.ink,
                            )
                            Text(
                                if (p.esPremium) "Estas son las prestaciones activas de tu Premium ahora mismo." else "Estas son las prestaciones activas de tu plan Normal.",
                                Modifier.padding(top = 8.dp, bottom = 16.dp), style = LukApp.tipo.de(13, 400, 1.55f), color = c.inkSoft,
                            )
                            PrestacionesPlan(p.beneficios)
                        }
                    }
                    val p = plan
                    if (p != null) {
                        SeparadorFila(desde = 20.dp)
                        Row(
                            Modifier.fillMaxWidth().pulsable(escala = 0.99f, alPulsar = modelo::abrirBeneficios).heightIn(min = 52.dp).padding(horizontal = 20.dp, vertical = 12.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text("Ver beneficios de Premium", Modifier.weight(1f), style = LukApp.tipo.de(15, 600, 1.4f), color = c.accent)
                            Icono(Lucide.ChevronRight, tamano = 16.dp, grosor = 2.5f, color = c.accent)
                        }
                        val suscritoEnPlay by modelo.suscritoEnPlay.collectAsState()
                        Column(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, bottom = 20.dp)) {
                            if (!p.esPremium) Text(
                                "Premium incluye ${p.beneficiosPremium} prestaciones configuradas actualmente.",
                                Modifier.padding(top = 4.dp, bottom = 16.dp), style = LukApp.tipo.de(13, 400, 1.55f), color = c.inkSoft,
                            )
                            OpcionesCompraPremium(
                                modelo, esPremium = p.esPremium,
                                administraEnPlay = administraEnPlay(p.esPremium, p.origen, suscritoEnPlay),
                                piel = PielCompra(
                                    texto = c.ink, textoSuave = c.inkSoft, boton = SolidColor(c.accent), tintaBoton = c.onAccent,
                                    borde = Color.Transparent, secundario = c.soft, error = c.salioInk,
                                    realce = RealcePlanes(
                                        fondoSecundario = c.soft, bordeSecundario = c.line, textoSecundario = c.ink,
                                        fondoInsignia = c.bg, tintaInsignia = c.accent, bordeInsignia = c.accent,
                                    ),
                                ),
                            )
                        }
                    }
                    errorPlan?.let {
                        Row(Modifier.padding(start = 20.dp, end = 20.dp, bottom = 20.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(it, Modifier.weight(1f, fill = false), style = LukApp.tipo.de(13, 600, 1.4f), color = c.salioInk)
                            Text("Reintentar", Modifier.pulsable(escala = 1f, alPulsar = { modelo.cargarPlan() }), style = LukApp.tipo.de(13, 600, 1.4f), color = c.accent)
                        }
                    }
                }
            }

            Column {
                EncabezadoGrupo("Sincronización")
                GrupoInset {
                    Column(Modifier.fillMaxWidth().padding(20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
                            // Mismos colores que el resto de la app: verde al día, ámbar pendiente, rojo con error.
                            Box(Modifier.padding(top = 7.dp).size(10.dp).clip(CircleShape).background(when (nivel) { NivelSync.ERROR -> c.salio; NivelSync.PENDIENTE -> c.warn; NivelSync.BIEN -> c.entro }))
                            Column(Modifier.weight(1f)) {
                                Text(textoSync, style = LukApp.tipo.de(17, 600, 1.4f), color = c.ink)
                                Text(detalleSync(hayError, cambiosPendientes), Modifier.padding(top = 2.dp), style = LukApp.tipo.de(13, 400, 1.55f), color = c.inkSoft)
                            }
                        }
                        Row(
                            Modifier.fillMaxWidth().alpha(if (sincronizando) 0.6f else 1f).clip(Medidas.formaControl).background(c.soft).border(0.75.dp, c.line, Medidas.formaControl)
                                .semantics { contentDescription = "Sincronizar" }
                                .pulsable(habilitado = !sincronizando, alPulsar = { sincronizando = true; ambito.launch { try { alSincronizar() } finally { sincronizando = false } } })
                                .padding(horizontal = 16.dp, vertical = 12.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically,
                        ) {
                            if (sincronizando) app.lukapp.ui.acceso.Girando(Lucide.RefreshCw, 14.dp, c.ink) else Icono(Lucide.RefreshCw, tamano = 14.dp, grosor = 2.5f, color = c.ink)
                            Text("Sincronizar", style = LukApp.tipo.de(14, 600, 1.3f), color = c.ink)
                        }
                    }
                }
            }

            GrupoInset {
                if (!cambiando) FilaAjuste(
                    Lucide.KeyRound, "Restablecer contraseña", chevron = true, descripcion = "Restablecer contraseña",
                    alPulsar = { cambiando = true; errorClave = null },
                    final = if (claveActualizada) ({
                        Icono(Lucide.Check, tamano = 14.dp, grosor = 2.5f, color = c.entro); Text("Actualizada", style = LukApp.tipo.de(13, 600, 1.3f), color = c.entro)
                    }) else null,
                ) else Column(Modifier.fillMaxWidth().padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                        FichaIcono(Lucide.KeyRound)
                        Text("Nueva contraseña", style = LukApp.tipo.de(16, 600, 1.4f), color = c.ink)
                    }
                    CampoClave(nueva, { nueva = it }, "Mínimo 6 caracteres", "Nueva contraseña", ver, !guardando) { ver = !ver }
                    CampoClave(confirmar, { confirmar = it }, "Confirmar contraseña", "Confirmar contraseña", ver, !guardando, null)
                    errorClave?.let { Text(it, style = LukApp.tipo.de(13, 600, 1.4f), color = c.salioInk) }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Boton("Cancelar", Modifier.weight(1f), c.soft, c.ink, !guardando) { cambiando = false; nueva = ""; confirmar = ""; errorClave = null }
                        Boton(if (guardando) "Guardando…" else "Guardar", Modifier.weight(1f), c.accent, c.onAccent, !guardando) {
                            errorClave = null
                            val seguridad = validarContrasenaSegura(nueva, listOf(apodo, correo))
                            if (seguridad != null) { errorClave = seguridad; return@Boton }
                            if (nueva != confirmar) { errorClave = "Las contraseñas no coinciden."; return@Boton }
                            guardando = true
                            ambito.launch {
                                val error = modelo.cambiarContrasena(nueva)
                                guardando = false
                                if (error != null) errorClave = error else {
                                    nueva = ""; confirmar = ""; cambiando = false; claveActualizada = true
                                    launch { delay(4000); claveActualizada = false }
                                }
                            }
                        }
                    }
                }
                SeparadorFila()
                FilaAjuste(Lucide.LogOut, "Cerrar sesión", chevron = true, descripcion = "Cerrar sesión", alPulsar = alPedirCerrarSesion)
            }

            // Discreta a propósito: no hay que esconder la salida, pero tampoco ponerla a la altura de lo cotidiano.
            Column {
                EncabezadoGrupo("Zona de riesgo")
                if (!confirmandoBorrado) GrupoInset {
                    FilaAjuste(
                        Lucide.Trash2, "Eliminar cuenta", tinta = c.salioInk, tintaFicha = c.salioInk, descripcion = "Eliminar cuenta",
                        alPulsar = { confirmandoBorrado = true },
                    )
                } else GrupoInset(contorno = c.salio.copy(alpha = 0.4f)) {
                    Column(Modifier.fillMaxWidth().background(c.salioBg).padding(20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
                            Icono(Lucide.AlertTriangle, Modifier.padding(top = 2.dp), tamano = 18.dp, grosor = 2.5f, color = c.salioInk)
                            Text(
                                "Esto borra tu cuenta y todos tus datos para siempre: movimientos, cuentas, metas, categorías propias. No se puede deshacer.",
                                style = LukApp.tipo.de(15, 400, 1.55f), color = c.salioInk,
                            )
                        }
                        errorEliminar?.let { Text(it, style = LukApp.tipo.de(13, 600, 1.4f), color = c.salioInk) }
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Boton("Cancelar", Modifier.weight(1f), c.card, c.ink, !eliminando) { confirmandoBorrado = false; errorEliminar = null }
                            Boton(if (eliminando) "Eliminando…" else "Sí, eliminar mi cuenta", Modifier.weight(1f), c.salio, c.onOut, !eliminando) {
                                eliminando = true; errorEliminar = null
                                ambito.launch {
                                    val error = modelo.eliminarCuenta()
                                    if (error == null) alCerrarSesion() else { errorEliminar = error; eliminando = false }
                                }
                            }
                        }
                    }
                }
            }

            // La versión, al pie: es lo primero que alguien va a decir al reportar un problema.
            Text("LukApp v${BuildConfig.VERSION_NAME.removePrefix("v").removeSuffix("-debug")}", Modifier.fillMaxWidth(), style = LukApp.tipo.xs, color = c.inkFaint, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        }
    }
}

@Composable
private fun Boton(texto: String, modifier: Modifier, fondo: androidx.compose.ui.graphics.Color, tinta: androidx.compose.ui.graphics.Color, habilitado: Boolean, alPulsar: () -> Unit) {
    Box(
        modifier.alpha(if (habilitado) 1f else 0.6f).clip(Medidas.formaControl).background(fondo).semantics { contentDescription = texto }.pulsable(habilitado = habilitado, alPulsar = alPulsar).padding(horizontal = 16.dp, vertical = 12.dp),
        contentAlignment = Alignment.Center,
    ) { Text(texto, style = LukApp.tipo.de(15, 600, 1.3f), color = tinta) }
}

@Composable
private fun CampoClave(valor: String, alCambiar: (String) -> Unit, marcador: String, descripcion: String, ver: Boolean, habilitado: Boolean, alVer: (() -> Unit)?) {
    val c = LukApp.colores
    Row(
        Modifier.fillMaxWidth().clip(Medidas.formaControl).border(1.dp, c.line, Medidas.formaControl).background(c.sobreFondo(c.card)).padding(horizontal = 12.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.weight(1f)) {
            if (valor.isEmpty()) Text(marcador, style = LukApp.tipo.de(17, 400, 1.3f), color = c.inkFaint)
            BasicTextField(
                value = valor, onValueChange = alCambiar, enabled = habilitado, singleLine = true, textStyle = LukApp.tipo.de(17, 400, 1.3f).copy(color = c.ink), cursorBrush = SolidColor(c.accent),
                visualTransformation = if (ver) VisualTransformation.None else PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password), modifier = Modifier.fillMaxWidth().semantics { contentDescription = descripcion },
            )
        }
        if (alVer != null) Box(Modifier.size(24.dp).semantics { contentDescription = if (ver) "Ocultar contraseña" else "Mostrar contraseña" }.pulsable(escala = 1f, alPulsar = alVer), contentAlignment = Alignment.Center) {
            Icono(if (ver) Lucide.EyeOff else Lucide.Eye, tamano = 16.dp, color = c.inkFaint)
        }
    }
}
