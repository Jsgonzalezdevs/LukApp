package app.lukapp.ui.asesor

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import app.lukapp.dominio.BloqueAsesor
import app.lukapp.dominio.HallazgoAsesor
import app.lukapp.dominio.MS_TIC_ESCRITURA
import app.lukapp.dominio.PropuestaSugeridaAsesor
import app.lukapp.dominio.SeccionAccionAsesor
import app.lukapp.dominio.TonoAsesor
import app.lukapp.dominio.capitalizarPalabras
import app.lukapp.dominio.etiquetaPropuesta
import app.lukapp.dominio.etiquetaTono
import app.lukapp.dominio.formatCop
import app.lukapp.dominio.pasoEscritura
import app.lukapp.dominio.segmentosMarkdown
import app.lukapp.dominio.textoParcial
import app.lukapp.dominio.trozosEscritura
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.iconos.Icono
import app.lukapp.ui.iconos.Lucide
import app.lukapp.ui.mas.animacionesReducidas
import app.lukapp.ui.tema.LukApp
import app.lukapp.ui.tema.Medidas
import kotlinx.coroutines.delay
import kotlin.math.max

/*
 * Origen: `src/components/RespuestaAsesor.tsx`. El catálogo cerrado de bloques que
 * la IA puede pedir; las cifras ya vienen puestas por el servidor desde el expediente.
 */

// Los degradados de las tarjetas de cifras (emerald/green/teal y rose/pink/fuchsia de
// Tailwind): van fijos y no del tema, igual que en la web, con texto blanco encima.
private val DegradadoEntro = listOf(Color(0xFF047857), Color(0xFF15803D), Color(0xFF115E59))
private val DegradadoSalio = listOf(Color(0xFFBE123C), Color(0xFFBE185D), Color(0xFF86198F))
private val MoradoLuki = Color(0xFF772AEA)
private val Aparece = CubicBezierEasing(0.2f, 0.8f, 0.2f, 1f)

/** `--asesor-hallazgo-tinta`: morado de marca, rojo si es para estar atento y verde si es buena noticia. */
@Composable
private fun tintaHallazgo(tono: TonoAsesor?): Color {
    val c = LukApp.colores
    return when (tono) {
        TonoAsesor.ATENTO -> c.salio
        TonoAsesor.BIEN -> c.entro
        else -> if (c.bg.luminance() < 0.5f) Color(0xFFC4B5FD) else Color(0xFF6D28D9)
    }
}

/** `TextoMarkdown`: negrillas, cursivas y listas breves, sin interpretar nada más. */
fun textoConFormato(texto: String, extra: (AnnotatedString.Builder.() -> Unit)? = null): AnnotatedString = buildAnnotatedString {
    segmentosMarkdown(texto).forEach { s ->
        when {
            s.negrilla -> withStyle(SpanStyle(fontWeight = FontWeight.SemiBold)) { append(s.texto) }
            s.cursiva -> withStyle(SpanStyle(fontStyle = FontStyle.Italic)) { append(s.texto) }
            s.codigo -> withStyle(SpanStyle(fontFamily = FontFamily.Monospace, background = Color.Black.copy(alpha = 0.05f))) { append(s.texto) }
            else -> append(s.texto)
        }
    }
    extra?.invoke(this)
}

/**
 * `useTextoProgresivo`: la respuesta ya llegó completa y limpia; se descubre palabra por
 * palabra para que se lea como alguien que contesta, sin el riesgo de mostrar una cifra
 * que luego se borra. Con las animaciones del sistema apagadas sale entera.
 */
@Composable
private fun textoQueSeEscribe(texto: String, activo: Boolean, alTerminar: () -> Unit): Pair<String, Boolean> {
    val trozos = remember(texto) { trozosEscritura(texto) }
    val reducido = animacionesReducidas()
    var cuantos by remember(texto) { mutableIntStateOf(if (activo) 0 else trozos.size) }
    val terminar by rememberUpdatedState(alTerminar)
    LaunchedEffect(texto, activo) {
        if (!activo) { cuantos = trozos.size; return@LaunchedEffect }
        if (reducido) { cuantos = trozos.size; terminar(); return@LaunchedEffect }
        val paso = pasoEscritura(trozos.size)
        var actual = 0
        while (actual < trozos.size) {
            delay(MS_TIC_ESCRITURA)
            actual = minOf(trozos.size, actual + paso)
            cuantos = actual
        }
        terminar()
    }
    val terminado = cuantos >= trozos.size
    return textoParcial(trozos, cuantos) to terminado
}

