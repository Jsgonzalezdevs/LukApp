package app.lukapp.ui.racha

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberTimePickerState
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import app.lukapp.datos.ClienteRacha
import app.lukapp.dominio.EstadoDia
import app.lukapp.dominio.HITOS_RACHA
import app.lukapp.dominio.InfoRacha
import app.lukapp.dominio.PremioRacha
import app.lukapp.dominio.detallePremio
import app.lukapp.dominio.horaDeRecordatorio
import app.lukapp.dominio.ligaDeRacha
import app.lukapp.dominio.premiosParaMostrar
import app.lukapp.dominio.siguienteLiga
import app.lukapp.dominio.textoParaCompartir
import app.lukapp.dominio.textoReclamo
import app.lukapp.dominio.ultimosDias
import app.lukapp.nativo.RecordatorioRacha
import app.lukapp.ui.acceso.Girando
import app.lukapp.ui.comun.Emoji
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.iconos.Icono
import app.lukapp.ui.iconos.Lucide
import app.lukapp.ui.inicio.CIFRAS_TABULARES
import app.lukapp.ui.tema.LukApp
import app.lukapp.ui.tema.Medidas
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** El recordatorio vive en la cuenta (`user_metadata`): la hoja solo lo enseña y lo cambia. */
class RecordatorioHoja(val activo: Boolean, val hora: String, val alCambiar: (Boolean) -> Unit, val alHora: (String) -> Unit)

