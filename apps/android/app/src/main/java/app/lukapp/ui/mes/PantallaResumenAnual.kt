package app.lukapp.ui.mes

import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.waitForUpOrCancellation
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.lukapp.R
import app.lukapp.dominio.Catalogo
import app.lukapp.dominio.TarjetaAnual
import app.lukapp.dominio.dayLabel
import app.lukapp.dominio.formatCop
import app.lukapp.dominio.monthKeyLabel
import app.lukapp.dominio.monthKeyShort
import app.lukapp.dominio.textoAnualParaCompartir
import app.lukapp.ui.comun.colorHex
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.iconos.Icono
import app.lukapp.ui.iconos.Lucide
import app.lukapp.ui.inicio.CIFRAS_TABULARES
import app.lukapp.ui.mas.animacionesReducidas
import app.lukapp.ui.tema.LukApp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream

/** Cuánto dura cada tarjeta antes de pasar sola, como en las historias. */
private const val DURACION_TARJETA_MS = 7000f

private val VERDE = Color(0xFFB6F246)
private val ROJO = Color(0xFFFF5C92)
private val AMARILLO = Color(0xFFFDE047)

/** Origen: `ResumenAnualWrapped.tsx` (`FONDOS`). Cada capítulo con su propio color. */
private fun fondoDe(t: TarjetaAnual): Triple<Color, Color, Color> = when (t) {
    is TarjetaAnual.Intro -> Triple(Color(0xFF2B0A5E), Color(0xFF7C3AED), Color(0xFFEC4899))
    is TarjetaAnual.Movimientos -> Triple(Color(0xFF04293A), Color(0xFF0EA5E9), Color(0xFF22D3EE))
    is TarjetaAnual.Totales -> Triple(Color(0xFF0B1A0B), Color(0xFF15803D), Color(0xFFB6F246))
    is TarjetaAnual.TopCategorias -> Triple(Color(0xFF3B0764), Color(0xFFA21CAF), Color(0xFFF472B6))
    is TarjetaAnual.Meses -> Triple(Color(0xFF0C0A3E), Color(0xFF4338CA), Color(0xFF38BDF8))
    is TarjetaAnual.GastoMasGrande -> Triple(Color(0xFF450A0A), Color(0xFFE11D48), Color(0xFFFB923C))
    is TarjetaAnual.DiaFavorito -> Triple(Color(0xFF1E1B4B), Color(0xFFF59E0B), Color(0xFFEF4444))
    is TarjetaAnual.Racha -> Triple(Color(0xFF052E16), Color(0xFF16A34A), Color(0xFFFACC15))
    is TarjetaAnual.PersonalidadTarjeta -> Triple(Color(0xFF1A0533), Color(0xFF9333EA), Color(0xFFFDE047))
    is TarjetaAnual.Cierre -> Triple(Color(0xFF0B0B12), Color(0xFF6D28D9), Color(0xFFDB2777))
}

/** Dos manchas de color que se pasean despacio por el fondo. */
@Composable
private fun Fondo(colores: Triple<Color, Color, Color>, quieto: Boolean) {
    val (base, a, b) = colores
    val paseo = rememberInfiniteTransition(label = "fondo")
    val t by paseo.animateFloat(0f, 1f, infiniteRepeatable(tween(14_000, easing = LinearEasing), RepeatMode.Reverse), label = "t")
    val fase = if (quieto) 0.3f else t
    Canvas(Modifier.fillMaxSize()) {
        drawRect(base)
        val r1 = size.maxDimension * 0.8f
        val c1 = Offset(size.width * (0.1f + 0.4f * fase), size.height * (0.15f + 0.25f * fase))
        drawCircle(Brush.radialGradient(listOf(a.copy(alpha = 0.75f), Color.Transparent), c1, r1), r1, c1)
        val r2 = size.maxDimension * 0.7f
        val c2 = Offset(size.width * (0.95f - 0.45f * fase), size.height * (0.9f - 0.3f * fase))
        drawCircle(Brush.radialGradient(listOf(b.copy(alpha = 0.6f), Color.Transparent), c2, r2), r2, c2)
    }
}

