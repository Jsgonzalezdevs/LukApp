package app.lukapp.ui.inicio

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.lukapp.dominio.MovimientoDetectado
import app.lukapp.dominio.dayLabel
import app.lukapp.dominio.formatSigned
import app.lukapp.ui.comun.Emoji
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.tema.LukApp
import app.lukapp.ui.tema.Medidas

private const val VISIBLES = 3

/** «Detectamos 2 movimientos de tus bancos»: lo que leyó el registro automático, esperando que la persona decida. */
internal fun tituloDetectados(cuantos: Int): String =
    if (cuantos == 1) "Detectamos 1 movimiento de tus bancos" else "Detectamos $cuantos movimientos de tus bancos"

@Composable
fun TarjetaDetectados(
    pendientes: List<MovimientoDetectado>,
    hoy: String,
    privacidad: Boolean,
    alRevisar: (MovimientoDetectado) -> Unit,
    alDescartar: (MovimientoDetectado) -> Unit,
) {
    if (pendientes.isEmpty()) return
    val c = LukApp.colores
    var todos by rememberSaveable { mutableStateOf(false) }
    Column(
        Modifier.padding(top = 16.dp).fillMaxWidth().clip(Medidas.formaCard).background(c.card).border(1.dp, c.accent.copy(alpha = 0.25f), Medidas.formaCard).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            Emoji("🔔", 20)
            Column(Modifier.weight(1f)) {
                Text(tituloDetectados(pendientes.size), style = LukApp.tipo.cuerpoB, color = c.ink)
                Text("Confírmalos para anotarlos. Nada se guarda sin tu visto bueno.", style = LukApp.tipo.xs, color = c.inkSoft)
            }
        }
        (if (todos) pendientes else pendientes.take(VISIBLES)).forEach { m ->
            Column(Modifier.fillMaxWidth().clip(Medidas.formaControl).background(c.soft).padding(12.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(m.descripcion, style = LukApp.tipo.de(15, 600, 1.3f), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text("${m.entidad} · ${dayLabel(m.fecha, hoy)}", style = LukApp.tipo.xs, color = c.inkSoft)
                    }
                    Text(
                        if (privacidad) "••••" else formatSigned(m.montoCop, m.tipo),
                        style = LukApp.tipo.de(15, 700, 1.3f), color = if (m.tipo == "ingreso") c.entro else c.salio,
                    )
                }
                Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Accion("Revisar y anotar", relleno = true, Modifier.weight(1f)) { alRevisar(m) }
                    Accion("Descartar", relleno = false, Modifier.weight(1f)) { alDescartar(m) }
                }
            }
        }
        if (!todos && pendientes.size > VISIBLES) Text(
            "Ver ${pendientes.size - VISIBLES} más",
            Modifier.align(Alignment.CenterHorizontally).clip(CircleShape).pulsable(alPulsar = { todos = true }).padding(horizontal = 16.dp, vertical = 8.dp),
            style = LukApp.tipo.de(14, 600, 1.3f), color = c.accent,
        )
    }
}

@Composable
private fun Accion(texto: String, relleno: Boolean, modifier: Modifier, alPulsar: () -> Unit) {
    val c = LukApp.colores
    Box(
        modifier.heightIn(min = 40.dp).clip(CircleShape)
            .then(if (relleno) Modifier.background(c.accent) else Modifier.border(1.dp, c.line, CircleShape))
            .semantics { contentDescription = texto }.pulsable(alPulsar = alPulsar).padding(horizontal = 12.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center,
    ) { Text(texto, style = LukApp.tipo.de(13, 600, 1.3f), color = if (relleno) c.onAccent else c.ink) }
}