/**
 * RachaModal.tsx (v11.10): cabecera con el número grande, pestañas «Mi racha» y «Ranking», premios que se
 * reclaman con botón, los últimos 28 días, medallas, protectores y el recordatorio, con el pie fijo.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HojaRacha(info: InfoRacha, hoy: String, cliente: ClienteRacha, recordatorio: RecordatorioHoja, alCerrar: () -> Unit) {
    val c = LukApp.colores
    val contexto = LocalContext.current
    val servidor by cliente.estado.collectAsState()
    var pestana by rememberSaveable { mutableStateOf("mia") }
    BackHandler(onBack = alCerrar)

    val racha = info.rachaActual
    val liga = ligaDeRacha(racha)
    val altoMaximo = (LocalConfiguration.current.screenHeightDp * 0.92f).dp

    Box(
        Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.55f))
            .clickable(remember { MutableInteractionSource() }, indication = null, onClick = alCerrar)
            .statusBarsPadding(),
        contentAlignment = Alignment.BottomCenter,
    ) {
        Column(
            Modifier.widthIn(max = 512.dp).fillMaxWidth().heightIn(max = altoMaximo)
                .clip(Medidas.formaHoja).background(c.surface)
                // La hoja se traga los toques: solo el fondo de afuera cierra.
                .clickable(remember { MutableInteractionSource() }, indication = null) {}
                .semantics { paneTitle = "Tu racha financiera" },
        ) {
            Box(Modifier.padding(top = 8.dp).align(Alignment.CenterHorizontally).size(40.dp, 4.dp).clip(CircleShape).background(c.line))

            // Cabecera: el número es lo que la persona viene a ver.
            Box(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 16.dp)) {
                Box(
                    Modifier.align(Alignment.TopEnd).size(32.dp).clip(CircleShape).background(c.soft)
                        .semantics { contentDescription = "Cerrar" }.pulsable(alPulsar = alCerrar),
                    contentAlignment = Alignment.Center,
                ) { Icono(Lucide.X, tamano = 16.dp, color = c.inkSoft) }
                Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
                    // Solo se enciende si hoy ya anotó (v11.10.1): días protegidos o regalados no bastan.
                    Box(Modifier.size(56.dp).clip(CircleShape).background(if (info.anotadoHoy) c.warnBg else c.soft), contentAlignment = Alignment.Center) {
                        if (info.anotadoHoy) Icono(Lucide.Flame, tamano = 32.dp, color = AmbarRacha, relleno = AmbarRacha)
                        else Icono(Lucide.Flame, tamano = 32.dp, color = c.inkSoft.copy(alpha = 0.7f))
                    }
                    Text(
                        "$racha", Modifier.padding(top = 8.dp),
                        style = LukApp.tipo.de(40, 800, 1f).copy(fontFeatureSettings = CIFRAS_TABULARES), color = c.ink,
                    )
                    Text(if (racha == 1) "día de racha" else "días de racha", Modifier.padding(top = 4.dp), style = LukApp.tipo.de(15, 600, 1.3f), color = c.inkSoft)
                    FlowRow(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Chip(liga?.let { "${it.emoji} Liga ${it.nombre}" } ?: "Aún sin liga", c.warnBg, c.warnInk, negrita = true)
                        Chip("Récord ${info.rachaMaxima}", c.soft, c.inkSoft)
                        Chip("${plural(info.diasAnotadosMes, "día", "días")} este mes", c.soft, c.inkSoft)
                    }
                }
            }

            // Pestañas: lo mío / el ranking de todos.
            Row(Modifier.padding(horizontal = 20.dp).fillMaxWidth().clip(CircleShape).background(c.soft).padding(4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                listOf("mia" to "🔥 Mi racha", "ranking" to "🏆 Ranking").forEach { (id, etiqueta) ->
                    val activa = pestana == id
                    Text(
                        etiqueta,
                        Modifier.weight(1f).clip(CircleShape).background(if (activa) c.surface else Color.Transparent)
                            .semantics { selected = activa }.pulsable(rol = Role.Tab) { pestana = id }.padding(vertical = 8.dp),
                        style = LukApp.tipo.de(14, 700, 1.3f), color = if (activa) c.ink else c.inkSoft, textAlign = TextAlign.Center,
                    )
                }
            }

            Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 16.dp)) {
                if (pestana == "ranking") RankingRachaVista(cliente)
                else MiRacha(info, hoy, servidor.protectores, servidor.protectorUsado, premiosParaMostrar(servidor.premios), cliente, recordatorio)
            }

            // Pie fijo: presumir y cerrar siempre a mano.
            Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
            Row(Modifier.fillMaxWidth().navigationBarsPadding().padding(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(
                    Modifier.size(48.dp).clip(Medidas.formaCard).border(1.dp, c.line, Medidas.formaCard)
                        .semantics { contentDescription = "Presumir mi racha" }.pulsable { compartirTexto(contexto, textoParaCompartir(racha)) },
                    contentAlignment = Alignment.Center,
                ) { Icono(Lucide.Share2, tamano = 20.dp, color = c.ink) }
                Box(
                    Modifier.weight(1f).height(48.dp).clip(Medidas.formaCard).background(c.accent).pulsable(alPulsar = alCerrar),
                    contentAlignment = Alignment.Center,
                ) { Text("¡A seguir la racha!", style = LukApp.tipo.de(15, 700, 1.3f), color = c.onAccent) }
            }
        }
    }
}

@Composable
private fun Chip(texto: String, fondo: Color, tinta: Color, negrita: Boolean = false) {
    Text(
        texto, Modifier.clip(CircleShape).background(fondo).padding(horizontal = 10.dp, vertical = 4.dp),
        style = LukApp.tipo.de(13, if (negrita) 700 else 600, 1.3f), color = tinta,
    )
}

@Composable
private fun MiRacha(
    info: InfoRacha, hoy: String, protectores: Int, protectorUsado: String?, premios: List<PremioRacha>,
    cliente: ClienteRacha, recordatorio: RecordatorioHoja,
) {
    val c = LukApp.colores
    val racha = info.rachaActual
    val hito = info.proximoHito
    val proximaLiga = siguienteLiga(racha)
    val dias = ultimosDias(info.diasAnotados, hoy, 28, info.diasProtegidos)
    val mejor = maxOf(racha, info.rachaMaxima)

    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        // Hoy
        Row(
            Modifier.fillMaxWidth().clip(Medidas.formaCard).background(if (info.anotadoHoy) c.soft else c.warnBg).padding(14.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically,
        ) {
            if (info.anotadoHoy) {
                Icono(Lucide.CheckCircle2, tamano = 20.dp, color = c.inkSoft)
                Text(
                    buildAnnotatedString { withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append("Hoy ya anotaste.") }; append(" Tu racha está asegurada.") },
                    style = LukApp.tipo.de(14, 400, 1.35f), color = c.ink,
                )
            } else {
                Icono(Lucide.Flame, tamano = 20.dp, color = c.warnInk)
                Text(
                    buildAnnotatedString {
                        withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = c.warnInk)) { append("Anota algo hoy") }
                        append(" para no perder tus ${plural(racha, "día", "días")}.")
                    },
                    style = LukApp.tipo.de(14, 400, 1.35f), color = c.ink,
                )
            }
        }

        // Próxima medalla
        if (hito != null || proximaLiga != null) {
            Tarjeta(Modifier) {
                Column(Modifier.padding(16.dp)) {
                    if (hito != null) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text("${hito.emoji} ${hito.titulo}", style = LukApp.tipo.de(14, 700, 1.3f), color = c.ink)
                            Text("$racha/${hito.dias}", style = LukApp.tipo.de(13, 400, 1.3f).copy(fontFeatureSettings = CIFRAS_TABULARES), color = c.inkSoft)
                        }
                        Barra((racha.toFloat() / hito.dias).coerceIn(0f, 1f), 8, Modifier.padding(top = 8.dp))
                        Text(
                            "Te faltan ${plural(info.diasParaProximoHito ?: 0, "día", "días")}" +
                                (proximaLiga?.let { " · ${it.emoji} ${it.nombre} en ${plural(it.desde - racha, "día", "días")}" } ?: ""),
                            Modifier.padding(top = 6.dp), style = LukApp.tipo.de(13, 400, 1.35f), color = c.inkSoft,
                        )
                    } else if (proximaLiga != null) {
                        Text("${proximaLiga.emoji} ${proximaLiga.nombre} en ${plural(proximaLiga.desde - racha, "día", "días")}", style = LukApp.tipo.de(14, 400, 1.35f), color = c.ink)
                    }
                }
            }
        }

        // Premios: se activan con botón, no solos.
        Column {
            Titulo("🎁 Premios por tu constancia")
            Tarjeta(Modifier) { premios.forEachIndexed { i, p -> if (i > 0) Linea(); FilaPremio(p, racha, cliente) } }
        }

        // Últimos 28 días
        val anotados = dias.count { it.estado == EstadoDia.ANOTADO }
        Column {
            Titulo("Tus últimos 28 días", "$anotados de 28")
            Column(Modifier.semantics(mergeDescendants = true) { contentDescription = "$anotados de 28 días anotados" }, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                dias.chunked(7).forEach { semana ->
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        semana.forEach { d ->
                            val base = Modifier.weight(1f).aspectRatio(1f).clip(Medidas.formaControl)
                            Box(
                                when (d.estado) {
                                    EstadoDia.ANOTADO -> base.background(AmbarRacha)
                                    EstadoDia.PROTEGIDO -> base.background(c.bg).border(1.dp, c.line, Medidas.formaControl)
                                    EstadoDia.HOY_PENDIENTE -> base.border(2.dp, AmbarRacha, Medidas.formaControl)
                                    EstadoDia.PERDIDO -> base.background(c.soft)
                                },
                                contentAlignment = Alignment.Center,
                            ) { if (d.estado == EstadoDia.PROTEGIDO) Emoji("🛡️", 11) }
                        }
                    }
                }
            }
        }

        // Medallas: una cuadrícula compacta en vez de una lista larga y lavada.
        Column {
            Titulo("Medallas", "${HITOS_RACHA.count { mejor >= it.dias }} de ${HITOS_RACHA.size}")
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                HITOS_RACHA.chunked(4).forEach { fila ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        fila.forEach { h ->
                            val ganada = mejor >= h.dias
                            Column(
                                Modifier.weight(1f).clip(Medidas.formaCard).background(if (ganada) c.warnBg else c.soft).padding(10.dp)
                                    .semantics(mergeDescendants = true) { contentDescription = "${h.titulo}, ${h.dias} días${if (ganada) ", ganada" else ""}" },
                                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp),
                            ) {
                                Emoji(h.emoji, 26, Modifier.apagado(!ganada))
                                Text("${h.dias} días", style = LukApp.tipo.de(12, 700, 1.2f).copy(fontFeatureSettings = CIFRAS_TABULARES), color = if (ganada) c.warnInk else c.inkFaint)
                            }
                        }
                    }
                }
            }
        }

        // Protectores y recordatorio
        Tarjeta(Modifier) {
            Row(Modifier.padding(14.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Emoji("🛡️", 22)
                Column(Modifier.weight(1f)) {
                    Text("$protectores ${if (protectores == 1) "protector" else "protectores"}", style = LukApp.tipo.de(15, 700, 1.3f), color = c.ink)
                    Text(
                        if (protectorUsado != null) "Usamos uno para salvar tu racha de ayer. 🎉" else "Ganas uno cada 7 días (máximo 2) y salva un día que se te pase.",
                        style = LukApp.tipo.de(13, 400, 1.35f), color = c.inkSoft,
                    )
                }
            }
            Linea()
            FilaRecordatorio(recordatorio)
        }
    }
}

@Composable
private fun Linea() = Box(Modifier.fillMaxWidth().height(1.dp).background(LukApp.colores.line))

@Composable
private fun Barra(progreso: Float, alto: Int, modifier: Modifier = Modifier) {
    val c = LukApp.colores
    Box(modifier.fillMaxWidth().height(alto.dp).clip(CircleShape).background(c.soft)) {
        Box(Modifier.fillMaxWidth(progreso).height(alto.dp).clip(CircleShape).background(AmbarRacha))
    }
}

@Composable
private fun FilaPremio(premio: PremioRacha, racha: Int, cliente: ClienteRacha) {
    val c = LukApp.colores
    val ambito = rememberCoroutineScope()
    var reclamando by remember { mutableStateOf(false) }
    var aviso by remember { mutableStateOf<String?>(null) }
    val faltan = premio.hito - racha
    Column(Modifier.padding(14.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("${premio.diasPremium} días de Premium", style = LukApp.tipo.de(15, 700, 1.3f), color = c.ink)
                Text(detallePremio(premio, racha), style = LukApp.tipo.de(13, 400, 1.35f), color = c.inkSoft)
            }
            when {
                premio.reclamado -> Row(
                    Modifier.clip(CircleShape).background(c.soft).padding(horizontal = 10.dp, vertical = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icono(Lucide.CheckCircle2, tamano = 14.dp, color = c.inkSoft)
                    Text("Activado", style = LukApp.tipo.de(13, 700, 1.3f), color = c.inkSoft)
                }
                premio.puedeReclamar -> Row(
                    Modifier.clip(CircleShape).background(c.accent)
                        .pulsable(habilitado = !reclamando) {
                            reclamando = true; aviso = null
                            ambito.launch { aviso = textoReclamo(cliente.reclamar(premio.hito)); reclamando = false }
                        }
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (reclamando) Girando(Lucide.LoaderCircle, 16.dp, c.onAccent)
                    Text("Reclamar", style = LukApp.tipo.de(14, 700, 1.3f), color = c.onAccent)
                }
                premio.alcanzado -> Text(
                    "Guardado", Modifier.clip(CircleShape).background(c.warnBg).padding(horizontal = 10.dp, vertical = 4.dp),
                    style = LukApp.tipo.de(13, 700, 1.3f), color = c.warnInk,
                )
                else -> Emoji("🔒", 20, Modifier.apagado(true, 0.5f))
            }
        }
        if (!premio.alcanzado && faltan > 0) Barra((racha.toFloat() / premio.hito).coerceIn(0f, 1f), 6, Modifier.padding(top = 8.dp))
        aviso?.let { Text(it, Modifier.padding(top = 8.dp), style = LukApp.tipo.de(13, 600, 1.35f), color = c.ink) }
    }
}

/**
 * La fila del recordatorio. En Android el aviso es local y suena con la app cerrada, así que no hace falta
 * el «solo con LukApp abierta» de la web. Pide el permiso de notificaciones al encenderlo, nunca antes.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FilaRecordatorio(r: RecordatorioHoja) {
    val c = LukApp.colores
    val contexto = LocalContext.current
    var mensaje by remember { mutableStateOf<String?>(null) }
    var eligiendo by remember { mutableStateOf(false) }
    LaunchedEffect(mensaje) { if (mensaje != null) { delay(4000); mensaje = null } }
    val pedir = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { concedido ->
        if (concedido) { r.alCambiar(true); mensaje = "Recordatorio activado." }
        else mensaje = "Activa las notificaciones de LukApp en los ajustes del teléfono para recibir el aviso."
    }
    fun alternar() {
        when {
            r.activo -> r.alCambiar(false)
            RecordatorioRacha.hayPermiso(contexto) -> { r.alCambiar(true); mensaje = "Recordatorio activado." }
            else -> pedir.launch(android.Manifest.permission.POST_NOTIFICATIONS)
        }
    }
    Column(Modifier.padding(14.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Icono(Lucide.Bell, tamano = 20.dp, color = if (r.activo) c.warnInk else c.inkFaint)
            Column(Modifier.weight(1f)) {
                Text("Recordatorio diario", style = LukApp.tipo.de(15, 700, 1.3f), color = c.ink)
                Text("Te avisa si no has anotado hoy", style = LukApp.tipo.de(13, 400, 1.35f), color = c.inkSoft)
            }
            Switch(
                checked = r.activo, onCheckedChange = { alternar() },
                modifier = Modifier.semantics { contentDescription = "Recordatorio diario" },
                colors = SwitchDefaults.colors(checkedTrackColor = AmbarRacha, checkedThumbColor = Color.White, uncheckedTrackColor = c.line, uncheckedThumbColor = Color.White, uncheckedBorderColor = Color.Transparent),
            )
        }
        if (r.activo) {
            val (h, m) = horaDeRecordatorio(r.hora)
            Column(Modifier.padding(top = 12.dp)) {
                Linea()
                Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icono(Lucide.Clock, tamano = 14.dp, color = c.warnInk)
                        Text("Hora del recordatorio", style = LukApp.tipo.de(13, 500, 1.3f), color = c.inkSoft)
                    }
                    Text(
                        "%02d:%02d".format(h, m),
                        Modifier.clip(Medidas.formaControl).background(c.surface).border(1.dp, c.line, Medidas.formaControl)
                            .semantics { contentDescription = "Hora del recordatorio" }.pulsable(escala = 1f) { eligiendo = true }
                            .padding(horizontal = 12.dp, vertical = 4.dp),
                        style = LukApp.tipo.de(16, 700, 1.3f).copy(fontFeatureSettings = CIFRAS_TABULARES), color = c.ink,
                    )
                }
                Text(
                    "Probar notificación ahora",
                    Modifier.padding(top = 12.dp).pulsable {
                        mensaje = if (RecordatorioRacha.probar(contexto)) "Notificación de prueba enviada a tu dispositivo."
                        else "Revisa que las notificaciones estén permitidas en los ajustes del teléfono."
                    },
                    style = LukApp.tipo.de(13, 600, 1.3f).copy(textDecoration = TextDecoration.Underline), color = c.warnInk,
                )
            }
        }
        mensaje?.let { Text(it, Modifier.padding(top = 8.dp), style = LukApp.tipo.de(13, 400, 1.35f), color = c.inkSoft) }
    }
    if (eligiendo) {
        val (h, m) = horaDeRecordatorio(r.hora)
        val estado = rememberTimePickerState(initialHour = h, initialMinute = m, is24Hour = false)
        AlertDialog(
            onDismissRequest = { eligiendo = false },
            confirmButton = { TextButton(onClick = { eligiendo = false; r.alHora("%02d:%02d".format(estado.hour, estado.minute)) }) { Text("Listo") } },
            dismissButton = { TextButton(onClick = { eligiendo = false }) { Text("Cancelar") } },
            text = { TimePicker(state = estado) },
        )
    }
}
