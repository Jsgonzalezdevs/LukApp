package app.lukapp.ui.inicio

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import app.lukapp.dominio.NOMBRE_MAXIMO
import app.lukapp.dominio.validarNombre
import app.lukapp.dominio.validarTelefono
import app.lukapp.ui.calendario.CampoTexto
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.iconos.Icono
import app.lukapp.ui.iconos.Lucide
import app.lukapp.ui.tema.LukApp
import app.lukapp.ui.tema.Medidas
import kotlinx.coroutines.launch

private val SOBRE_CUENTAS = listOf(
    "💵" to "Ya tienes una cuenta lista: Efectivo.",
    "👛" to "Crea las demás cuando quieras, en Dinero → Agregar cuenta.",
    "🔒" to "Una cuenta es solo un nombre que tú le pones. Nunca pedimos claves ni números de cuenta.",
)

/**
 * Onboarding.tsx: la bienvenida pide nombre (ya escrito si viene de Google) y celular, y explica las cuentas. No
 * pregunta nada sobre la plata: para quien apenas llega, eso da desconfianza. Sin la animación de tecleo del título.
 */
@Composable
fun PantallaBienvenida(nombreInicial: String, alTerminar: suspend (nombre: String, telefono: String) -> Boolean) {
    val c = LukApp.colores
    // Sin salida con «atrás»: la bienvenida se cierra solo terminándola.
    BackHandler {}
    val ambito = rememberCoroutineScope()
    var paso by rememberSaveable { mutableStateOf(0) }
    // null = no ha tocado el campo: el nombre de Google puede llegar después y no debe pisar lo escrito.
    var nombreEscrito by rememberSaveable { mutableStateOf<String?>(null) }
    var telefono by rememberSaveable { mutableStateOf("") }
    var guardando by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }

    val nombre = nombreEscrito ?: nombreInicial
    val primerNombre = nombre.trim().split(Regex("\\s+")).first()
    val titulo = when (paso) { 0 -> "¿Cómo te llamas?"; 1 -> "¿Cuál es tu celular?"; else -> if (primerNombre.isNotEmpty()) "Listo, $primerNombre." else "Todo listo." }
    val ayuda = when (paso) {
        0 -> if (nombreInicial.isNotEmpty() && nombreEscrito == null) "¿Está bien así? Cámbialo si quieres." else "Tu nombre y apellido."
        1 -> "Para ayudarte si algo pasa con tu cuenta. No lo compartimos ni lo ven los demás."
        else -> "Así funcionan las cuentas en LukApp:"
    }
    val ultimo = paso == 2
    val boton = if (ultimo) "Entrar a LukApp" else "Continuar"

    fun continuar() {
        val nombreValido = validarNombre(nombre)
        if (nombreValido.valor == null) { paso = 0; error = nombreValido.error; return }
        if (paso == 0) { error = null; paso = 1; return }
        val telefonoValido = validarTelefono(telefono)
        if (telefonoValido.valor == null) { paso = 1; error = telefonoValido.error; return }
        error = null
        if (paso == 1) { paso = 2; return }
        guardando = true
        ambito.launch {
            val ok = runCatching { alTerminar(nombreValido.valor, telefonoValido.valor) }.getOrDefault(false)
            if (!ok) { error = "No se pudo guardar. Tus datos siguen aquí para que puedas intentarlo de nuevo."; guardando = false }
        }
    }

    Box(Modifier.fillMaxSize().background(c.scrim).statusBarsPadding().navigationBarsPadding(), contentAlignment = Alignment.BottomCenter) {
        Column(
            Modifier.fillMaxWidth().clip(Medidas.formaHoja).background(c.card).verticalScroll(rememberScrollState()).padding(24.dp)
                .semantics { contentDescription = "Bienvenida" },
        ) {
            Row(Modifier.semantics { contentDescription = "Paso ${paso + 1} de 3" }, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                (0..2).forEach { i -> Box(Modifier.weight(1f).height(4.dp).clip(CircleShape).background(if (i <= paso) c.ink else c.line)) }
            }
            Text(titulo, Modifier.padding(top = 24.dp), style = LukApp.tipo.tituloXl, color = c.ink)
            Text(ayuda, Modifier.padding(top = 8.dp), style = LukApp.tipo.de(15, 400, 1.6f), color = c.inkSoft)

            Column(Modifier.padding(top = 20.dp)) {
                when (paso) {
                    0 -> CampoTexto(nombre, { nombreEscrito = it.take(NOMBRE_MAXIMO); error = null }, "Ej: Ana Pérez", "Tu nombre")
                    1 -> {
                        CampoTexto(telefono, { telefono = it.take(24); error = null }, "300 123 4567", "Tu celular", telefono = true)
                        Text(
                            "¿Es de otro país? Empieza con + y el indicativo. Al continuar aceptas nuestra política de datos: lukapp.app/legal",
                            Modifier.padding(top = 12.dp), style = LukApp.tipo.de(13, 400, 1.6f), color = c.inkFaint,
                        )
                    }
                    else -> Column(
                        Modifier.fillMaxWidth().clip(Medidas.formaCard).background(c.soft).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        SOBRE_CUENTAS.forEach { (emoji, texto) ->
                            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                Text(emoji, style = LukApp.tipo.de(15, 400, 1.6f), color = c.ink)
                                Text(texto, style = LukApp.tipo.de(15, 400, 1.6f), color = c.inkSoft)
                            }
                        }
                    }
                }
            }
            error?.let { Text(it, Modifier.padding(top = 12.dp), style = LukApp.tipo.de(14, 400, 1.4f), color = c.salio) }

            Row(
                Modifier.padding(top = 24.dp).fillMaxWidth().alpha(if (guardando) 0.45f else 1f).clip(Medidas.formaControl).background(c.accent)
                    .semantics { contentDescription = boton }.pulsable(habilitado = !guardando, alPulsar = { continuar() }).padding(horizontal = 20.dp, vertical = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically,
            ) {
                if (ultimo) Icono(Lucide.Check, tamano = 20.dp, grosor = 2.5f, color = c.onAccent)
                Text(if (guardando) "Guardando…" else boton, style = LukApp.tipo.de(17, 600, 1.3f), color = c.onAccent)
                if (!ultimo) Icono(Lucide.ArrowRight, tamano = 16.dp, grosor = 2.5f, color = c.onAccent.copy(alpha = 0.6f))
            }
            if (paso > 0) Text(
                "Volver", Modifier.padding(top = 4.dp).fillMaxWidth().semantics { contentDescription = "Volver" }
                    .pulsable(habilitado = !guardando, escala = 1f, alPulsar = { error = null; paso -= 1 }).padding(vertical = 12.dp),
                style = LukApp.tipo.de(15, 400, 1.3f), color = c.inkFaint, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            )
        }
    }
}
