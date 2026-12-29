package app.lukapp.ui.asesor

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp
import app.lukapp.dominio.EstadoReporte
import app.lukapp.dominio.MotivoReporte
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.tema.LukApp

/**
 * Sale al tocar 👎. Nada se envía hasta elegir un motivo, y antes se dice qué va en el reporte: la pregunta y la
 * respuesta pueden tener cifras de la persona. Google Play pide poder reportar respuestas de la IA sin salir de la app.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ReporteRespuesta(estado: EstadoReporte?, bajar: Boolean, alEnviar: (MotivoReporte) -> Unit) {
    val c = LukApp.colores
    // Los motivos salen debajo de los botones, casi siempre tapados por el campo de texto: sin bajar, parece que el 👎
    // no hizo nada. Se espera un cuadro para que ya tengan su sitio.
    val aLaVista = remember { BringIntoViewRequester() }
    LaunchedEffect(estado, bajar) { if (bajar) { withFrameNanos { }; aLaVista.bringIntoView() } }
    if (estado == EstadoReporte.ENVIADO) {
        Text("Gracias, lo recibimos y lo vamos a revisar. 🦦", Modifier.bringIntoViewRequester(aLaVista), style = LukApp.tipo.de(13, 500, 1.4f), color = c.inkSoft)
        return
    }
    val enviando = estado == EstadoReporte.ENVIANDO
    val forma = RoundedCornerShape(20.dp)
    Column(Modifier.bringIntoViewRequester(aLaVista), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("¿Qué pasó con esta respuesta?", style = LukApp.tipo.de(13, 700, 1.4f), color = c.ink)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            MotivoReporte.entries.forEach { m ->
                Box(
                    Modifier.heightIn(min = 40.dp).clip(forma).background(c.card).border(1.dp, c.line, forma)
                        .pulsable(habilitado = !enviando, alPulsar = { alEnviar(m) })
                        .graphicsLayer { alpha = if (enviando) 0.5f else 1f }.padding(horizontal = 12.dp, vertical = 10.dp),
                    contentAlignment = Alignment.Center,
                ) { Text(m.etiqueta, style = LukApp.tipo.de(13, 500, 1.3f), color = c.ink) }
            }
        }
        Text("Al elegir, el equipo de LukApp recibe tu pregunta y esta respuesta para revisarla.", style = LukApp.tipo.de(12, 400, 1.4f), color = c.inkSoft)
        if (estado == EstadoReporte.FALLO) Text("No se pudo enviar. Revisa tu conexión e inténtalo otra vez.", style = LukApp.tipo.de(13, 500, 1.4f), color = c.salio)
    }
}
