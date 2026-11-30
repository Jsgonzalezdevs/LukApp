package app.lukapp.ui.shell

import android.os.Build
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asComposeRenderEffect
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.layer.GraphicsLayer
import androidx.compose.ui.graphics.layer.drawLayer
import androidx.compose.ui.graphics.rememberGraphicsLayer
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.lukapp.nativo.Haptico
import app.lukapp.nativo.rememberHapticos
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.guia.anclaGuia
import app.lukapp.ui.iconos.Icono
import app.lukapp.ui.iconos.IconoLucide
import app.lukapp.ui.iconos.Lucide
import app.lukapp.ui.tema.LukApp
import app.lukapp.ui.tema.Medidas

/** `SECTIONS` de src/features/lukapp/sections.ts, en el mismo orden. */
enum class Seccion(val etiqueta: String, val icono: IconoLucide?) {
    INICIO("Inicio", Lucide.Home),
    DINERO("Dinero", Lucide.Wallet),
    MES("Mes", Lucide.BarChart3),
    ASESOR("Asesor", Lucide.UserCircle),
    AJUSTES("Más", Lucide.Menu),
    /** Fuera de la barra; mientras está abierta se marca Mes (LukAppShell.tsx). */
    CALENDARIO("Calendario financiero", null),
}

/**
 * El desenfoque de fondo de verdad (RenderEffect) solo existe desde Android 12.
 * En 8–11 la barra no puede ver lo que pasa detrás, así que no vale la pena grabarlo.
 */
private val hayDesenfoque = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S

/**
 * Lo que pasa por detrás de la barra. Compose no tiene `backdrop-filter`: el
 * contenido se graba en una capa y la barra la vuelve a pintar desenfocada en
 * su sitio. Dibujar una capa dentro de otra referencia su RenderNode y no lo
 * copia, así que el desplazamiento llega a la barra sin trabajo extra.
 */
@Stable
class FondoVidrio internal constructor(internal val capa: GraphicsLayer?) {
    internal var origen by mutableStateOf(Offset.Zero)
}

@Composable
fun rememberFondoVidrio(): FondoVidrio {
    val capa = if (hayDesenfoque) rememberGraphicsLayer() else null
    return remember(capa) { FondoVidrio(capa) }
}

/** Se pone en el contenedor del contenido que la barra debe dejar ver, nunca en la barra misma. */
fun Modifier.fuenteVidrio(fondo: FondoVidrio): Modifier {
    val capa = fondo.capa ?: return this
    return this
        .onGloballyPositioned { fondo.origen = it.positionInRoot() }
        .drawWithContent {
            capa.record { this@drawWithContent.drawContent() }
            drawLayer(capa)
        }
}

/**
 * Barra inferior de LukAppShell.tsx y lukapp.css (`.fin-navigation`, v11.11–v11.12):
 * cápsula de vidrio de 66dp, hasta 380dp de ancho y 12dp de margen a cada lado,
 * cinco botones con ícono de 22dp y su nombre debajo. La activa se envuelve
 * entera en una gota de color de acento.
 *
 * El vidrio líquido de la web es `blur(24px) saturate(1.9)` más un lente SVG que
 * dobla el fondo en los bordes. En Android 12+ se imita con el desenfoque y la
 * saturación de RenderEffect; el lente se deja fuera porque su versión AGSL
 * solo existe desde Android 13 y en la barra apenas se nota tras el desenfoque.
 * En 8–11 la cápsula queda casi opaca, como en la web sin `backdrop-filter`:
 * con solo transparencia, los textos de atrás se leerían a través de la barra.
 */
