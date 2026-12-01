package app.lukapp.ui.mas

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.iconos.Icono
import app.lukapp.ui.iconos.IconoLucide
import app.lukapp.ui.iconos.Lucide
import app.lukapp.ui.tema.LukApp
import app.lukapp.ui.tema.Medidas

/*
 * Las piezas de Cuenta, al estilo de los ajustes de iOS: grupos de filas con las esquinas redondeadas y
 * separadores finos que arrancan después del ícono. Viven aparte para que la pantalla solo cuente
 * qué hay en cada grupo y no cómo se pinta.
 */

/** El margen interno de cada fila; el separador arranca pasado el ícono para que la lista respire. */
private val MargenFila = 16.dp
private val LadoFicha = 32.dp

/** Un grupo «inset»: superficie sutil con borde de un pelo, que agrupa filas relacionadas. */
@Composable
internal fun GrupoInset(modifier: Modifier = Modifier, contorno: Color = LukApp.colores.line, contenido: @Composable ColumnScope.() -> Unit) {
    val c = LukApp.colores
    Column(
        modifier.fillMaxWidth().clip(Medidas.formaCard).background(c.card).border(0.75.dp, contorno, Medidas.formaCard),
        content = contenido,
    )
}

/** Título pequeño sobre un grupo: orienta sin competir con lo que viene debajo. */
@Composable
internal fun EncabezadoGrupo(texto: String, modifier: Modifier = Modifier) {
    Text(texto, modifier.padding(start = MargenFila + 4.dp, bottom = 8.dp), style = LukApp.tipo.de(13, 600, 1.3f, 0.01f), color = LukApp.colores.inkFaint)
}

/** Separador fino entre filas de un mismo grupo. `desde` lo alinea con el texto, no con el borde de la tarjeta. */
@Composable
internal fun SeparadorFila(desde: Dp = MargenFila + LadoFicha + 12.dp) {
    Box(Modifier.fillMaxWidth().padding(start = desde).height(0.75.dp).background(LukApp.colores.line))
}

/** El cuadrito redondeado con ícono que abre cada fila, como en Ajustes de iOS. */
@Composable
internal fun FichaIcono(icono: IconoLucide, tinta: Color = LukApp.colores.ink, fondo: Color = LukApp.colores.soft) {
    Box(Modifier.size(LadoFicha).clip(androidx.compose.foundation.shape.RoundedCornerShape(9.dp)).background(fondo), contentAlignment = Alignment.Center) {
        Icono(icono, tamano = 18.dp, grosor = 2.1f, color = tinta)
    }
}

/**
 * Una fila de lista: ficha con ícono, título (y apoyo opcional) y, al final, un chevron o lo que se le ponga.
 * Sin `alPulsar` es solo informativa.
 */
@Composable
internal fun FilaAjuste(
    icono: IconoLucide, titulo: String, modifier: Modifier = Modifier,
    tinta: Color = LukApp.colores.ink, tintaFicha: Color = LukApp.colores.ink,
    apoyo: String? = null, chevron: Boolean = false, descripcion: String? = null,
    alPulsar: (() -> Unit)? = null, final: (@Composable RowScope.() -> Unit)? = null,
) {
    val c = LukApp.colores
    val base = modifier.fillMaxWidth()
        .let { if (descripcion != null) it.semantics { contentDescription = descripcion } else it }
        .let { if (alPulsar != null) it.pulsable(escala = 0.99f, alPulsar = alPulsar) else it }
    Row(
        base.heightIn(min = 56.dp).padding(horizontal = MargenFila, vertical = 12.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        FichaIcono(icono, tintaFicha)
        Column(Modifier.weight(1f)) {
            Text(titulo, style = LukApp.tipo.de(16, 500, 1.3f), color = tinta)
            if (apoyo != null) Text(apoyo, Modifier.padding(top = 2.dp), style = LukApp.tipo.de(13, 400, 1.4f), color = c.inkSoft)
        }
        final?.invoke(this)
        if (chevron) Icono(Lucide.ChevronRight, tamano = 16.dp, grosor = 2.4f, color = c.inkFaint)
    }
}

/** Una prestación del plan: contorno fino y un visto neutro (el verde es de «entró», no de decorar). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PrestacionesPlan(prestaciones: List<String>, modifier: Modifier = Modifier) {
    val c = LukApp.colores
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        prestaciones.forEach {
            Row(
                Modifier.clip(Medidas.formaPildora).background(c.soft).border(0.75.dp, c.line, Medidas.formaPildora).padding(start = 8.dp, end = 12.dp, top = 6.dp, bottom = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically,
            ) {
                Icono(Lucide.Check, tamano = 12.dp, grosor = 3f, color = c.inkSoft)
                Text(it, style = LukApp.tipo.de(13, 500, 1.2f), color = c.ink)
            }
        }
    }
}
