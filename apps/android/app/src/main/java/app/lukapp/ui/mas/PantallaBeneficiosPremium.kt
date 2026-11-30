package app.lukapp.ui.mas

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.StartOffset
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.keyframes
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsBottomHeight
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import app.lukapp.dominio.BeneficioPlan
import app.lukapp.dominio.DestinoBeneficio
import app.lukapp.dominio.GUIA_BENEFICIOS
import app.lukapp.dominio.MedidaUso
import app.lukapp.dominio.PlanBeneficios
import app.lukapp.dominio.administraEnPlay
import app.lukapp.dominio.cuposDelMes
import app.lukapp.dominio.diasDeRegalo
import app.lukapp.dominio.fechaVencimientoRegalo
import app.lukapp.dominio.formatAmountInput
import app.lukapp.dominio.palabraDias
import app.lukapp.dominio.valorEnGrande
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.iconos.Icono
import app.lukapp.ui.iconos.IconoLucide
import app.lukapp.ui.iconos.Lucide

/** El fondo de los momentos Premium: más oscuro que la tarjeta del regalo para que las tarjetas resalten. */
private val FondoPremium = Color(0xFF120527)
private val MoradoClaro = Color(0xFF8A43F5)
private val MoradoHondo = Color(0xFF5B1BC4)

private val ICONOS_BENEFICIO: Map<String, IconoLucide> = mapOf(
    "dictado" to Lucide.Mic,
    "asesor_ia" to Lucide.Bot,
    "extracto" to Lucide.FileText,
    "espacios_compartidos" to Lucide.Share2,
    "integrantes_espacio" to Lucide.UsersRound,
    "insights_ia" to Lucide.Sparkles,
    "pulso_premium" to Lucide.Gauge,
)

/**
 * BeneficiosPremium.tsx (v11.8.0): todo lo que trae Premium, explicado con calma. Se abre
 * desde la celebración del regalo y desde la tarjeta «Tu plan» de Cuenta, con la misma
 * piel morada de la celebración. Arriba, la tarjeta de socio con los días que quedan;
 * para quien es Premium, cuánto lleva este mes de cada cupo.
 *
 * Para quien está en el plan Normal, abajo y siempre a la mano, «Premium mensual» y «Premium
 * anual» con el precio de Google Play: Play exige su facturación para vender dentro de la app y
 * prohíbe mandar a pagar a otro lado, así que aquí no se habla del pago en la web.
 *
 * «Volver» no depende de ningún historial: cierra esta capa y deja a la vista lo que
 * estaba debajo (Cuenta o la app), igual con el botón que con el gesto de atrás.
 */
