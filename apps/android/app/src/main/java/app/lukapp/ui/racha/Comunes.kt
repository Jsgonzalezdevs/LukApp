package app.lukapp.ui.racha

import android.content.Context
import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp
import app.lukapp.ui.tema.LukApp
import app.lukapp.ui.tema.Medidas

/** El `amber-500` de la web: el color propio de la racha (no es verde ni rojo, así no pisa entró/salió). */
internal val AmbarRacha = Color(0xFFF59E0B)

internal fun plural(n: Int, uno: String, varios: String) = "$n ${if (n == 1) uno else varios}"

/**
 * `grayscale opacity-…` de CSS: filtro de saturación 0 solo sobre los píxeles del emoji.
 * Pintar un rectángulo gris encima (BlendMode.Saturation) también teñía el fondo transparente y salía un cuadro feo.
 */
internal fun Modifier.apagado(si: Boolean, opacidad: Float = 0.35f): Modifier =
    if (!si) this else this
        .graphicsLayer { alpha = opacidad }
        .drawWithContent {
            val filtro = Paint().apply { colorFilter = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0f) }) }
            drawIntoCanvas { lienzo ->
                lienzo.saveLayer(Rect(0f, 0f, size.width, size.height), filtro)
                this@drawWithContent.drawContent()
                lienzo.restore()
            }
        }

/** Contenedor común: superficie opaca, sin el vidrio que deja ver lo de atrás. */
@Composable
internal fun Tarjeta(modifier: Modifier = Modifier, contenido: @Composable ColumnScope.() -> Unit) {
    val c = LukApp.colores
    Column(modifier.fillMaxWidth().clip(Medidas.formaCard).background(c.bg).border(1.dp, c.line, Medidas.formaCard), content = contenido)
}

@Composable
internal fun Titulo(texto: String, extra: String? = null) {
    val c = LukApp.colores
    Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Bottom) {
        Text(texto, style = LukApp.tipo.de(15, 700, 1.3f), color = c.ink)
        if (extra != null) Text(extra, style = LukApp.tipo.de(13, 400, 1.3f), color = c.inkSoft)
    }
}

/** La hoja de compartir del sistema, con el texto ya listo (sin montos: solo el logro). */
internal fun compartirTexto(contexto: Context, texto: String) {
    val envio = Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_TEXT, texto) }
    contexto.startActivity(Intent.createChooser(envio, "Presumir mi racha").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}
