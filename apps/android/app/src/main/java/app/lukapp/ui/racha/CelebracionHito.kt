package app.lukapp.ui.racha

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.lukapp.dominio.HitoRacha
import app.lukapp.dominio.textoParaCompartir
import app.lukapp.ui.comun.Emoji
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.iconos.Icono
import app.lukapp.ui.iconos.Lucide
import app.lukapp.ui.mas.animacionesReducidas
import app.lukapp.ui.tema.LukApp
import app.lukapp.ui.tema.Medidas

private val CONFETI = listOf("🎉", "✨", "🔥", "🎊", "⭐")
private val FORMA = RoundedCornerShape(Medidas.rSheet)

/**
 * CelebracionHito.tsx: tarjeta de felicitación al cruzar un hito de racha. El confeti es adorno puro
 * (fuera de la accesibilidad) y se apaga con las animaciones del sistema desactivadas.
 * `diasPremium` son los días que este hito dejó listos para reclamar; `alVerPremio` lleva a la racha,
 * donde está el botón para activarlos.
 */
@Composable
fun CelebracionHito(hito: HitoRacha, diasPremium: Int?, alVerPremio: (() -> Unit)?, alCerrar: () -> Unit) {
    val c = LukApp.colores
    val contexto = LocalContext.current
    val reducidas = animacionesReducidas()
    val conPremio = diasPremium != null && alVerPremio != null
    BackHandler(onBack = alCerrar)

    val escala = remember { Animatable(if (reducidas) 1f else 0.85f) }
    LaunchedEffect(Unit) { escala.animateTo(1f, tween(250)) }

    BoxWithConstraints(
        Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.6f))
            .clickable(remember { MutableInteractionSource() }, indication = null) {},
        contentAlignment = Alignment.Center,
    ) {
        if (!reducidas) {
            val alto = maxHeight
            val ancho = maxWidth
            Box(Modifier.fillMaxSize().clearAndSetSemantics {}) {
                repeat(22) { i ->
                    val caida = remember { Animatable(0f) }
                    LaunchedEffect(Unit) {
                        kotlinx.coroutines.delay(((i % 7) * 120).toLong())
                        caida.animateTo(1f, tween((2200 + (i % 5) * 300), easing = FastOutLinearInEasing))
                    }
                    Emoji(
                        CONFETI[i % CONFETI.size], 22,
                        Modifier.offset(x = ancho * (((i * 37) % 100) / 100f), y = (-32).dp)
                            .graphicsLayer {
                                translationY = (alto.toPx() * 1.1f + 40.dp.toPx()) * caida.value
                                rotationZ = 360f * caida.value
                                // Se mantiene opaco casi todo el recorrido y se desvanece al final, como `opacity: [1, 1, 0]`.
                                alpha = if (caida.value < 0.5f) 1f else (1f - (caida.value - 0.5f) * 2f).coerceIn(0f, 1f)
                            },
                    )
                }
            }
        }
        Column(
            Modifier.safeDrawingPadding().padding(16.dp).widthIn(max = 384.dp).fillMaxWidth()
                .graphicsLayer { scaleX = escala.value; scaleY = escala.value; alpha = ((escala.value - 0.85f) / 0.15f).coerceIn(0f, 1f) }
                .clip(FORMA).background(c.surface).border(1.dp, c.line, FORMA)
                .semantics { paneTitle = "Hito alcanzado: ${hito.titulo}" }
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Emoji(hito.emoji, 56)
            Text(hito.titulo, Modifier.padding(top = 8.dp), style = LukApp.tipo.de(20, 700, 1.25f), color = c.ink, textAlign = TextAlign.Center)
            Text("${hito.dias} días de racha", Modifier.padding(top = 4.dp), style = LukApp.tipo.de(15, 600, 1.3f), color = c.warnInk)
            Text(hito.descripcion, Modifier.padding(top = 8.dp), style = LukApp.tipo.de(13, 400, 1.4f), color = c.inkSoft, textAlign = TextAlign.Center)
            if (diasPremium != null) {
                Column(Modifier.padding(top = 12.dp).fillMaxWidth().clip(Medidas.formaCard).background(c.soft).padding(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text("🎁 Ganaste $diasPremium días de Premium", style = LukApp.tipo.de(14, 700, 1.3f), color = c.ink, textAlign = TextAlign.Center)
                    Text("Actívalos cuando quieras desde tu racha.", Modifier.padding(top = 2.dp), style = LukApp.tipo.de(13, 400, 1.35f), color = c.inkSoft, textAlign = TextAlign.Center)
                }
            }
            Column(Modifier.padding(top = 20.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                if (conPremio) BotonPrincipal("Reclamar mi Premium") { alVerPremio?.invoke() }
                Row(
                    Modifier.fillMaxWidth().clip(Medidas.formaCard).border(1.dp, c.line, Medidas.formaCard)
                        .pulsable { compartirTexto(contexto, "${hito.emoji} ${hito.titulo}: ${textoParaCompartir(hito.dias)}") }
                        .padding(vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icono(Lucide.Share2, tamano = 16.dp, color = c.ink)
                    Text("Presumir mi logro", style = LukApp.tipo.de(14, 700, 1.3f), color = c.ink)
                }
                if (conPremio) {
                    Text(
                        "Ahora no", Modifier.fillMaxWidth().pulsable(alPulsar = alCerrar).padding(vertical = 8.dp),
                        style = LukApp.tipo.de(14, 600, 1.3f), color = c.inkSoft, textAlign = TextAlign.Center,
                    )
                } else BotonPrincipal("¡A seguir la racha!", alCerrar)
            }
        }
    }
}

@Composable
private fun BotonPrincipal(texto: String, alPulsar: () -> Unit) {
    val c = LukApp.colores
    Text(
        texto, Modifier.fillMaxWidth().clip(Medidas.formaCard).background(c.accent).pulsable(alPulsar = alPulsar).padding(vertical = 12.dp),
        style = LukApp.tipo.de(15, 700, 1.3f), color = c.onAccent, textAlign = TextAlign.Center,
    )
}
