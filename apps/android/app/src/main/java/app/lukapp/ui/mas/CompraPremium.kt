package app.lukapp.ui.mas

import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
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
    val forma = RoundedCornerShape(14.dp)
    val periodo = if (opcion.plan == PlanPremium.ANUAL) "por año" else "por mes"
    Column(
        modifier.heightIn(min = 64.dp).alpha(if (ocupada) 0.6f else 1f).clip(forma).background(piel.boton).border(1.dp, piel.borde, forma)
            .semantics(mergeDescendants = true) { contentDescription = "${opcion.plan.titulo}, ${opcion.precio} $periodo" }
            .pulsable(escala = 0.98f, habilitado = !ocupada, alPulsar = alPulsar)
            .padding(horizontal = 10.dp, vertical = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Text(opcion.plan.titulo, style = estilo(13, FontWeight.SemiBold, color = piel.tintaBoton.copy(alpha = 0.85f)), textAlign = TextAlign.Center)
        Row(Modifier.padding(top = 2.dp), verticalAlignment = Alignment.Bottom) {
            Text(opcion.precio, style = estilo(17, FontWeight.Bold, color = piel.tintaBoton))
            Text(opcion.plan.sufijo, Modifier.padding(start = 2.dp, bottom = 1.dp), style = estilo(12, FontWeight.Medium, color = piel.tintaBoton.copy(alpha = 0.8f)))
        }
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