@Composable
fun BarraNavegacion(actual: Seccion, alElegir: (Seccion) -> Unit, modifier: Modifier = Modifier, fondo: FondoVidrio? = null) {
    val c = LukApp.colores
    val hapticos = rememberHapticos()
    val marcada = if (actual == Seccion.CALENDARIO) Seccion.MES else actual
    val capa = fondo?.capa
    var posicion by remember { mutableStateOf(Offset.Zero) }
    val sombra = Color(28, 25, 23).copy(alpha = 0.32f)
    Box(
        modifier
            .anclaGuia("nav")
            .widthIn(max = 380.dp)
            .fillMaxWidth()
            .height(Medidas.navAlto)
            .shadow(26.dp, CircleShape, ambientColor = sombra, spotColor = sombra)
            .clip(CircleShape)
            .onGloballyPositioned { posicion = it.positionInRoot() },
    ) {
        if (capa != null) {
            Box(
                Modifier
                    .matchParentSize()
                    .graphicsLayer { renderEffect = efectoVidrio(24.dp.toPx()) }
                    .drawBehind {
                        // La capa grabada es transparente donde no hay contenido: sin este fondo, la pantalla real
                        // se veía nítida a través del tinte y el vidrio parecía no desenfocar (pasaba en Más).
                        drawRect(c.bg)
                        val o = fondo.origen
                        translate(o.x - posicion.x, o.y - posicion.y) { drawLayer(capa) }
                    },
            )
        }
        // Encima del desenfoque, el tinte; sin él, una sola columna oscura detrás pintaría la barra entera.
        val tinte = if (capa != null) c.soft.copy(alpha = 0.58f) else c.soft.copy(alpha = 0.94f)
        Box(
            Modifier
                .matchParentSize()
                .background(tinte)
                // El reflejo especular: luz que entra por arriba y se apaga, así la cápsula se lee curva y no plana.
                .background(
                    Brush.verticalGradient(
                        0f to Color.White.copy(alpha = if (c.esOscuro) 0.10f else 0.24f),
                        0.42f to Color.White.copy(alpha = if (c.esOscuro) 0.02f else 0.04f),
                        0.6f to Color.Transparent,
                    ),
                )
                .drawBehind {
                    // `inset 0 1px 0 glass-highlight`: el filo de luz arriba.
                    drawRect(c.glassHighlight, size = size.copy(height = 1.dp.toPx()))
                }
                .border(1.dp, c.glassBorder, CircleShape),
        )
        Row(
            Modifier.fillMaxSize().padding(horizontal = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Seccion.entries.filter { it.icono != null }.forEach { seccion ->
                val activa = seccion == marcada
                val gota by animateColorAsState(
                    if (activa) c.accent.copy(alpha = 0.16f) else Color.Transparent, tween(220), label = "fondoPestana",
                )
                val filo by animateColorAsState(
                    if (activa) c.accent.copy(alpha = 0.14f) else Color.Transparent, tween(220), label = "filoPestana",
                )
                val tinta by animateColorAsState(if (activa) c.accent else c.inkSoft, tween(160), label = "tintaPestana")
                Column(
                    Modifier
                        .anclaGuia("nav-${seccion.name.lowercase()}")
                        .weight(1f)
                        .fillMaxHeight()
                        .padding(vertical = 5.dp)
                        .semantics(mergeDescendants = true) {
                            contentDescription = seccion.etiqueta
                            selected = activa
                            if (activa) stateDescription = "Sección actual"
                        }
                        .pulsable(escala = 0.94f, rol = Role.Tab) {
                            hapticos.disparar(Haptico.SELECTION)
                            alElegir(seccion)
                        }
                        .clip(CircleShape)
                        .background(gota)
                        .drawBehind {
                            if (activa) drawRect(Color.White.copy(alpha = 0.45f), size = size.copy(height = 1.dp.toPx()))
                        }
                        .border(1.dp, filo, CircleShape),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.CenterVertically),
                ) {
                    Box(Modifier.size(width = 48.dp, height = 28.dp), contentAlignment = Alignment.Center) {
                        Icono(seccion.icono!!, tamano = 22.dp, grosor = if (activa) 2.4f else 1.9f, color = tinta)
                    }
                    Text(
                        seccion.etiqueta,
                        Modifier.padding(horizontal = 2.dp),
                        style = LukApp.tipo.pie.copy(
                            fontSize = 11.sp,
                            lineHeight = 11.sp,
                            letterSpacing = 0.11.sp,
                            fontWeight = if (activa) FontWeight(650) else FontWeight.Medium,
                        ),
                        color = tinta,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

/** `blur(24px) saturate(1.9)`: el desenfoque y luego la saturación, que es lo que deja ver el color de atrás. */
private fun efectoVidrio(radio: Float): androidx.compose.ui.graphics.RenderEffect? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return null
    val desenfoque = android.graphics.RenderEffect.createBlurEffect(radio, radio, android.graphics.Shader.TileMode.CLAMP)
    val saturacion = android.graphics.ColorMatrix().apply { setSaturation(1.9f) }
    val color = android.graphics.RenderEffect.createColorFilterEffect(android.graphics.ColorMatrixColorFilter(saturacion), desenfoque)
    return color.asComposeRenderEffect()
}
