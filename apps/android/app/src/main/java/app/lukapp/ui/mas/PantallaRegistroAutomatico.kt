package app.lukapp.ui.mas

import android.content.Intent
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import app.lukapp.dominio.APPS_DE_BANCOS
import app.lukapp.nativo.RegistroAutomatico
import app.lukapp.ui.comun.Emoji
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.iconos.Icono
import app.lukapp.ui.iconos.Lucide
import app.lukapp.ui.tema.LukApp
import app.lukapp.ui.tema.Medidas

private const val URL_PRIVACIDAD = "https://lukapp.app/legal#privacidad"

/** «Bancolombia, Nequi, DaviPlata, Davivienda y Nu», en el orden de [APPS_DE_BANCOS]. */
internal fun bancosLegibles(): String {
    val nombres = APPS_DE_BANCOS.values.distinct()
    return if (nombres.size < 2) nombres.joinToString() else nombres.dropLast(1).joinToString(", ") + " y " + nombres.last()
}

/** En qué punto está: lo que la fila de Ajustes dice debajo del título. */
internal fun estadoRegistroAutomatico(activo: Boolean, acceso: Boolean): String = when {
    activo && acceso -> "Activo · propone lo que avisan tus bancos"
    activo -> "Falta dar el acceso en Android"
    else -> "Propone los gastos e ingresos que avisan tus bancos"
}

/**
 * Registro automático. Primero el aviso destacado que pide Google Play: qué se lee, para qué, que no sale del celular y
 * cómo apagarlo. Solo con «Aceptar» se abre la pantalla de Android donde se da el acceso; nunca se pide al abrir la app.
 */
@Composable
fun PantallaRegistroAutomatico(alCerrar: () -> Unit) {
    val c = LukApp.colores
    val contexto = LocalContext.current
    BackHandler(onBack = alCerrar)
    var activo by remember { mutableStateOf(RegistroAutomatico.activo(contexto)) }
    var acceso by remember { mutableStateOf(RegistroAutomatico.tieneAcceso(contexto)) }
    // Al volver de los ajustes de Android se mira otra vez si dio el acceso.
    LifecycleResumeEffect(Unit) {
        activo = RegistroAutomatico.activo(contexto)
        acceso = RegistroAutomatico.tieneAcceso(contexto)
        onPauseOrDispose { }
    }
    fun abrirAjustesAndroid() = runCatching { contexto.startActivity(RegistroAutomatico.intencionAjustes(contexto)) }

    Column(Modifier.fillMaxSize().background(c.bg).statusBarsPadding().navigationBarsPadding()) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Registro automático", Modifier.weight(1f), style = LukApp.tipo.titulo, color = c.ink)
            Box(Modifier.size(36.dp).clip(CircleShape).background(c.soft).semantics { contentDescription = "Cerrar" }.pulsable(alPulsar = alCerrar), contentAlignment = Alignment.Center) {
                Icono(Lucide.X, tamano = 20.dp, grosor = 2.5f, color = c.inkSoft)
            }
        }
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).padding(bottom = 32.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            when {
                !activo -> AvisoDestacado(
                    alAceptar = {
                        RegistroAutomatico.activar(contexto, true)
                        activo = true
                        if (!acceso) abrirAjustesAndroid()
                    },
                    alRechazar = alCerrar,
                    alVerPrivacidad = { runCatching { contexto.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(URL_PRIVACIDAD)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } },
                )
                !acceso -> Tarjeta {
                    Emoji("👉", 28)
                    Text("Falta un paso", Modifier.padding(top = 8.dp), style = LukApp.tipo.cuerpoB, color = c.ink)
                    Text(
                        "En la pantalla de Android que se abre, busca «LukApp» y actívalo. Después vuelve aquí.",
                        Modifier.padding(top = 4.dp), style = LukApp.tipo.de(15, 400, 1.5f), color = c.inkSoft,
                    )
                    BotonAncho("Abrir ajustes de Android", relleno = true, modifier = Modifier.padding(top = 16.dp)) { abrirAjustesAndroid() }
                    BotonAncho("Mejor no", modifier = Modifier.padding(top = 8.dp)) { RegistroAutomatico.activar(contexto, false); activo = false }
                }
                else -> Tarjeta {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(32.dp).clip(CircleShape).background(c.entroBg), contentAlignment = Alignment.Center) { Icono(Lucide.Check, tamano = 18.dp, grosor = 2.5f, color = c.entro) }
                        Text("Está activo", style = LukApp.tipo.cuerpoB, color = c.ink)
                    }
                    Text(
                        "Cuando ${bancosLegibles()} te avisen un movimiento, lo verás en Inicio para confirmarlo o descartarlo. Nada se guarda sin que lo confirmes.",
                        Modifier.padding(top = 8.dp), style = LukApp.tipo.de(15, 400, 1.5f), color = c.inkSoft,
                    )
                    BotonAncho("Apagar el registro automático", modifier = Modifier.padding(top = 16.dp)) { RegistroAutomatico.activar(contexto, false); activo = false }
                    BotonAncho("Quitar el acceso en Android", modifier = Modifier.padding(top = 8.dp)) { abrirAjustesAndroid() }
                }
            }
            Text(
                "Si tu banco no aparece o un movimiento no se detecta, cuéntanos en «Funciones solicitadas».",
                Modifier.fillMaxWidth().padding(horizontal = 8.dp), style = LukApp.tipo.xs, color = c.inkFaint, textAlign = TextAlign.Center,
            )
        }
    }
}