@Composable
fun PantallaBeneficiosPremium(modelo: ModeloCuenta, alCerrar: () -> Unit, alIrA: (DestinoBeneficio) -> Unit) {
    BackHandler(onBack = alCerrar)
    val reducidas = animacionesReducidas()
    val estado by modelo.beneficios.collectAsState()
    val plan = (estado as? EstadoBeneficios.Listo)?.plan
    val esPremium = plan?.esPremium == true
    val esRegalo = plan?.esRegalo == true
    val beneficios = plan?.activos.orEmpty()
    val cupos = plan?.let(::cuposDelMes).orEmpty()
    val suscritoEnPlay by modelo.suscritoEnPlay.collectAsState()
    val enPlay = administraEnPlay(esPremium, plan?.suscripcion?.origen, suscritoEnPlay)
    // El bloque de abajo cambia de alto (cargando, precios, avisos): el relleno del final lo sigue para no tapar nada.
    var altoBarra by remember { mutableStateOf(0) }
    val densidad = LocalDensity.current
    val desplazamiento = rememberScrollState()
    val conSombra = desplazamiento.value > 8

    Box(
        Modifier.fillMaxSize().background(FondoPremium)
            // Tapa lo de atrás: un toque en un hueco no debe caer en la app de abajo.
            .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {},
    ) {
        FondoAnimado(reducidas)
        Column(Modifier.fillMaxSize()) {
            // Fija arriba: en una página larga uno tiene que poder volver sin subir hasta el principio.
            Row(
                Modifier.fillMaxWidth()
                    .background(if (conSombra) FondoPremium.copy(alpha = 0.85f) else Color.Transparent)
                    .drawBehind {
                        if (conSombra) drawRect(Color.White.copy(alpha = 0.10f), Offset(0f, size.height - 1.dp.toPx()), size.copy(height = 1.dp.toPx()))
                    }
                    .windowInsetsPadding(WindowInsets.statusBars)
                    .padding(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    Modifier.heightIn(min = 44.dp).clip(CircleShape)
                        .background(Color.White.copy(alpha = 0.10f))
                        .border(1.dp, Color.White.copy(alpha = 0.15f), CircleShape)
                        .semantics { contentDescription = "Volver" }
                        .pulsable(alPulsar = alCerrar)
                        .padding(start = 4.dp, end = 16.dp, top = 4.dp, bottom = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(Modifier.size(36.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.15f)), contentAlignment = Alignment.Center) {
                        Icono(Lucide.ArrowLeft, tamano = 18.dp, grosor = 2.5f, color = Color.White)
                    }
                    Text("Volver", style = estilo(14, FontWeight.SemiBold))
                }
                Row(
                    Modifier.clip(CircleShape).background(Color.White.copy(alpha = 0.10f))
                        .border(1.dp, Color.White.copy(alpha = 0.15f), CircleShape)
                        .padding(horizontal = 12.dp, vertical = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Icono(Lucide.Crown, tamano = 14.dp, grosor = 2.4f, color = Lima)
                    Text("LUKAPP PREMIUM", style = estilo(11, FontWeight.Bold, tracking = 0.14f, color = Color.White.copy(alpha = 0.85f)))
                }
            }

            Column(
                Modifier.weight(1f).fillMaxWidth().verticalScroll(desplazamiento),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Column(Modifier.widthIn(max = 860.dp).fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 8.dp)) {
                    Portada(reducidas, esPremium)
                    TarjetaMembresia(plan, estado == EstadoBeneficios.Cargando, reducidas, Modifier.padding(top = 24.dp).align(Alignment.CenterHorizontally))

                    if (cupos.isNotEmpty()) {
                        TituloSeccion("TU MES EN PREMIUM", Modifier.padding(top = 40.dp)) {
                            Text("Se renueva el día 1", style = estilo(13, FontWeight.Medium, color = Color.White.copy(alpha = 0.55f)))
                        }
                        Column(Modifier.padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            cupos.forEachIndexed { indice, medida -> MedidorUso(medida, indice, reducidas) }
                        }
                    }

                    TituloSeccion("LO QUE INCLUYE", Modifier.padding(top = 40.dp)) {
                        if (plan != null) Text(
                            "${beneficios.size} ${if (beneficios.size == 1) "beneficio" else "beneficios"}",
                            style = estilo(13, FontWeight.Medium, color = Color.White.copy(alpha = 0.55f)),
                        )
                    }
                    Column(Modifier.padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        when (estado) {
                            EstadoBeneficios.Cargando -> TarjetasCargando(reducidas)
                            EstadoBeneficios.Error -> ErrorBeneficios(alReintentar = modelo::cargarBeneficios)
                            is EstadoBeneficios.Listo -> beneficios.forEachIndexed { indice, beneficio ->
                                TarjetaBeneficio(beneficio, indice, reducidas, alIrA = if (esPremium) alIrA else null)
                            }
                        }
                    }

                    TituloSeccion("PREGUNTAS RÁPIDAS", Modifier.padding(top = 40.dp))
                    Column(Modifier.padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (esRegalo) Pregunta(
                            "¿Me van a cobrar algo?",
                            "No. Es un regalo del equipo: no pedimos tarjeta y cuando termine no se cobra nada.",
                        )
                        Pregunta(
                            if (esPremium) "¿Qué pasa cuando se termine?" else "¿Y si después vuelvo al plan Normal?",
                            "Tu cuenta sigue en el plan Normal, que es gratis. Tus movimientos, cuentas y metas no se borran: lo que cambia son los cupos.",
                        )
                        Pregunta(
                            "¿Los cupos se renuevan?",
                            "Sí. Los cupos de cada mes —registros por voz, consultas al Asesor y extractos— vuelven a empezar el primer día del mes.",
                        )
                        Pregunta(
                            "¿Dónde veo mi plan?",
                            "En Más → Cuenta, en la tarjeta «Tu plan». Ahí ves hasta cuándo te dura y qué tienes activo.",
                        )
                        if (plan != null && !esPremium) Pregunta(
                            "¿Cómo me paso a Premium?",
                            "Elige «Premium mensual» o «Premium anual» en los botones de abajo y paga con tu cuenta de Google Play. Apenas Google confirme el pago, Premium se activa en esta cuenta. También lo encuentras en Más → Cuenta, en «Tu plan».",
                        )
                        if (enPlay) Pregunta(
                            "¿Cómo cancelo o cambio mi plan?",
                            "Desde Google Play: toca «Administrar suscripción» abajo o en Más → Cuenta. Si cancelas, Premium te dura hasta el final del periodo que ya pagaste.",
                        )
                    }

                    Text(
                        "Hecho con 💜 por el equipo de LukApp",
                        Modifier.fillMaxWidth().padding(top = 40.dp),
                        style = estilo(13, FontWeight.Normal, color = Color.White.copy(alpha = 0.45f)),
                        textAlign = TextAlign.Center,
                    )
                    // Lo bastante alto para que el bloque fijo de abajo no tape la última pregunta.
                    // El alto medido ya incluye la barra de navegación del sistema.
                    if (plan != null) Box(Modifier.height(with(densidad) { altoBarra.toDp() } + 16.dp))
                    else {
                        Box(Modifier.height(40.dp))
                        Box(Modifier.windowInsetsBottomHeight(WindowInsets.navigationBars))
                    }
                }
            }
        }

        // La acción principal queda siempre a la mano, abajo, sobre un degradado que esconde lo que pasa por detrás.
        if (plan != null) BotonPrincipal(
            modelo, esPremium, enPlay, alCerrar,
            Modifier.align(Alignment.BottomCenter).onSizeChanged { altoBarra = it.height },
        )
    }
}

