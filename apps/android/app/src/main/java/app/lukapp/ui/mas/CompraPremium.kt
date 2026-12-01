package app.lukapp.ui.mas

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.lukapp.dominio.CatalogoPremium
import app.lukapp.dominio.EstadoCompra
import app.lukapp.dominio.OpcionPremium
import app.lukapp.dominio.PlanPremium
import app.lukapp.dominio.TEXTO_COMPRA_NO_DISPONIBLE
import app.lukapp.dominio.TEXTO_PAGO_PENDIENTE
import app.lukapp.dominio.TEXTO_RENOVACION
import app.lukapp.dominio.TEXTO_YA_ERES_PREMIUM
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.iconos.Icono
import app.lukapp.ui.iconos.Lucide

/**
 * Los colores del bloque de compra: en Cuenta sigue el tema de la app; en Beneficios, la piel morada.
 * El botón de compra nunca es verde ni rojo: en LukApp esos colores dicen «entró» y «salió».
 */
data class PielCompra(
    val texto: Color,
    val textoSuave: Color,
    val boton: Brush,
    val tintaBoton: Color,
    val borde: Color,
    val secundario: Color,
    val error: Color,
    /** Sin esto los dos planes se pintan igual (Beneficios); con esto el anual se destaca y el mensual queda en segundo plano. */
    val realce: RealcePlanes? = null,
)

/** Cómo se distinguen los planes en Cuenta: el mensual es una superficie discreta y el anual lleva el color de acento. */
data class RealcePlanes(
    val fondoSecundario: Color,
    val bordeSecundario: Color,
    val textoSecundario: Color,
    val fondoInsignia: Color,
    val tintaInsignia: Color,
    val bordeInsignia: Color,
)

/**
 * Pasarse a Premium con Google Play, o administrar la suscripción para quien ya la paga allá.
 * Los precios son siempre los que manda Google (`formattedPrice`), en la moneda de la persona:
 * escribirlos a mano los dejaría mal en cuanto cambien en Play Console.
 */
@Composable
fun OpcionesCompraPremium(
    modelo: ModeloCuenta, esPremium: Boolean, administraEnPlay: Boolean, piel: PielCompra, modifier: Modifier = Modifier,
) {
    val compra by modelo.compra.collectAsState()
    val catalogo by modelo.catalogoPremium.collectAsState()
    val actividad = LocalActivity.current
    val contexto = LocalContext.current
    LaunchedEffect(esPremium) { if (!esPremium) modelo.prepararCompra() }

    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AvisoCompra(compra, piel)
        if (esPremium) {
            if (administraEnPlay) Row(
                Modifier.fillMaxWidth().heightIn(min = 44.dp).clip(RoundedCornerShape(12.dp)).background(piel.secundario)
                    .semantics { contentDescription = "Administrar suscripción en Google Play" }
                    .pulsable(escala = 0.98f, alPulsar = { modelo.administrarSuscripcion(contexto) })
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icono(Lucide.ExternalLink, tamano = 16.dp, grosor = 2.4f, color = piel.texto)
                Text("Administrar suscripción", style = estilo(14, FontWeight.SemiBold, color = piel.texto))
            }
            return@Column
        }
        when (val c = catalogo) {
            CatalogoPremium.Cargando -> Row(
                Modifier.fillMaxWidth().heightIn(min = 56.dp).semantics(mergeDescendants = true) {},
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                app.lukapp.ui.acceso.Girando(Lucide.Loader2, 16.dp, piel.textoSuave)
                Text("Consultando precios en Google Play…", style = estilo(13, FontWeight.Medium, color = piel.textoSuave))
            }
            CatalogoPremium.NoDisponible -> Text(
                TEXTO_COMPRA_NO_DISPONIBLE, Modifier.fillMaxWidth(),
                style = estilo(13, FontWeight.Normal, alto = 1.5f, color = piel.textoSuave), textAlign = TextAlign.Center,
            )
            is CatalogoPremium.Listo -> {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    c.opciones.forEach { opcion ->
                        BotonPlan(opcion, compra.ocupada, piel, Modifier.weight(1f)) { actividad?.let { modelo.comprarPremium(it, opcion) } }
                    }
                }
                Text(
                    TEXTO_RENOVACION, Modifier.fillMaxWidth(),
                    style = estilo(12, FontWeight.Normal, alto = 1.5f, color = piel.textoSuave), textAlign = TextAlign.Center,
                )
            }
        }
    }
}