/** El aviso destacado. Se parece a LukApp y no a un diálogo del sistema, como pide la política de Google Play. */
@Composable
private fun AvisoDestacado(alAceptar: () -> Unit, alRechazar: () -> Unit, alVerPrivacidad: () -> Unit) {
    val c = LukApp.colores
    Tarjeta {
        Emoji("🔔", 32)
        Text("LukApp leerá las notificaciones de tus bancos", Modifier.padding(top = 10.dp), style = LukApp.tipo.titulo, color = c.ink)
        Text(
            "Para proponerte tus gastos e ingresos sin que los escribas, LukApp necesita el acceso a las notificaciones de este celular.",
            Modifier.padding(top = 8.dp), style = LukApp.tipo.de(15, 400, 1.5f), color = c.inkSoft,
        )
        Column(Modifier.padding(top = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Punto("🏦", "Solo lee las de ${bancosLegibles()}. Las de cualquier otra app (mensajes, correo, redes) se ignoran sin leer lo que dicen.")
            Punto("📱", "El texto se lee en tu celular y no se envía a ningún servidor: ni el de LukApp ni el de nadie más.")
            Punto("✅", "Cada movimiento queda pendiente hasta que lo confirmes. Solo entonces se guarda en tu cuenta, como si lo hubieras anotado.")
            Punto("⏸️", "Puedes apagarlo cuando quieras aquí, en Ajustes → Registro automático, o en los ajustes de Android.")
        }
        Text(
            "Política de privacidad",
            Modifier.padding(top = 16.dp).semantics { contentDescription = "Leer la política de privacidad" }.pulsable(alPulsar = alVerPrivacidad),
            style = LukApp.tipo.de(14, 600, 1.3f), color = c.accent,
        )
        BotonAncho("Aceptar y dar el acceso", relleno = true, modifier = Modifier.padding(top = 20.dp), alPulsar = alAceptar)
        BotonAncho("Ahora no", modifier = Modifier.padding(top = 8.dp), alPulsar = alRechazar)
    }
}

@Composable
private fun Punto(emoji: String, texto: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
        Emoji(emoji, 18)
        Text(texto, Modifier.weight(1f), style = LukApp.tipo.de(15, 400, 1.5f), color = LukApp.colores.ink)
    }
}

@Composable
private fun Tarjeta(contenido: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth().clip(Medidas.formaCard).background(LukApp.colores.card).padding(20.dp)) { contenido() }
}

@Composable
private fun BotonAncho(texto: String, relleno: Boolean = false, modifier: Modifier = Modifier, alPulsar: () -> Unit) {
    val c = LukApp.colores
    Box(
        modifier.fillMaxWidth().heightIn(min = 48.dp).clip(CircleShape)
            .then(if (relleno) Modifier.background(c.accent) else Modifier.border(1.dp, c.line, CircleShape).background(Color.Transparent))
            .semantics { contentDescription = texto }.pulsable(alPulsar = alPulsar).padding(horizontal = 16.dp, vertical = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(texto, style = LukApp.tipo.de(15, 600, 1.3f), color = if (relleno) c.onAccent else c.ink)
    }
}