@Composable
private fun BotonPrincipal(modelo: ModeloCuenta, esPremium: Boolean, enPlay: Boolean, alCerrar: () -> Unit, modifier: Modifier) {
    val forma = RoundedCornerShape(16.dp)
    Column(
        modifier.fillMaxWidth()
            .background(Brush.verticalGradient(0f to Color.Transparent, 0.30f to FondoPremium, 1f to FondoPremium))
            .windowInsetsPadding(WindowInsets.navigationBars)
            .padding(start = 16.dp, end = 16.dp, top = 32.dp, bottom = 16.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        // Para quien no es Premium, la compra reemplaza al «Entendido»: «Volver», arriba, sigue cerrando la página.
        OpcionesCompraPremium(
            modelo, esPremium = esPremium, administraEnPlay = enPlay, piel = PielMorada,
            modifier = Modifier.widthIn(max = 420.dp).padding(bottom = if (esPremium) 10.dp else 0.dp),
        )
        if (esPremium) Row(
            Modifier.widthIn(max = 420.dp).fillMaxWidth().heightIn(min = 48.dp)
                .shadow(16.dp, forma, ambientColor = Morado, spotColor = Morado)
                .clip(forma)
                .background(Brush.linearGradient(0f to MoradoClaro, 0.55f to Morado, 1f to MoradoHondo))
                .border(1.dp, Color.White.copy(alpha = 0.15f), forma)
                .pulsable(escala = 0.98f, alPulsar = alCerrar)
                .padding(horizontal = 20.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icono(Lucide.Sparkles, tamano = 18.dp, grosor = 2.4f, color = Color.White)
            Text("¡A disfrutarlo!", style = estilo(16, FontWeight.Bold))
        }
    }
}

private val PielMorada = PielCompra(
    texto = Color.White,
    textoSuave = Color.White.copy(alpha = 0.65f),
    boton = Brush.linearGradient(0f to MoradoClaro, 0.55f to Morado, 1f to MoradoHondo),
    tintaBoton = Color.White,
    borde = Color.White.copy(alpha = 0.15f),
    secundario = Color.White.copy(alpha = 0.10f),
    // Rosa claro y no el rojo de «salió»: un aviso de compra no es plata que se fue, y sobre morado tiene que leerse.
    error = Color(0xFFFFB4C8),
)

/** Las manchas de color y la trama de puntos de la marca; quietas si el sistema pide menos movimiento. */
@Composable
private fun FondoAnimado(reducidas: Boolean) {
    val deriva = if (reducidas) 0f else {
        val bucle = rememberInfiniteTransition(label = "fondo")
        bucle.animateFloat(0f, 1f, infiniteRepeatable(tween(7000, easing = FastOutSlowInEasing), RepeatMode.Reverse), label = "deriva").value
    }
    Box(Modifier.fillMaxSize().drawBehind { manchasDelFondo(deriva) })
}

private fun DrawScope.manchasDelFondo(deriva: Float) {
    fun mancha(color: Color, centro: Offset, radio: Float) =
        drawCircle(Brush.radialGradient(listOf(color, Color.Transparent), center = centro, radius = radio), radio, centro)
    val d = 1.dp.toPx()
    mancha(Morado.copy(alpha = 0.45f), Offset(64 * d + 30 * d * deriva, 64 * d + 20 * d * deriva), 200 * d)
    mancha(Magenta.copy(alpha = 0.25f), Offset(size.width - 48 * d - 24 * d * deriva, 300 * d + 30 * d * deriva), 170 * d)
    mancha(Lima.copy(alpha = 0.10f), Offset(size.width * 0.45f, size.height - 40 * d), 190 * d)
    // La trama de puntos se apaga hacia abajo, como el `mask-image` de la web.
    val paso = 28 * d
    val hasta = size.height * 0.7f
    var y = paso / 2
    while (y < hasta) {
        val alfa = 0.06f * (1f - y / hasta)
        var x = paso / 2
        while (x < size.width) { drawCircle(Color.White.copy(alpha = alfa), d, Offset(x, y)); x += paso }
        y += paso
    }
}

@Composable
private fun Portada(reducidas: Boolean, esPremium: Boolean) {
    val aparicion = remember { Animatable(if (reducidas) 1f else 0f) }
    LaunchedEffect(Unit) { aparicion.animateTo(1f, tween(400, easing = FastOutSlowInEasing)) }
    Column(
        Modifier.fillMaxWidth().graphicsLayer { alpha = aparicion.value; translationY = (1f - aparicion.value) * 12.dp.toPx() },
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Icono(Lucide.Sparkles, tamano = 14.dp, grosor = 2.4f, color = Lima)
            Text(
                if (esPremium) "TU PLAN, AL MÁXIMO" else "LLEVA TUS FINANZAS MÁS LEJOS",
                style = estilo(12, FontWeight.Bold, tracking = 0.16f, color = LavandaClara),
            )
        }
        Text(
            if (esPremium) "Todo lo que trae tu" else "Todo lo que trae",
            Modifier.padding(top = 12.dp).semantics { heading() },
            style = estilo(34, FontWeight.ExtraBold, alto = 1.04f, tracking = -0.04f),
            textAlign = TextAlign.Center,
        )
        // La píldora va aparte: un fondo con giro no cabe dentro de un texto en Compose.
        Text(
            "Premium",
            Modifier.padding(top = 6.dp).rotate(-2f)
                .shadow(10.dp, RoundedCornerShape(12.dp), ambientColor = Lima, spotColor = Lima)
                .background(Lima, RoundedCornerShape(12.dp))
                .padding(horizontal = 10.dp, vertical = 2.dp),
            style = estilo(34, FontWeight.ExtraBold, alto = 1.04f, tracking = -0.04f, color = Noche),
        )
        Text(
            "Más cupo para anotar por voz, hablar con el Asesor e importar extractos, y herramientas que te ayudan a decidir antes de gastar.",
            Modifier.padding(top = 16.dp).widthIn(max = 420.dp),
            style = estilo(15, FontWeight.Normal, alto = 1.6f, color = Color.White.copy(alpha = 0.75f)),
            textAlign = TextAlign.Center,
        )
    }
}

/** La «tarjeta de socio»: dice de un vistazo qué plan tienes y hasta cuándo. */
@Composable
private fun TarjetaMembresia(plan: PlanBeneficios?, cargando: Boolean, reducidas: Boolean, modifier: Modifier) {
    val esPremium = plan?.esPremium == true
    val esRegalo = plan?.esRegalo == true
    val venceEn = plan?.suscripcion?.venceEn
    val diasRestantes = if (esPremium && venceEn != null) remember(venceEn) { diasDeRegalo(java.time.Instant.now(), venceEn) } else null
    // Entra girando de -4° a -2° con un resorte, como una tarjeta que se deja sobre la mesa.
    val entrada = remember { Animatable(if (reducidas) 1f else 0f) }
    LaunchedEffect(Unit) { entrada.animateTo(1f, spring(dampingRatio = 0.67f, stiffness = Spring.StiffnessLow)) }
    val forma = RoundedCornerShape(28.dp)

    Box(
        modifier.widthIn(max = 380.dp).fillMaxWidth()
            .graphicsLayer {
                alpha = entrada.value.coerceIn(0f, 1f)
                translationY = (1f - entrada.value) * 24.dp.toPx()
                rotationZ = if (reducidas) 0f else -4f + 2f * entrada.value
            },
    ) {
        Box(
            Modifier.padding(top = 78.dp).fillMaxWidth()
                .shadow(30.dp, forma, ambientColor = Morado, spotColor = Morado)
                .clip(forma)
                .background(Brush.linearGradient(0f to MoradoClaro, 0.38f to MoradoHondo, 0.72f to Color(0xFF2A0F57), 1f to Noche))
                .border(1.dp, Color.White.copy(alpha = 0.20f), forma)
                .then(if (reducidas) Modifier else Modifier.brilloQueCruza())
                .drawBehind {
                    // Los aros de la esquina, como el relieve de una tarjeta física.
                    val d = 1.dp.toPx()
                    drawCircle(Color.White.copy(alpha = 0.10f), 80 * d, Offset(size.width + 40 * d - 80 * d, size.height + 48 * d - 80 * d), style = Stroke(d))
                    drawCircle(Color.White.copy(alpha = 0.10f), 48 * d, Offset(size.width + 8 * d - 48 * d, size.height + 16 * d - 48 * d), style = Stroke(d))
                }
                .padding(20.dp),
        ) {
            Column {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(32.dp).clip(RoundedCornerShape(12.dp)).background(Lima), contentAlignment = Alignment.Center) {
                            Icono(Lucide.Crown, tamano = 18.dp, grosor = 2.5f, color = Noche)
                        }
                        Text("LukApp Premium", style = estilo(13, FontWeight.Bold, tracking = 0.02f, color = Color.White.copy(alpha = 0.9f)))
                    }
                    if (plan != null) Text(
                        if (esPremium) "ACTIVO" else "PLAN NORMAL",
                        Modifier.clip(CircleShape).background(if (esPremium) Lima else Color.White.copy(alpha = 0.15f)).padding(horizontal = 10.dp, vertical = 4.dp),
                        style = estilo(11, FontWeight.Bold, tracking = 0.10f, color = if (esPremium) Noche else Color.White.copy(alpha = 0.85f)),
                    )
                }
                Column(Modifier.padding(top = 32.dp).heightIn(min = 72.dp)) {
                    when {
                        cargando -> {
                            Box(Modifier.size(96.dp, 36.dp).clip(RoundedCornerShape(8.dp)).background(Color.White.copy(alpha = 0.15f)))
                            Box(Modifier.padding(top = 8.dp).size(176.dp, 16.dp).clip(RoundedCornerShape(4.dp)).background(Color.White.copy(alpha = 0.10f)))
                        }
                        esPremium && diasRestantes != null -> {
                            Row(
                                Modifier.semantics(mergeDescendants = true) {},
                                horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom,
                            ) {
                                Text("$diasRestantes", style = estilo(52, FontWeight.Black, alto = 0.95f, tracking = -0.06f))
                                Text(
                                    "${palabraDias(diasRestantes)}\n${if (diasRestantes == 1) "te queda" else "te quedan"}",
                                    Modifier.padding(bottom = 4.dp),
                                    style = estilo(15, FontWeight.SemiBold, alto = 1.2f, color = Color.White.copy(alpha = 0.8f)),
                                )
                            }
                            Row(Modifier.padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                Icono(if (esRegalo) Lucide.Gift else Lucide.CalendarCheck, tamano = 16.dp, grosor = 2.3f, color = Lima)
                                Text(
                                    buildAnnotatedString {
                                        append(if (esRegalo) "Regalo del equipo · activo hasta el " else "Activo hasta el ")
                                        withStyle(SpanStyle(fontWeight = FontWeight.SemiBold, color = Color.White)) { append(fechaVencimientoRegalo(venceEn!!)) }
                                    },
                                    style = estilo(13, FontWeight.Normal, color = Color.White.copy(alpha = 0.8f)),
                                )
                            }
                        }
                        esPremium -> Text("Todo activo para ti", style = estilo(22, FontWeight.ExtraBold, tracking = -0.03f))
                        plan != null -> {
                            Text("Hoy estás en el plan Normal", style = estilo(22, FontWeight.ExtraBold, alto = 1.2f, tracking = -0.03f))
                            Text(
                                "Gratis para siempre. Premium suma lo que ves abajo.",
                                Modifier.padding(top = 8.dp),
                                style = estilo(13, FontWeight.Normal, color = Color.White.copy(alpha = 0.75f)),
                            )
                        }
                        else -> Text("Descubre lo que trae Premium.", style = estilo(15, FontWeight.Normal, color = Color.White.copy(alpha = 0.75f)))
                    }
                }
            }
        }
        // Luki asoma por encima de la tarjeta, en la esquina derecha.
        LukiSaltando(reducidas, Modifier.align(Alignment.TopEnd).padding(end = 20.dp).height(100.dp))
    }
}