/**
 * Entrada escalonada: cada pieza de la tarjeta sube y aparece un poco después de la anterior,
 * como el `staggerChildren` de la web.
 */
@Composable
private fun Entra(orden: Int, quieto: Boolean, rebote: Boolean = false, contenido: @Composable () -> Unit) {
    val avance = remember { Animatable(if (quieto) 1f else 0f) }
    LaunchedEffect(Unit) {
        if (quieto) return@LaunchedEffect
        delay(150L + orden * 280L)
        avance.animateTo(1f, if (rebote) spring(Spring.DampingRatioMediumBouncy, Spring.StiffnessLow) else spring(0.75f, 200f))
    }
    Box(
        Modifier.graphicsLayer {
            val p = avance.value
            alpha = p.coerceIn(0f, 1f)
            if (rebote) { scaleX = 0.5f + 0.5f * p; scaleY = scaleX } else translationY = (1f - p) * 28.dp.toPx()
        },
        contentAlignment = Alignment.Center,
    ) { contenido() }
}

@Composable
private fun Etiqueta(texto: String, orden: Int, quieto: Boolean) = Entra(orden, quieto) {
    Text(texto.uppercase(), style = LukApp.tipo.de(15, 700, 1.4f, 0.18f), color = Color.White.copy(alpha = 0.7f), textAlign = TextAlign.Center)
}

@Composable
private fun Titulo(texto: String, orden: Int, quieto: Boolean) = Entra(orden, quieto) {
    Text(texto, style = LukApp.tipo.de(30, 900, 1.15f), color = Color.White, textAlign = TextAlign.Center)
}

@Composable
private fun Detalle(texto: String, orden: Int, quieto: Boolean) = Entra(orden, quieto) {
    Text(texto, Modifier.widthIn(max = 360.dp), style = LukApp.tipo.de(17, 400, 1.5f), color = Color.White.copy(alpha = 0.8f), textAlign = TextAlign.Center)
}

/** La cifra grande entra de golpe con rebote, sin contar desde cero: no se muestran cifras que nunca existieron. */
@Composable
private fun CifraGigante(texto: String, orden: Int, quieto: Boolean, color: Color = Color.White) = Entra(orden, quieto, rebote = true) {
    val ancho = LocalConfiguration.current.screenWidthDp
    val tamano = (ancho * 0.13f).coerceIn(36f, 80f)
    Text(
        texto, style = LukApp.tipo.cifra.copy(fontSize = tamano.sp, lineHeight = tamano.sp, fontFeatureSettings = CIFRAS_TABULARES),
        color = color, textAlign = TextAlign.Center,
    )
}