/** Entrada escalonada de lo visual cuando termina de escribirse el texto (`.asesor-revela`). */
@Composable
private fun Revela(activo: Boolean, indice: Int, contenido: @Composable () -> Unit) {
    if (!activo) { contenido(); return }
    val progreso = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        delay(listOf(0L, 60L, 140L, 220L, 300L).getOrElse(indice) { 300L })
        progreso.animateTo(1f, tween(380, easing = Aparece))
    }
    Box(Modifier.graphicsLayer { alpha = progreso.value; translationY = (1f - progreso.value) * 6.dp.toPx() }) { contenido() }
}

@Composable
private fun TarjetaCifra(etiqueta: String, valor: Long, entro: Boolean) {
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Brush.linearGradient(if (entro) DegradadoEntro else DegradadoSalio)).padding(14.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Icono(if (entro) Lucide.ArrowUpRight else Lucide.ArrowDownRight, tamano = 14.dp, grosor = 2f, color = Color.White.copy(alpha = 0.9f))
            Text(etiqueta, style = LukApp.tipo.de(11, 700, 1.3f), color = Color.White.copy(alpha = 0.9f))
        }
        Row(Modifier.padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.Bottom) {
            Text(formatCop(valor), style = LukApp.tipo.de(16, 800, 1.25f), color = Color.White)
            Text("COP", Modifier.padding(bottom = 2.dp), style = LukApp.tipo.de(9, 700, 1.2f), color = Color.White.copy(alpha = 0.8f))
        }
    }
}

@Composable
private fun Marco(contenido: @Composable () -> Unit) {
    val c = LukApp.colores
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.card).border(1.dp, c.line, RoundedCornerShape(16.dp)).padding(12.dp)) { contenido() }
}

/** Cuánto hay hoy y dónde. El saldo es neutro, no verde: ese color dice «entró». */
@Composable
private fun Saldos(b: BloqueAsesor.SaldosCuentas) {
    val c = LukApp.colores
    val grupos = listOf("🏦 En tus cuentas" to b.items.filter { !it.ahorro }, "🐷 En tus ahorros" to b.items.filter { it.ahorro })
    Marco {
        Text("Lo que tienes hoy", style = LukApp.tipo.de(11, 700, 1.3f), color = c.inkSoft)
        Row(Modifier.padding(top = 2.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.Bottom) {
            Text(formatCop(b.totalCop), style = LukApp.tipo.de(24, 800, 1.25f), color = if (b.totalCop < 0) c.salio else c.ink)
            Text("COP", Modifier.padding(bottom = 4.dp), style = LukApp.tipo.de(10, 700, 1.2f), color = c.inkSoft)
        }
        grupos.filter { it.second.isNotEmpty() }.forEach { (titulo, items) ->
            Box(Modifier.padding(top = 12.dp, bottom = 10.dp).fillMaxWidth().height(1.dp).background(c.line))
            Text(titulo, style = LukApp.tipo.de(11, 700, 1.3f), color = c.inkSoft)
            items.forEach { item ->
                Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(item.nombre, Modifier.weight(1f), style = LukApp.tipo.de(13, 600, 1.4f), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(formatCop(item.saldoCop), style = LukApp.tipo.de(13, 700, 1.4f), color = if (item.saldoCop < 0) c.salio else c.ink)
                }
            }
        }
    }
}

@Composable
private fun Barras(b: BloqueAsesor.BarrasCategorias) {
    val c = LukApp.colores
    val mayor = max(b.items.maxOf { it.valorCop }, 1L)
    Marco {
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(color = c.ink, fontWeight = FontWeight.ExtraBold)) { append("¿En qué se concentraron tus gastos?") }
                if (b.periodo.isNotEmpty()) withStyle(SpanStyle(color = c.inkSoft, fontWeight = FontWeight.SemiBold)) { append(" · ${b.periodo}") }
            },
            Modifier.padding(bottom = 8.dp), style = LukApp.tipo.de(11, 800, 1.3f),
        )
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            b.items.forEach { item ->
                Column {
                    Row(Modifier.fillMaxWidth().padding(bottom = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(capitalizarPalabras(item.nombre), Modifier.weight(1f), style = LukApp.tipo.de(11, 600, 1.3f), color = c.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        // Rojo: es plata que salió.
                        Text("${formatCop(item.valorCop)} COP", style = LukApp.tipo.de(11, 700, 1.3f), color = c.salio)
                    }
                    Box(Modifier.fillMaxWidth().height(10.dp).clip(CircleShape).background(c.salioBg)) {
                        Box(Modifier.fillMaxWidth(maxOf(0.06f, item.valorCop.toFloat() / mayor)).fillMaxHeight().clip(CircleShape).background(c.salio))
                    }
                }
            }
        }
    }
}