@Composable
private fun brilloAvance(): Float {
    val bucle = rememberInfiniteTransition(label = "brillo")
    return bucle.animateFloat(
        0f, 1f,
        infiniteRepeatable(
            keyframes { durationMillis = 6100; 0f at 0 using FastOutSlowInEasing; 1f at 2600; 1f at 6100 },
            initialStartOffset = StartOffset(600),
        ),
        label = "cruce",
    ).value
}

/** El brillo que cruza la tarjeta cada pocos segundos, como en una tarjeta de verdad. */
private fun Modifier.brilloQueCruza(): Modifier = composed {
    val avance = brilloAvance()
    drawWithContent {
        drawContent()
        val ancho = size.width / 2
        val x = -ancho + avance * (size.width + ancho * 2)
        rotate(12f, Offset(x + ancho / 2, size.height / 2)) {
            drawRect(
                Brush.horizontalGradient(listOf(Color.Transparent, Color.White.copy(alpha = 0.18f), Color.Transparent), startX = x, endX = x + ancho),
                Offset(x, -size.height), size.copy(width = ancho, height = size.height * 3),
            )
        }
    }
}

/**
 * Las tarjetas se revelan al llegar a la pantalla (`whileInView` de la web), una vez.
 * Quien pidió menos movimiento las ve quietas desde el principio.
 */
