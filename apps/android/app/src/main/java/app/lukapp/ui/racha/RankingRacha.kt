package app.lukapp.ui.racha

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import app.lukapp.datos.ClienteRacha
import app.lukapp.dominio.AlcanceRanking
import app.lukapp.dominio.FilaRanking
import app.lukapp.dominio.FilaRetoEspacio
import app.lukapp.dominio.RankingRacha
import app.lukapp.dominio.RetoEspacio
import app.lukapp.dominio.ligaDeRacha
import app.lukapp.dominio.mensajeRival
import app.lukapp.ui.comun.Emoji
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.iconos.Icono
import app.lukapp.ui.iconos.Lucide
import app.lukapp.ui.inicio.CIFRAS_TABULARES
import app.lukapp.ui.tema.LukApp
import app.lukapp.ui.tema.Medidas
import kotlinx.coroutines.launch

private val MEDALLA = mapOf(1 to "🥇", 2 to "🥈", 3 to "🥉")

private enum class Carga { CARGANDO, LISTO, ERROR }

/** RankingRacha.tsx: el ranking global, el de la semana y el reto con los amigos de tus espacios. */
@Composable
internal fun RankingRachaVista(cliente: ClienteRacha) {
    val c = LukApp.colores
    var alcance by rememberSaveable { mutableStateOf(AlcanceRanking.GLOBAL) }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            AlcanceRanking.entries.forEach { a ->
                val activo = a == alcance
                Text(
                    a.etiqueta,
                    Modifier.weight(1f)
                        .clip(CircleShape)
                        .border(1.dp, if (activo) c.warn.copy(alpha = 0.4f) else c.line, CircleShape)
                        .background(if (activo) c.warnBg else androidx.compose.ui.graphics.Color.Transparent)
                        .semantics { selected = activo }
                        .pulsable(rol = Role.Tab) { alcance = a }
                        .padding(vertical = 6.dp),
                    style = LukApp.tipo.de(13, 700, 1.3f), color = if (activo) c.warnInk else c.inkSoft, textAlign = TextAlign.Center,
                )
            }
        }
        // Cada pestaña arranca de cero: el ranking de la semana no hereda la lista del global.
        key(alcance) { if (alcance == AlcanceRanking.AMIGOS) ListaAmigos(cliente) else ListaGeneral(cliente, alcance) }
    }
}

@Composable
private fun Posicion(n: Int) {
    val c = LukApp.colores
    Text(
        MEDALLA[n] ?: "#$n", Modifier.width(32.dp),
        style = LukApp.tipo.de(15, 700, 1.3f).copy(fontFeatureSettings = CIFRAS_TABULARES), color = c.inkSoft, textAlign = TextAlign.Center,
    )
}

@Composable
private fun FilaBase(soyYo: Boolean, contenido: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit) {
    val c = LukApp.colores
    Row(
        Modifier.fillMaxWidth().clip(Medidas.formaCard)
            .background(if (soyYo) c.soft else c.bg)
            .border(1.dp, if (soyYo) c.accent.copy(alpha = 0.4f) else c.line.copy(alpha = 0.5f), Medidas.formaCard)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically, content = contenido,
    )
}