@Composable
private fun Luki(recurso: Int, orden: Int, quieto: Boolean) = Entra(orden, quieto) {
    val vaiven = rememberInfiniteTransition(label = "luki")
    val y by vaiven.animateFloat(0f, 1f, infiniteRepeatable(tween(1500, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "y")
    Image(
        painterResource(recurso), null,
        Modifier.size(144.dp).graphicsLayer {
            if (!quieto) { translationY = -10.dp.toPx() * y; rotationZ = -3f + 6f * y }
        },
    )
}

/** Una barra que crece desde cero, una tras otra. */
@Composable
private fun Barra(fraccion: Float, color: Color, indice: Int, quieto: Boolean, vertical: Boolean, modifier: Modifier) {
    val crece = remember { Animatable(if (quieto) 1f else 0f) }
    LaunchedEffect(Unit) {
        if (quieto) return@LaunchedEffect
        delay(600L + indice * 120L)
        crece.animateTo(1f, spring(0.6f, 70f))
    }
    val f = fraccion.coerceIn(0.03f, 1f)
    Box(modifier, contentAlignment = if (vertical) Alignment.BottomCenter else Alignment.CenterStart) {
        Box(
            (if (vertical) Modifier.fillMaxWidth().fillMaxHeight(f) else Modifier.fillMaxHeight().fillMaxWidth(f))
                .graphicsLayer {
                    transformOrigin = if (vertical) androidx.compose.ui.graphics.TransformOrigin(0.5f, 1f) else androidx.compose.ui.graphics.TransformOrigin(0f, 0.5f)
                    if (vertical) scaleY = crece.value else scaleX = crece.value
                }
                .clip(CircleShape).background(color),
        )
    }
}

private fun nombreMes(mes: String) = monthKeyLabel(mes).split(" ")[0]

@Composable
private fun Contenido(t: TarjetaAnual, catalogo: Catalogo, hoy: String, quieto: Boolean) {
    when (t) {
        is TarjetaAnual.Intro -> {
            Luki(R.drawable.luki_saltando, 0, quieto)
            Etiqueta("LukApp Wrapped", 1, quieto)
            CifraGigante(t.anio.toString(), 2, quieto)
            Detalle("Tu año, tu plata. Veamos qué historia contaron tus números.", 3, quieto)
        }
        is TarjetaAnual.Movimientos -> {
            Etiqueta("Este año anotaste", 0, quieto)
            CifraGigante("%,d".format(t.total).replace(',', '.'), 1, quieto)
            Titulo("movimientos", 2, quieto)
            Detalle("Abriste tus cuentas ${t.diasActivos} de ${t.diasDelAnio} días. Constancia de la buena. 💪", 3, quieto)
        }
        is TarjetaAnual.Totales -> {
            Etiqueta("Tu año en plata", 0, quieto)
            Entra(1, quieto) { Text("Entró", style = LukApp.tipo.de(17, 600), color = Color.White.copy(alpha = 0.8f)) }
            CifraGigante(formatCop(t.totals.ingresos), 2, quieto, VERDE)
            Entra(3, quieto) { Text("Salió", style = LukApp.tipo.de(17, 600), color = Color.White.copy(alpha = 0.8f)) }
            CifraGigante(formatCop(t.totals.gastos), 4, quieto, ROJO)
            Detalle(
                if (t.totals.balance >= 0) "Te quedaron ${formatCop(t.totals.balance)} 🎉"
                else "Te faltaron ${formatCop(Math.abs(t.totals.balance))}. Pasa en las mejores familias.",
                5, quieto,
            )
        }
        is TarjetaAnual.TopCategorias -> {
            val max = (t.slices.firstOrNull()?.total ?: 1L).coerceAtLeast(1L)
            Etiqueta("Tu top ${t.slices.size} del año", 0, quieto)
            Titulo("En esto se te fue la plata", 1, quieto)
            Entra(2, quieto) {
                Column(Modifier.widthIn(max = 380.dp).fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    t.slices.forEachIndexed { i, s ->
                        val entrada = catalogo.de(s.category)
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("${i + 1}  ", style = LukApp.tipo.de(17, 700), color = Color.White.copy(alpha = 0.5f))
                                Text(entrada.nombre, Modifier.weight(1f), style = LukApp.tipo.de(17, 700), color = Color.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(formatCop(s.total), style = LukApp.tipo.de(15, 400).copy(fontFeatureSettings = CIFRAS_TABULARES), color = Color.White.copy(alpha = 0.8f))
                            }
                            Barra(
                                s.total.toFloat() / max, colorHex(entrada.color), i, quieto, vertical = false,
                                Modifier.fillMaxWidth().height(12.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.1f)),
                            )
                        }
                    }
                }
            }
        }
        is TarjetaAnual.Meses -> {
            val max = (t.serie.maxOfOrNull { it.gastos } ?: 1L).coerceAtLeast(1L)
            Etiqueta("Mes a mes", 0, quieto)
            Titulo("${nombreMes(t.masCaro.mes).replaceFirstChar { it.uppercase() }} fue tu mes más gastador", 1, quieto)
            Entra(2, quieto) {
                Row(Modifier.widthIn(max = 380.dp).fillMaxWidth().height(160.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.Bottom) {
                    t.serie.forEachIndexed { i, p ->
                        val color = when (p.month) {
                            t.masCaro.mes -> ROJO
                            t.masTranquilo?.mes -> VERDE
                            else -> Color.White.copy(alpha = 0.45f)
                        }
                        Column(Modifier.weight(1f).fillMaxHeight(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp, Alignment.Bottom)) {
                            Barra(p.gastos.toFloat() / max, color, i, quieto, vertical = true, Modifier.weight(1f).fillMaxWidth())
                            Text(monthKeyShort(p.month).take(1).uppercase(), style = LukApp.tipo.de(11, 600), color = Color.White.copy(alpha = 0.6f))
                        }
                    }
                }
            }
            Detalle(
                "Ese mes salieron ${formatCop(t.masCaro.cop)}." +
                    (t.masTranquilo?.let { " El más tranquilo fue ${nombreMes(it.mes)}, con ${formatCop(it.cop)}." } ?: ""),
                3, quieto,
            )
        }
        is TarjetaAnual.GastoMasGrande -> {
            Etiqueta("El gasto que más dolió", 0, quieto)
            CifraGigante(formatCop(t.tx.amountCop), 1, quieto)
            if (t.tx.description.isNotEmpty()) Titulo(t.tx.description, 2, quieto)
            Detalle("${catalogo.de(t.tx.category).nombre} · ${dayLabel(t.tx.occurredOn, hoy)} 😮‍💨", 3, quieto)
        }
        is TarjetaAnual.DiaFavorito -> {
            Etiqueta("Tu día de gastar", 0, quieto)
            Entra(1, quieto) { Text("Los", style = LukApp.tipo.de(20, 600), color = Color.White.copy(alpha = 0.8f)) }
            CifraGigante(t.dia, 2, quieto)
            Detalle("Ahí se fue el ${pctJs(t.pct)}% de tus gastos del año (${formatCop(t.cop)}). Ojo con ese día. 👀", 3, quieto)
        }
        is TarjetaAnual.Racha -> {
            Etiqueta("Tu racha más larga", 0, quieto)
            CifraGigante(t.dias.toString(), 1, quieto, VERDE)
            Titulo("${if (t.dias == 1) "día" else "días"} seguidos sin gastar", 2, quieto)
            Detalle(if (t.dias >= 7) "Modo monje desbloqueado. 🧘" else "El próximo año vamos por más. 🔥", 3, quieto)
        }
        is TarjetaAnual.PersonalidadTarjeta -> {
            Luki(R.drawable.luki_idea, 0, quieto)
            Etiqueta("Tu personalidad financiera es", 1, quieto)
            CifraGigante(t.personalidad.nombre, 2, quieto, AMARILLO)
            Detalle(t.personalidad.descripcion, 3, quieto)
        }
        is TarjetaAnual.Cierre -> {
            Etiqueta("Tu ${t.anio} en LukApp", 0, quieto)
            Entra(1, quieto) {
                Column(
                    Modifier.widthIn(max = 380.dp).fillMaxWidth().clip(RoundedCornerShape(24.dp))
                        .background(Color.White.copy(alpha = 0.1f)).border(1.dp, Color.White.copy(alpha = 0.15f), RoundedCornerShape(24.dp)).padding(24.dp),
                    verticalArrangement = Arrangement.spacedBy(20.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Image(painterResource(R.drawable.luki_bailando), null, Modifier.size(56.dp))
                        Column {
                            Text("SOY", style = LukApp.tipo.de(13, 500, 1.2f, 0.15f), color = Color.White.copy(alpha = 0.6f))
                            Text(t.personalidad.nombre, style = LukApp.tipo.de(22, 900, 1.2f), color = AMARILLO)
                        }
                    }
                    Row { Dato("Entró", formatCop(t.totals.ingresos), VERDE, Modifier.weight(1f)); Dato("Salió", formatCop(t.totals.gastos), ROJO, Modifier.weight(1f)) }
                    Row {
                        Dato("Balance", formatCop(t.totals.balance), Color.White, Modifier.weight(1f))
                        Dato("Categoría top", t.categoriaTop?.let { catalogo.de(it).nombre } ?: "—", Color.White, Modifier.weight(1f))
                    }
                }
            }
            Detalle("¡Gracias por un año más llevando tus cuentas! Nos vemos en ${t.anio + 1}. 🦦", 2, quieto)
        }
    }
}

@Composable
private fun Dato(etiqueta: String, valor: String, color: Color, modifier: Modifier) = Column(modifier) {
    Text(etiqueta, style = LukApp.tipo.de(13, 400), color = Color.White.copy(alpha = 0.6f))
    Text(valor, style = LukApp.tipo.de(17, 700).copy(fontFeatureSettings = CIFRAS_TABULARES), color = color, maxLines = 1, overflow = TextOverflow.Ellipsis)
}

/**
 * Origen: `ResumenAnualWrapped.tsx`. El año como historia al estilo Spotify Wrapped: avanza sola,
 * se pausa dejando el dedo puesto (o con el botón), y un toque en el tercio izquierdo retrocede.
 * Con las animaciones del sistema apagadas no avanza sola ni mueve el fondo.
 */
@Composable
fun PantallaResumenAnual(tarjetas: List<TarjetaAnual>, catalogo: Catalogo, hoy: String, alCerrar: () -> Unit) {
    if (tarjetas.isEmpty()) return
    BackHandler(onBack = alCerrar)
    val quieto = animacionesReducidas()
    val contexto = LocalContext.current
    val alcance = rememberCoroutineScope()
    var indice by rememberSaveable { mutableIntStateOf(0) }
    var pausado by rememberSaveable { mutableStateOf(quieto) }
    var sostenido by remember { mutableStateOf(false) }
    var progreso by remember { mutableFloatStateOf(0f) }
    var preparando by remember { mutableStateOf(false) }
    var anchoPx by remember { mutableIntStateOf(1) }
    val i = indice.coerceIn(0, tarjetas.size - 1)
    val esUltima = i >= tarjetas.size - 1
    val corriendo = !pausado && !sostenido && !esUltima

    fun irA(n: Int) { indice = n.coerceIn(0, tarjetas.size - 1); progreso = 0f }

    // Un solo reloj por tarjeta: guarda cuánto lleva, así pausar y seguir no reinicia la barra.
    LaunchedEffect(corriendo, i) {
        if (!corriendo) return@LaunchedEffect
        var previo = withFrameNanos { it }
        while (progreso < 1f) {
            val ahora = withFrameNanos { it }
            progreso = (progreso + (ahora - previo) / 1_000_000f / DURACION_TARJETA_MS).coerceAtMost(1f)
            previo = ahora
        }
        irA(i + 1)
    }

    Box(Modifier.fillMaxSize().semantics { contentDescription = "Tu año en LukApp" }) {
        AnimatedContent(targetState = fondoDe(tarjetas[i]), transitionSpec = { fadeIn(tween(500)) togetherWith fadeOut(tween(500)) }, label = "fondo") {
            Fondo(it, quieto)
        }
        Column(Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding()) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Row(Modifier.weight(1f).semantics { contentDescription = "Tarjeta ${i + 1} de ${tarjetas.size}" }, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    tarjetas.indices.forEach { n ->
                        val lleno = when { n < i -> 1f; n == i -> if (esUltima) 1f else progreso; else -> 0f }
                        Box(Modifier.weight(1f).height(4.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.25f))) {
                            Box(Modifier.fillMaxHeight().fillMaxWidth(lleno).background(Color.White))
                        }
                    }
                }
                if (!esUltima) BotonRedondo(if (pausado) Lucide.Play else Lucide.Pause, if (pausado) "Seguir" else "Pausar") { pausado = !pausado }
                BotonRedondo(Lucide.X, "Cerrar", alCerrar)
            }
            Box(
                Modifier.weight(1f).fillMaxWidth()
                    .onSizeChanged { anchoPx = maxOf(1, it.width) }
                    .pointerInput(tarjetas.size) {
                        awaitEachGesture {
                            val abajo = awaitFirstDown()
                            sostenido = true
                            val arriba = waitForUpOrCancellation()
                            sostenido = false
                            // Una presión larga solo pausa: no debe además avanzar al soltar.
                            if (arriba != null && arriba.uptimeMillis - abajo.uptimeMillis < 300) {
                                if (abajo.position.x / anchoPx < 0.3f) irA(indice - 1) else irA(indice + 1)
                            }
                        }
                    },
            ) {
                AnimatedContent(
                    targetState = i,
                    transitionSpec = { fadeIn(tween(250, delayMillis = 150)) togetherWith (fadeOut(tween(200)) + scaleOut(tween(200), 0.94f)) },
                    label = "tarjeta",
                ) { n ->
                    Column(
                        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 32.dp, vertical = 24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
                    ) { Contenido(tarjetas[n], catalogo, hoy, quieto) }
                }
            }
            if (esUltima) Row(Modifier.fillMaxWidth().padding(start = 24.dp, end = 24.dp, top = 8.dp, bottom = 24.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(
                    Modifier.weight(1f).clip(RoundedCornerShape(16.dp)).background(Color.White).pulsable(alPulsar = {
                        val cierre = tarjetas.filterIsInstance<TarjetaAnual.Cierre>().firstOrNull()
                        if (cierre != null && !preparando) {
                            preparando = true
                            alcance.launch {
                                val nombreTop = cierre.categoriaTop?.let { catalogo.de(it).nombre }
                                val archivo = withContext(Dispatchers.Default) { runCatching { dibujarImagenCierre(contexto, cierre, nombreTop) }.getOrNull() }
                                preparando = false
                                compartirImagen(contexto, archivo, textoAnualParaCompartir(cierre.anio))
                            }
                        }
                    }).padding(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icono(Lucide.Share2, tamano = 16.dp, grosor = 2.5f, color = Color.Black)
                    Text(if (preparando) "Preparando…" else "Compartir mi año", style = LukApp.tipo.de(17, 600, 1.2f), color = Color.Black)
                }
                Box(
                    Modifier.clip(RoundedCornerShape(16.dp)).background(Color.White.copy(alpha = 0.15f)).pulsable(alPulsar = alCerrar).padding(horizontal = 20.dp, vertical = 16.dp),
                    contentAlignment = Alignment.Center,
                ) { Text("Cerrar", style = LukApp.tipo.de(17, 600, 1.2f), color = Color.White) }
            }
        }
    }
}