private class Revelado(val visto: Boolean, val modifier: Modifier)

@Composable
private fun rememberRevelado(reducidas: Boolean, retrasoMs: Int, desplazamiento: Float = 18f): Revelado {
    val alto = with(LocalDensity.current) { LocalConfiguration.current.screenHeightDp.dp.toPx() }
    var visto by remember { mutableStateOf(reducidas) }
    val avance by animateFloatAsState(
        if (visto) 1f else 0f,
        if (reducidas) snap() else tween(400, delayMillis = retrasoMs, easing = FastOutSlowInEasing),
        label = "revelar",
    )
    val modifier = Modifier
        .onGloballyPositioned { if (!visto && it.boundsInWindow().top < alto * 0.92f) visto = true }
        .graphicsLayer { alpha = avance; translationY = (1f - avance) * desplazamiento * density }
    return Revelado(visto, modifier)
}

/** Cuánto llevas de un cupo este mes, con una barra que se llena al aparecer. */
@Composable
private fun MedidorUso(medida: MedidaUso, indice: Int, reducidas: Boolean) {
    val revelado = rememberRevelado(reducidas, 60 * indice, desplazamiento = 12f)
    val llenado by animateFloatAsState(
        if (revelado.visto) medida.proporcion else 0f,
        if (reducidas) snap() else tween(900, delayMillis = 150 + 60 * indice, easing = FastOutSlowInEasing),
        label = "llenado",
    )
    val forma = RoundedCornerShape(22.dp)
    val titulo = medida.beneficio.titulo
    Column(
        revelado.modifier.fillMaxWidth().clip(forma)
            .background(Color.White.copy(alpha = 0.06f))
            .border(1.dp, Color.White.copy(alpha = 0.12f), forma)
            .padding(16.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Icono(ICONOS_BENEFICIO[medida.beneficio.clave] ?: Lucide.Sparkles, tamano = 16.dp, grosor = 2.3f, color = LavandaClara)
            Text(titulo, style = estilo(13, FontWeight.SemiBold, color = Color.White.copy(alpha = 0.7f)))
        }
        Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.Bottom) {
            Text(formatAmountInput(medida.usado), style = estilo(26, FontWeight.ExtraBold, alto = 1.1f, tracking = -0.04f))
            Text(medida.contra, Modifier.padding(bottom = 4.dp), style = estilo(13, FontWeight.Normal, color = Color.White.copy(alpha = 0.55f)))
        }
        val limite = medida.limite
        if (limite != null) {
            Box(
                Modifier.padding(top = 12.dp).fillMaxWidth().height(8.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.10f))
                    .semantics {
                        contentDescription = "$titulo: ${medida.usado} de $limite este mes"
                        progressBarRangeInfo = ProgressBarRangeInfo(minOf(medida.usado, limite).toFloat(), 0f..limite.toFloat())
                    },
            ) {
                Box(
                    Modifier.fillMaxHeight().fillMaxWidth(llenado).clip(CircleShape)
                        .background(Brush.horizontalGradient(listOf(LavandaClara, MoradoClaro))),
                )
            }
        } else {
            Box(
                Modifier.padding(top = 12.dp).fillMaxWidth().height(8.dp).clip(CircleShape)
                    .background(Brush.horizontalGradient(listOf(LavandaClara.copy(alpha = 0.2f), MoradoClaro.copy(alpha = 0.2f)))),
            )
        }
        Text(medida.textoQuedan, Modifier.padding(top = 8.dp), style = estilo(12, FontWeight.Normal, color = Color.White.copy(alpha = 0.55f)))
    }
}