@Composable
private fun Fila(fila: FilaRanking, semana: Boolean) {
    val c = LukApp.colores
    val liga = ligaDeRacha(fila.rachaActual)
    FilaBase(fila.soyYo) {
        Posicion(fila.posicion)
        Column(Modifier.weight(1f)) {
            Text(if (fila.soyYo) "${fila.apodo} (tú)" else fila.apodo, style = LukApp.tipo.de(15, 700, 1.3f), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(
                (liga?.let { "${it.emoji} ${it.nombre}" } ?: "Sin liga") + if (semana) " · racha ${fila.rachaActual}" else " · récord ${fila.rachaMaxima}",
                style = LukApp.tipo.de(13, 400, 1.3f), color = c.inkSoft,
            )
        }
        Text(
            if (semana) "📅 ${fila.diasSemana ?: 0}/7" else "🔥 ${fila.rachaActual}",
            style = LukApp.tipo.de(17, 700, 1.2f).copy(fontFeatureSettings = CIFRAS_TABULARES), color = c.warnInk,
        )
    }
}

@Composable
private fun FilaAmigo(fila: FilaRetoEspacio) {
    val c = LukApp.colores
    FilaBase(fila.soyYo) {
        Posicion(fila.posicion)
        Emoji(fila.emoji, 20)
        Column(Modifier.weight(1f)) {
            Text(if (fila.soyYo) "Tú" else fila.nombre, style = LukApp.tipo.de(15, 700, 1.3f), color = c.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text("Esta semana ${fila.diasSemana}/7 · récord ${fila.rachaMaxima}", style = LukApp.tipo.de(13, 400, 1.3f), color = c.inkSoft)
        }
        Text("🔥 ${fila.rachaActual}", style = LukApp.tipo.de(17, 700, 1.2f).copy(fontFeatureSettings = CIFRAS_TABULARES), color = c.warnInk)
    }
}

@Composable
private fun Nota(texto: String, relleno: Int = 16) {
    val c = LukApp.colores
    Text(texto, Modifier.fillMaxWidth().clip(Medidas.formaCard).background(c.soft).padding(relleno.dp), style = LukApp.tipo.de(13, 400, 1.4f), color = c.inkSoft)
}

@Composable
private fun Cargando(texto: String) {
    Text(texto, Modifier.fillMaxWidth().padding(vertical = 24.dp), style = LukApp.tipo.de(13, 400, 1.3f), color = LukApp.colores.inkSoft, textAlign = TextAlign.Center)
}

@Composable
private fun Reintentar(alPulsar: () -> Unit) {
    val c = LukApp.colores
    Column(Modifier.fillMaxWidth().padding(vertical = 24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("No pudimos cargarlo.", style = LukApp.tipo.de(13, 400, 1.3f), color = c.inkSoft)
        Row(
            Modifier.clip(CircleShape).background(c.soft).pulsable(alPulsar = alPulsar).padding(horizontal = 16.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically,
        ) {
            Icono(Lucide.RefreshCw, tamano = 14.dp, grosor = 2.2f, color = c.ink)
            Text("Reintentar", style = LukApp.tipo.de(13, 700, 1.3f), color = c.ink)
        }
    }
}

@Composable
private fun ListaGeneral(cliente: ClienteRacha, alcance: AlcanceRanking) {
    val c = LukApp.colores
    val semana = alcance == AlcanceRanking.SEMANA
    val ambito = rememberCoroutineScope()
    var estado by remember { mutableStateOf(Carga.CARGANDO) }
    var ranking by remember { mutableStateOf<RankingRacha?>(null) }
    var guardando by remember { mutableStateOf(false) }
    suspend fun cargar() {
        estado = Carga.CARGANDO
        estado = runCatching { cliente.ranking(alcance) }.fold({ ranking = it; Carga.LISTO }, { Carga.ERROR })
    }
    LaunchedEffect(alcance) { cargar() }

    val actual = ranking
    if (estado == Carga.CARGANDO && actual == null) return Cargando("Cargando el ranking…")
    if (estado == Carga.ERROR && actual == null) return Reintentar { ambito.launch { cargar() } }

    val visibles = actual?.filas.orEmpty().filter { it.visible }
    val yo = actual?.yo
    val rival = actual?.let(::mensajeRival)
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (!semana && rival != null) {
            Text(
                rival,
                Modifier.fillMaxWidth().clip(Medidas.formaCard).background(c.warnBg).border(1.dp, c.warn.copy(alpha = 0.3f), Medidas.formaCard).padding(12.dp),
                style = LukApp.tipo.de(13, 600, 1.4f), color = c.warnInk,
            )
        }
        val total = actual?.totalParticipantes ?: 0
        Text(
            if (semana) "Gana quien más días anote de lunes a domingo. Se reinicia cada lunes, así que todos arrancan de cero. 🏁"
            else "$total ${if (total == 1) "persona con" else "personas con"} racha activa en LukApp",
            style = LukApp.tipo.de(13, 400, 1.4f), color = c.inkSoft,
        )
        if (visibles.isEmpty()) {
            Nota(if (semana) "Nadie ha anotado esta semana todavía. ¡Sé el primero! 🌱" else "Todavía nadie tiene racha activa. Anota un movimiento hoy y arranca de primero. 🌱")
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) { visibles.forEach { Fila(it, semana) } }
        }
        if (yo != null && visibles.none { it.soyYo }) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(if (yo.visible) "Tu posición" else "Tu posición (solo tú la ves)", style = LukApp.tipo.de(13, 600, 1.3f), color = c.inkSoft)
                Fila(yo, semana)
            }
        }
        if (yo == null && estado == Carga.LISTO) {
            Nota("Aún no estás en el ranking: anota un movimiento ${if (semana) "esta semana" else "hoy"} para entrar. 🔥", relleno = 12)
        }
        if (yo != null) {
            Row(
                Modifier.fillMaxWidth().padding(top = 4.dp)
                    .pulsable(habilitado = !guardando) {
                        guardando = true
                        ambito.launch { if (cliente.fijarVisibilidad(!yo.visible)) cargar(); guardando = false }
                    }
                    .alpha(if (guardando) 0.5f else 1f),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically,
            ) {
                Icono(if (yo.visible) Lucide.EyeOff else Lucide.Eye, tamano = 14.dp, grosor = 2.2f, color = c.inkSoft)
                Text(
                    if (yo.visible) "Ocultarme del ranking" else "Volver a aparecer en el ranking",
                    style = LukApp.tipo.de(13, 600, 1.3f).copy(textDecoration = TextDecoration.Underline), color = c.inkSoft,
                )
            }
        }
        Text("Solo se muestra tu apodo y tus días, nunca tu correo ni tus montos.", style = LukApp.tipo.de(12, 400, 1.35f), color = c.inkFaint)
    }
}

@Composable
private fun ListaAmigos(cliente: ClienteRacha) {
    val c = LukApp.colores
    val ambito = rememberCoroutineScope()
    var estado by remember { mutableStateOf(Carga.CARGANDO) }
    var retos by remember { mutableStateOf<List<RetoEspacio>>(emptyList()) }
    suspend fun cargar() {
        estado = Carga.CARGANDO
        estado = runCatching { cliente.retosEspacios() }.fold({ retos = it; Carga.LISTO }, { Carga.ERROR })
    }
    LaunchedEffect(Unit) { cargar() }

    if (estado == Carga.CARGANDO && retos.isEmpty()) return Cargando("Cargando tus retos…")
    if (estado == Carga.ERROR && retos.isEmpty()) return Reintentar { ambito.launch { cargar() } }
    if (retos.isEmpty()) {
        return Nota(
            "Aquí compites solo con tus amigos. Crea un espacio compartido (con tu pareja, tu parche o tu familia), " +
                "invítalos con el enlace y verán quién lleva más días seguidos. 🤝",
        )
    }
    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
        retos.forEach { reto ->
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("${reto.icono} ${reto.nombre}".trim(), style = LukApp.tipo.de(14, 700, 1.3f), color = c.ink)
                if (reto.filas.size <= 1) {
                    Text("Invita a alguien a este espacio para empezar el reto.", style = LukApp.tipo.de(13, 400, 1.3f), color = c.inkSoft)
                } else {
                    reto.filas.forEach { FilaAmigo(it) }
                }
            }
        }
    }
}