@Composable
private fun BotonRedondo(icono: app.lukapp.ui.iconos.IconoLucide, descripcion: String, alPulsar: () -> Unit) = Box(
    Modifier.size(32.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.15f)).semantics { contentDescription = descripcion }.pulsable(alPulsar = alPulsar),
    contentAlignment = Alignment.Center,
) { Icono(icono, tamano = 16.dp, grosor = 2.5f, color = Color.White) }

/**
 * Comparte la imagen como estado y el link de LukApp como texto, que es lo que llega escrito si se
 * manda a un chat. Si la imagen no se pudo armar, al menos sale el texto con el link.
 */
private fun compartirImagen(contexto: Context, archivo: File?, texto: String) {
    val envio = Intent(Intent.ACTION_SEND).apply {
        putExtra(Intent.EXTRA_TEXT, texto)
        if (archivo != null) {
            val uri = androidx.core.content.FileProvider.getUriForFile(contexto, "${contexto.packageName}.archivos", archivo)
            type = "image/jpeg"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        } else {
            type = "text/plain"
        }
    }
    contexto.startActivity(Intent.createChooser(envio, "Compartir mi año").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}

/**
 * Origen: `lib/imagenWrapped.ts`. La última tarjeta dibujada a mano en 1080×1920 (tamaño de
 * estado), guardada en la carpeta de caché que ya comparte el FileProvider.
 */
private fun dibujarImagenCierre(contexto: Context, cierre: TarjetaAnual.Cierre, nombreTop: String?): File {
    val ancho = 1080
    val alto = 1920
    val bmp = android.graphics.Bitmap.createBitmap(ancho, alto, android.graphics.Bitmap.Config.ARGB_8888)
    val lienzo = android.graphics.Canvas(bmp)
    lienzo.drawColor(0xFF0B0B12.toInt())
    val mancha = Paint()
    fun manchar(x: Float, y: Float, r: Float, color: Int) {
        mancha.shader = RadialGradient(x, y, r, color, 0x00000000, Shader.TileMode.CLAMP)
        lienzo.drawRect(0f, 0f, ancho.toFloat(), alto.toFloat(), mancha)
    }
    manchar(150f, 250f, 1100f, 0xF26D28D9.toInt())
    manchar(1000f, 1750f, 1000f, 0xD9DB2777.toInt())

    val texto = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    fun escribir(s: String, x: Float, y: Float, tam: Float, estilo: Int, color: Int, max: Float = ancho - 120f) {
        texto.typeface = Typeface.create(Typeface.DEFAULT, estilo)
        texto.color = color
        texto.textSize = tam
        while (texto.measureText(s) > max && texto.textSize > 20f) texto.textSize -= 4f
        lienzo.drawText(s, x, y, texto)
    }
    val centro = ancho / 2f
    escribir("L U K A P P   W R A P P E D", centro, 190f, 40f, Typeface.BOLD, 0xBFFFFFFF.toInt())
    escribir(cierre.anio.toString(), centro, 380f, 190f, Typeface.BOLD, 0xFFFFFFFF.toInt())

    BitmapFactory.decodeResource(contexto.resources, R.drawable.luki_bailando)?.let {
        lienzo.drawBitmap(it, null, RectF(centro - 210f, 430f, centro + 210f, 850f), Paint(Paint.FILTER_BITMAP_FLAG))
    }

    val x = 90f
    val y = 900f
    val w = ancho - 180f
    val h = 760f
    val caja = RectF(x, y, x + w, y + h)
    lienzo.drawRoundRect(caja, 56f, 56f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x1FFFFFFF })
    lienzo.drawRoundRect(caja, 56f, 56f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x33FFFFFF; style = Paint.Style.STROKE; strokeWidth = 3f })

    escribir("MI PERSONALIDAD FINANCIERA", centro, y + 95f, 38f, Typeface.NORMAL, 0xA6FFFFFF.toInt())
    escribir(cierre.personalidad.nombre, centro, y + 205f, 96f, Typeface.BOLD, AMARILLO.toArgb(), w - 80f)
    val datos = listOf(
        Triple("Entró", formatCop(cierre.totals.ingresos), VERDE.toArgb()),
        Triple("Salió", formatCop(cierre.totals.gastos), ROJO.toArgb()),
        Triple("Balance", formatCop(cierre.totals.balance), 0xFFFFFFFF.toInt()),
        Triple("Categoría top", nombreTop ?: "—", 0xFFFFFFFF.toInt()),
    )
    datos.forEachIndexed { n, (etiqueta, valor, color) ->
        val cx = x + if (n % 2 == 0) w / 4 else 3 * w / 4
        val cy = y + 340f + (n / 2) * 210f
        escribir(etiqueta, cx, cy, 36f, Typeface.NORMAL, 0x99FFFFFF.toInt())
        escribir(valor, cx, cy + 75f, 58f, Typeface.BOLD, color, w / 2 - 50f)
    }
    escribir("Haz el tuyo en lukapp.app", centro, 1790f, 52f, Typeface.BOLD, 0xFFFFFFFF.toInt())

    val carpeta = File(contexto.cacheDir, "compartidos").apply { mkdirs() }
    val archivo = File(carpeta, "lukapp-wrapped-${cierre.anio}.jpg")
    FileOutputStream(archivo).use { bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 92, it) }
    bmp.recycle()
    return archivo
}