@Composable
private fun TituloSeccion(texto: String, modifier: Modifier = Modifier, extra: @Composable () -> Unit = {}) {
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Bottom) {
        Text(texto, Modifier.semantics { heading() }, style = estilo(13, FontWeight.Bold, tracking = 0.14f, color = LavandaClara))
        extra()
    }
}

@Composable
private fun TarjetasCargando(reducidas: Boolean) {
    val brillo = if (reducidas) 0.7f else {
        val bucle = rememberInfiniteTransition(label = "cargando")
        bucle.animateFloat(0.45f, 1f, infiniteRepeatable(tween(900, easing = LinearEasing), RepeatMode.Reverse), label = "brillo").value
    }
    Column(
        Modifier.semantics(mergeDescendants = true) { contentDescription = "Cargando los beneficios" },
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        repeat(4) {
            Box(
                Modifier.fillMaxWidth().height(190.dp).alpha(brillo).clip(RoundedCornerShape(26.dp))
                    .background(Color.White.copy(alpha = 0.05f))
                    .border(1.dp, Color.White.copy(alpha = 0.10f), RoundedCornerShape(26.dp)),
            )
        }
    }
}

@Composable
private fun ErrorBeneficios(alReintentar: () -> Unit) {
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(26.dp))
            .background(Color.White.copy(alpha = 0.06f))
            .border(1.dp, Color.White.copy(alpha = 0.12f), RoundedCornerShape(26.dp))
            .padding(horizontal = 20.dp, vertical = 28.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text("No pudimos cargar los beneficios.", style = estilo(15, FontWeight.SemiBold), textAlign = TextAlign.Center)
        Text(
            "Revisa tu conexión e inténtalo otra vez.",
            Modifier.padding(top = 4.dp),
            style = estilo(13, FontWeight.Normal, color = Color.White.copy(alpha = 0.65f)),
            textAlign = TextAlign.Center,
        )
        Row(
            Modifier.padding(top = 16.dp).heightIn(min = 40.dp).clip(CircleShape)
                .background(Color.White.copy(alpha = 0.12f))
                .pulsable(alPulsar = alReintentar)
                .padding(horizontal = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icono(Lucide.RefreshCw, tamano = 16.dp, grosor = 2.4f, color = Color.White)
            Text("Reintentar", style = estilo(14, FontWeight.SemiBold))
        }
    }
}