@Composable
private fun BotonPlan(opcion: OpcionPremium, ocupada: Boolean, piel: PielCompra, modifier: Modifier, alPulsar: () -> Unit) {
    val forma = RoundedCornerShape(18.dp)
    val periodo = if (opcion.plan == PlanPremium.ANUAL) "por año" else "por mes"
    val realce = piel.realce
    val destacado = realce == null || opcion.plan == PlanPremium.ANUAL
    val tinta = if (destacado) piel.tintaBoton else realce!!.textoSecundario
    val tintaSuave = tinta.copy(alpha = 0.85f)
    // La insignia cabalga sobre el borde de arriba; los dos planes reservan ese hueco para quedar alineados.
    Box(modifier.padding(top = if (realce != null) 10.dp else 0.dp)) {
        Column(
            Modifier.fillMaxWidth().heightIn(min = if (realce != null) 96.dp else 64.dp).alpha(if (ocupada) 0.6f else 1f).clip(forma)
                .then(if (destacado) Modifier.background(piel.boton) else Modifier.background(realce!!.fondoSecundario))
                .border(1.dp, if (destacado) piel.borde else realce!!.bordeSecundario, forma)
                .semantics(mergeDescendants = true) { contentDescription = "${opcion.plan.titulo}, ${opcion.precio} $periodo" }
                .pulsable(escala = 0.98f, habilitado = !ocupada, alPulsar = alPulsar)
                .padding(horizontal = if (realce != null) 16.dp else 10.dp, vertical = if (realce != null) 16.dp else 10.dp),
            horizontalAlignment = if (realce != null) Alignment.Start else Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Text(opcion.plan.titulo, style = estilo(13, FontWeight.Medium, color = tintaSuave), textAlign = if (realce != null) TextAlign.Start else TextAlign.Center)
            Row(Modifier.padding(top = 4.dp), verticalAlignment = Alignment.Bottom) {
                Text(opcion.precio, style = estilo(if (realce != null) 20 else 17, FontWeight.Bold, tracking = -0.01f, color = tinta))
                Text(opcion.plan.sufijo, Modifier.padding(start = 2.dp, bottom = 2.dp), style = estilo(12, FontWeight.Medium, color = tintaSuave))
            }
        }
        if (realce != null && opcion.plan == PlanPremium.ANUAL) Text(
            "Recomendado", Modifier.align(Alignment.TopCenter).offset(y = (-10).dp).clip(CircleShape).background(realce.fondoInsignia)
                .border(1.dp, realce.bordeInsignia, CircleShape).padding(horizontal = 10.dp, vertical = 3.dp),
            style = estilo(11, FontWeight.SemiBold, tracking = 0.01f, color = realce.tintaInsignia),
        )
    }
}

/** Lo que pasa con la compra en curso, dicho en una línea; se anuncia solo para quien usa lector de pantalla. */
@Composable
private fun AvisoCompra(compra: EstadoCompra, piel: PielCompra) {
    val (texto, color) = when (compra) {
        EstadoCompra.Verificando -> "Confirmando tu compra con Google Play…" to piel.textoSuave
        EstadoCompra.Activa -> TEXTO_YA_ERES_PREMIUM to piel.texto
        EstadoCompra.Pendiente -> TEXTO_PAGO_PENDIENTE to piel.texto
        is EstadoCompra.Error -> compra.mensaje to piel.error
        EstadoCompra.Libre, EstadoCompra.Pagando -> return
    }
    Text(
        texto, Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        style = estilo(if (compra == EstadoCompra.Activa) 16 else 13, if (compra == EstadoCompra.Activa) FontWeight.Bold else FontWeight.SemiBold, alto = 1.45f, color = color),
        textAlign = TextAlign.Center,
    )
}