/** Ingresos en verde y gastos en rojo, mes a mes: el color conserva su significado. */
@Composable
private fun Tendencia(b: BloqueAsesor.Tendencia) {
    val c = LukApp.colores
    val mayor = max(b.items.maxOf { maxOf(it.ingresosCop, it.gastosCop) }, 1L).toFloat()
    val descripcion = b.items.joinToString("; ") { "${it.etiqueta}: entró ${formatCop(it.ingresosCop)}, salió ${formatCop(it.gastosCop)}" }
    Marco {
        FlowRow(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("Así vienen tus meses", style = LukApp.tipo.de(11, 800, 1.3f), color = c.ink)
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                listOf("Entró" to c.entro, "Salió" to c.salio).forEach { (t, color) ->
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(8.dp).clip(CircleShape).background(color))
                        Text(t, style = LukApp.tipo.de(10, 600, 1.3f), color = c.inkSoft)
                    }
                }
            }
        }
        Row(Modifier.fillMaxWidth().height(112.dp).semantics { contentDescription = descripcion }, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            b.items.forEach { item ->
                Column(Modifier.weight(1f).fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.Bottom)) {
                    Row(Modifier.weight(1f).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.Bottom) {
                        listOf(item.ingresosCop to c.entro, item.gastosCop to c.salio).forEach { (valor, color) ->
                            Box(Modifier.width(12.dp).fillMaxHeight(maxOf(0.02f, valor / mayor)).clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp)).background(color))
                        }
                    }
                    Text(item.etiqueta, Modifier.fillMaxWidth(), style = LukApp.tipo.de(10, 600, 1.3f), color = c.inkSoft, maxLines = 1, overflow = TextOverflow.Ellipsis, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                }
            }
        }
    }
}