@Composable
private fun TarjetaBeneficio(beneficio: BeneficioPlan, indice: Int, reducidas: Boolean, alIrA: ((DestinoBeneficio) -> Unit)?) {
    val guia = GUIA_BENEFICIOS[beneficio.clave]
    val revelado = rememberRevelado(reducidas, 50 * (indice % 2))
    val forma = RoundedCornerShape(26.dp)

    Column(
        revelado.modifier.fillMaxWidth()
            .shadow(18.dp, forma, ambientColor = Color.Black.copy(alpha = 0.6f), spotColor = Color.Black.copy(alpha = 0.6f))
            .clip(forma)
            .background(FondoPremium)
            .background(Brush.linearGradient(listOf(Color.White.copy(alpha = 0.10f), Color.White.copy(alpha = 0.03f))))
            .border(1.dp, Color.White.copy(alpha = 0.12f), forma)
            .padding(20.dp),
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.Top) {
            Box(
                Modifier.size(48.dp)
                    .shadow(12.dp, RoundedCornerShape(16.dp), ambientColor = Morado, spotColor = Morado)
                    .clip(RoundedCornerShape(16.dp))
                    .background(Brush.linearGradient(listOf(MoradoClaro, Color(0xFF3B1380))))
                    .border(1.dp, Color.White.copy(alpha = 0.15f), RoundedCornerShape(16.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icono(ICONOS_BENEFICIO[beneficio.clave] ?: Lucide.Sparkles, tamano = 22.dp, grosor = 2.3f, color = Lima)
            }
            Column(Modifier.weight(1f)) {
                Text(beneficio.titulo, style = estilo(17, FontWeight.Bold, alto = 1.2f))
                Text(
                    buildAnnotatedString {
                        withStyle(SpanStyle(fontSize = estilo(20, FontWeight.ExtraBold).fontSize, fontWeight = FontWeight.ExtraBold, color = Color.White)) {
                            append(valorEnGrande(beneficio))
                        }
                        if (beneficio.detalle.isNotEmpty()) append("  ${beneficio.detalle}")
                    },
                    Modifier.padding(top = 6.dp),
                    style = estilo(13, FontWeight.Normal, alto = 1.4f, color = Color.White.copy(alpha = 0.6f)),
                )
            }
        }
        if (guia != null) Text(
            guia.explicacion,
            Modifier.padding(top = 14.dp),
            style = estilo(14, FontWeight.Normal, alto = 1.6f, color = Color.White.copy(alpha = 0.75f)),
        )
        if (guia != null && alIrA != null) {
            Row(
                Modifier.padding(top = 16.dp).heightIn(min = 40.dp).clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.10f))
                    .border(1.dp, Color.White.copy(alpha = 0.10f), CircleShape)
                    .pulsable(alPulsar = { alIrA(guia.destino) })
                    .padding(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(guia.accion, style = estilo(13, FontWeight.SemiBold))
                Icono(Lucide.ArrowRight, tamano = 14.dp, grosor = 2.5f, color = Color.White)
            }
        }
    }
}

