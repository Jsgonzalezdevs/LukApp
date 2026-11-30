package app.lukapp.ui.racha

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import app.lukapp.dominio.CLAVE_HITOS_CELEBRADOS
import app.lukapp.dominio.HITOS_RACHA
import app.lukapp.dominio.hitoPorCelebrar
import app.lukapp.ui.ModeloApp
import app.lukapp.ui.VistaInicio

/**
 * Lo que la racha pone encima de las secciones: la hoja (abierta desde Inicio, Dinero o la celebración) y
 * la tarjeta de hito. `libre` dice si no hay guía, bienvenida ni otro panel encima: la celebración espera su turno.
 */
@Composable
fun CapaRacha(modelo: ModeloApp, vista: VistaInicio, libre: Boolean) {
    val contexto = LocalContext.current
    val abierta by modelo.rachaAbierta.collectAsState()
    val servidor by modelo.racha.estado.collectAsState()
    var hitoCelebrado by rememberSaveable { mutableStateOf<Int?>(null) }

    // Se enseña una vez por hito y se recuerda en este teléfono, como el localStorage de la web. Si la
    // persona ya iba lejos, celebra el más alto y da por vistos los anteriores.
    LaunchedEffect(vista.racha.rachaActual) {
        val racha = vista.racha.rachaActual
        if (racha <= 0) return@LaunchedEffect
        val prefs = contexto.getSharedPreferences("racha", Context.MODE_PRIVATE)
        val vistos = prefs.getStringSet(CLAVE_HITOS_CELEBRADOS, emptySet()).orEmpty().mapNotNull { it.toIntOrNull() }.toSet()
        val (celebrar, marcar) = hitoPorCelebrar(racha, HITOS_RACHA.map { it.dias }, vistos)
        if (celebrar == null) return@LaunchedEffect
        prefs.edit().putStringSet(CLAVE_HITOS_CELEBRADOS, (vistos + marcar).map { it.toString() }.toSet()).apply()
        hitoCelebrado = celebrar
    }

    val hito = hitoCelebrado?.let { d -> HITOS_RACHA.firstOrNull { it.dias == d } }
    if (hito != null && libre && !abierta) {
        CelebracionHito(
            hito,
            diasPremium = servidor.premios.firstOrNull { it.hito == hito.dias && it.alcanzado && !it.reclamado }?.diasPremium,
            alVerPremio = { hitoCelebrado = null; modelo.rachaAbierta.value = true },
            alCerrar = { hitoCelebrado = null },
        )
    }

    if (abierta) {
        HojaRacha(
            vista.racha, vista.hoy, modelo.racha,
            RecordatorioHoja(vista.ajustes.recordatorioActivo, vista.ajustes.recordatorioHora, modelo::recordatorioActivo, modelo::recordatorioHora),
            alCerrar = { modelo.rachaAbierta.value = false },
        )
    }
}