@Composable
private fun Bloque(b: BloqueAsesor, alIrASeccion: (SeccionAccionAsesor) -> Unit) {
    val c = LukApp.colores
    when (b) {
        is BloqueAsesor.Cifras -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (b.periodo.isNotEmpty()) Text(b.periodo, style = LukApp.tipo.de(11, 700, 1.3f), color = c.inkSoft)
            TarjetaCifra("Ingresos", b.ingresosCop, true)
            TarjetaCifra("Gastos", b.gastosCop, false)
            TarjetaCifra("Balance", b.balanceCop, b.balanceCop >= 0)
        }
        is BloqueAsesor.SaldosCuentas -> Saldos(b)
        is BloqueAsesor.BarrasCategorias -> Barras(b)
        is BloqueAsesor.Tendencia -> Tendencia(b)
        is BloqueAsesor.Alerta -> Row(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(c.card).border(1.dp, c.line, RoundedCornerShape(16.dp)).padding(12.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(Modifier.padding(top = 6.dp).size(8.dp).clip(CircleShape).background(when (b.tono) { TonoAsesor.ATENTO -> c.salio; TonoAsesor.BIEN -> c.entro; else -> c.inkFaint }))
            Column {
                Text(b.titulo, style = LukApp.tipo.de(13, 800, 1.35f), color = c.ink)
                Text(b.detalle, Modifier.padding(top = 2.dp), style = LukApp.tipo.de(13, 400, 1.6f), color = c.inkSoft)
            }
        }
        is BloqueAsesor.Accion -> Row(
            Modifier.clip(Medidas.formaControl).background(c.accent).pulsable(alPulsar = { alIrASeccion(b.seccion) }).padding(horizontal = 12.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(b.etiqueta, style = LukApp.tipo.de(13, 600, 1.4f), color = c.onAccent)
            Icono(Lucide.ArrowRight, tamano = 14.dp, grosor = 2f, color = c.onAccent)
        }
    }
}

/** El fondo de lo que Luki notó: tarjeta con un brillo morado en la esquina (`.asesor-hallazgo`). */
@Composable
private fun Modifier.fondoHallazgo(): Modifier {
    val c = LukApp.colores
    val forma = RoundedCornerShape(16.dp)
    return clip(forma)
        .background(c.card)
        .background(Brush.radialGradient(listOf(MoradoLuki.copy(alpha = 0.10f), Color.Transparent), center = androidx.compose.ui.geometry.Offset(Float.POSITIVE_INFINITY, 0f), radius = 600f))
        .border(1.dp, MoradoLuki.copy(alpha = 0.22f), forma)
}

/** `HallazgoProactivo`: va aparte de la respuesta para que se lea como un aparte del asesor. */
@Composable
fun HallazgoProactivo(h: HallazgoAsesor, deshabilitado: Boolean, alPreguntar: (String) -> Unit, alUsarPropuesta: (PropuestaSugeridaAsesor) -> Unit) {
    val c = LukApp.colores
    val tinta = tintaHallazgo(h.tono)
    Column(Modifier.fillMaxWidth().fondoHallazgo().semantics { contentDescription = "Algo que Luki notó en tus finanzas" }.padding(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Icono(Lucide.Sparkles, tamano = 12.dp, grosor = 2f, color = tinta)
            Text(etiquetaTono(h.tono).uppercase(), style = LukApp.tipo.de(10, 800, 1.3f, 0.08f), color = tinta)
        }
        Text(h.titulo, Modifier.padding(top = 4.dp), style = LukApp.tipo.de(14, 800, 1.35f), color = c.ink)
        Text(h.detalle, Modifier.padding(top = 2.dp), style = LukApp.tipo.de(13, 400, 1.6f), color = c.inkSoft)
        if (h.propuesta != null || h.pregunta != null) FlowRow(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            h.propuesta?.let { p ->
                Row(
                    Modifier.clip(Medidas.formaPildora).background(c.accent.copy(alpha = if (deshabilitado) 0.5f else 1f)).pulsable(habilitado = !deshabilitado, alPulsar = { alUsarPropuesta(p) }).padding(horizontal = 12.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icono(Lucide.Plus, tamano = 14.dp, grosor = 2f, color = c.onAccent)
                    Text(etiquetaPropuesta(p), style = LukApp.tipo.de(12, 700, 1.3f), color = c.onAccent)
                }
            }
            h.pregunta?.let { q ->
                Row(
                    Modifier.padding(vertical = 6.dp).pulsable(habilitado = !deshabilitado, alPulsar = { alPreguntar(q) }).graphicsLayer { alpha = if (deshabilitado) 0.5f else 1f },
                    horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(q, style = LukApp.tipo.de(12, 700, 1.3f), color = tinta)
                    Icono(Lucide.ArrowRight, tamano = 14.dp, grosor = 2f, color = tinta)
                }
            }
        }
    }
}

/**
 * `ResumenProactivo` (v11.16.1): una fila por hallazgo y no una tarjeta grande por cada
 * uno, porque en la bienvenida comparte espacio con Luki y los atajos.
 */
@Composable
fun ResumenProactivo(hallazgos: List<HallazgoAsesor>, deshabilitado: Boolean, alPreguntar: (String) -> Unit, alUsarPropuesta: (PropuestaSugeridaAsesor) -> Unit) {
    val c = LukApp.colores
    val tinta = tintaHallazgo(null)
    val progreso = remember { Animatable(0f) }
    LaunchedEffect(Unit) { progreso.animateTo(1f, tween(420, easing = Aparece)) }
    Column(
        Modifier.fillMaxWidth().graphicsLayer { alpha = progreso.value; translationY = (1f - progreso.value) * 6.dp.toPx() }
            .fondoHallazgo().semantics { contentDescription = "Lo que Luki notó en tus finanzas" }.padding(6.dp),
    ) {
        Row(Modifier.padding(start = 10.dp, end = 10.dp, top = 6.dp, bottom = 4.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Icono(Lucide.Sparkles, tamano = 12.dp, grosor = 2f, color = tinta)
            Text("ESTO NOTÉ EN TUS FINANZAS", style = LukApp.tipo.de(10, 800, 1.3f, 0.08f), color = tinta)
        }
        hallazgos.forEach { h ->
            Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 2.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Row(
                    Modifier.weight(1f).clip(RoundedCornerShape(12.dp)).pulsable(habilitado = !deshabilitado && h.pregunta != null, alPulsar = { h.pregunta?.let(alPreguntar) })
                        .semantics { contentDescription = h.detalle }.padding(horizontal = 6.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(Modifier.size(8.dp).clip(CircleShape).background(when (h.tono) { TonoAsesor.ATENTO -> c.salio; TonoAsesor.BIEN -> c.entro; else -> tinta }))
                    Column(Modifier.weight(1f)) {
                        Text(h.titulo, style = LukApp.tipo.de(13, 700, 1.35f), color = c.ink, maxLines = 2, overflow = TextOverflow.Ellipsis)
                        h.pregunta?.let { Text(it, style = LukApp.tipo.de(12, 400, 1.35f), color = c.inkFaint, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                    }
                }
                h.propuesta?.let { p ->
                    Row(
                        Modifier.clip(Medidas.formaPildora).background(c.card).border(1.dp, c.line, Medidas.formaPildora)
                            .semantics { contentDescription = etiquetaPropuesta(p) }
                            .pulsable(habilitado = !deshabilitado, alPulsar = { alUsarPropuesta(p) }).graphicsLayer { alpha = if (deshabilitado) 0.5f else 1f }
                            .padding(horizontal = 10.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icono(Lucide.Plus, tamano = 14.dp, grosor = 2f, color = c.ink)
                        Text(if (p is PropuestaSugeridaAsesor.Presupuesto) "Tope" else "Meta", style = LukApp.tipo.de(12, 700, 1.3f), color = c.ink)
                    }
                }
            }
        }
    }
}

/** `SeguimientosAsesor`: solo bajo la última respuesta; debajo de las viejas serían ruido. */
@Composable
fun SeguimientosAsesor(seguimientos: List<String>, deshabilitado: Boolean, alElegir: (String) -> Unit) {
    val c = LukApp.colores
    Column(Modifier.fillMaxWidth().padding(top = 8.dp).semantics { contentDescription = "Preguntas para seguir la conversación" }) {
        Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
        Text("Sigue explorando", Modifier.padding(start = 4.dp, top = 8.dp, bottom = 4.dp), style = LukApp.tipo.de(11, 800, 1.3f), color = c.inkFaint)
        seguimientos.forEachIndexed { i, texto ->
            Revela(true, i + 1) {
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).pulsable(habilitado = !deshabilitado, alPulsar = { alElegir(texto) })
                        .graphicsLayer { alpha = if (deshabilitado) 0.5f else 1f }.padding(horizontal = 8.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icono(Lucide.ChevronRight, tamano = 16.dp, grosor = 2f, color = c.inkFaint)
                    Text(texto, Modifier.weight(1f), style = LukApp.tipo.de(14, 600, 1.35f), color = c.ink)
                }
            }
        }
    }
}

/**
 * `RespuestaAsesor`: el texto (que se escribe si acaba de llegar) y, al terminar, los
 * bloques y el hallazgo, que entran uno tras otro.
 */
@Composable
fun RespuestaAsesor(
    m: MensajeAsesor, escribiendo: Boolean, deshabilitado: Boolean, estilo: TextStyle,
    alTerminarEscritura: () -> Unit, alIrASeccion: (SeccionAccionAsesor) -> Unit,
    alPreguntar: (String) -> Unit, alUsarPropuesta: (PropuestaSugeridaAsesor) -> Unit,
) {
    val c = LukApp.colores
    val (visible, terminado) = textoQueSeEscribe(m.texto, escribiendo, alTerminarEscritura)
    // Si se escribió en esta pantalla, lo visual entra animado al terminar.
    val revelar = remember(m.id) { escribiendo }
    if (escribiendo && !terminado) {
        val latido = rememberInfiniteTransition(label = "cursor").animateFloat(0.35f, 1f, infiniteRepeatable(tween(450), RepeatMode.Reverse), label = "latido")
        Text(textoConFormato(visible) { withStyle(SpanStyle(color = MoradoLuki.copy(alpha = latido.value))) { append(" ●") } }, style = estilo, color = c.ink)
        return
    }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(textoConFormato(m.texto), style = estilo, color = c.ink)
        m.bloques.forEachIndexed { i, b -> Revela(revelar, i + 1) { Bloque(b, alIrASeccion) } }
        m.hallazgo?.let { h -> Revela(revelar, m.bloques.size + 1) { HallazgoProactivo(h, deshabilitado, alPreguntar, alUsarPropuesta) } }
    }
}