/** Los `<details>` de la web: una pregunta que se despliega al tocarla. */
@Composable
private fun Pregunta(titulo: String, respuesta: String) {
    var abierta by rememberSaveable(titulo) { mutableStateOf(false) }
    val giro by animateFloatAsState(if (abierta) 180f else 0f, tween(200), label = "giro")
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp))
            .background(Color.White.copy(alpha = if (abierta) 0.08f else 0.05f))
            .border(1.dp, Color.White.copy(alpha = 0.10f), RoundedCornerShape(16.dp))
            .clickable(role = Role.Button, onClickLabel = if (abierta) "Ocultar respuesta" else "Ver respuesta") { abierta = !abierta }
            .padding(horizontal = 16.dp, vertical = 14.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(titulo, Modifier.weight(1f), style = estilo(15, FontWeight.SemiBold))
            Box(Modifier.size(28.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.10f)).rotate(giro), contentAlignment = Alignment.Center) {
                Icono(Lucide.ChevronDown, tamano = 16.dp, grosor = 2.4f, color = Color.White.copy(alpha = 0.75f))
            }
        }
        AnimatedVisibility(abierta, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
            Text(
                respuesta,
                Modifier.padding(top = 8.dp),
                style = estilo(14, FontWeight.Normal, alto = 1.6f, color = Color.White.copy(alpha = 0.72f)),
            )
        }
    }
}
