package app.lukapp.ui.acceso

import android.content.ClipboardManager
import android.content.Context
import android.os.SystemClock
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import app.lukapp.dominio.LARGO_CODIGO_CORREO
import app.lukapp.dominio.limpiarCodigoCorreo
import app.lukapp.dominio.relojReenvio
import app.lukapp.dominio.segundosParaReenviar
import app.lukapp.ui.comun.pulsable
import app.lukapp.ui.tema.LukApp
import app.lukapp.ui.tema.Medidas
import kotlinx.coroutines.delay

/** VerificarCorreo.tsx: el código de 6 dígitos que llega al correo. Al acertar se abre la sesión y la app entra sola. */
@Composable
internal fun VerificarCorreo(modelo: ModeloAcceso, e: EstadoAcceso) {
    val c = LukApp.colores
    val contexto = LocalContext.current
    val foco = remember { FocusRequester() }
    val libre = e.faseCodigo == FaseCodigo.ESCRIBIENDO

    var ahora by remember { mutableLongStateOf(SystemClock.elapsedRealtime()) }
    LaunchedEffect(e.reenvioEn) {
        // Contra el reloj del teléfono y no restando: quien sale a mirar el correo vuelve con la cuenta al día.
        do { ahora = SystemClock.elapsedRealtime(); delay(500) } while (ahora < e.reenvioEn)
    }
    LaunchedEffect(libre) { if (libre) runCatching { foco.requestFocus() } }

    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Text("Revisa tu correo", style = LukApp.tipo.de(20, 700, 1.2f), color = c.ink)
        Text(
            buildAnnotatedString {
                append("Escribe el código de $LARGO_CODIGO_CORREO dígitos que te mandamos a ")
                withStyle(SpanStyle(color = c.ink, fontWeight = FontWeight.Bold)) { append(e.identidad.trim()) }
                append(". Si no lo ves, mira en spam.")
            },
            Modifier.padding(top = 8.dp),
            style = LukApp.tipo.de(15, 400, 1.625f), color = c.inkSoft, textAlign = TextAlign.Center,
        )

        Casillas(e.codigo, e.faseCodigo, foco, modelo::codigo, Modifier.padding(top = 24.dp))

        val aviso = if (e.faseCodigo == FaseCodigo.COMPROBANDO) "Comprobando…" else e.avisoCodigo.orEmpty()
        Box(Modifier.padding(top = 12.dp).heightIn(min = 20.dp).semantics { liveRegion = LiveRegionMode.Polite }) {
            Text(
                aviso, style = LukApp.tipo.de(13, 500, 1.4f), textAlign = TextAlign.Center,
                color = if (e.avisoCodigoEsError && e.faseCodigo != FaseCodigo.COMPROBANDO) c.salio else c.inkFaint,
            )
        }

        Row(
            Modifier.padding(top = 12.dp).fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                "Pegar código",
                Modifier.pulsable(habilitado = libre) { modelo.codigo(textoCopiado(contexto)) }.padding(vertical = 10.dp),
                style = LukApp.tipo.de(13, 600), color = if (libre) c.ink else c.inkFaint,
            )
            val faltan = segundosParaReenviar(e.reenvioEn, ahora)
            if (faltan > 0) {
                Text("Reenviar en ${relojReenvio(faltan)}", Modifier.padding(vertical = 10.dp), style = LukApp.tipo.de(13, 400), color = c.inkFaint)
            } else {
                Text(
                    if (e.reenviando) "Reenviando…" else "Reenviar código",
                    Modifier.pulsable(habilitado = libre && !e.reenviando) { modelo.reenviarCodigo() }.padding(vertical = 10.dp),
                    style = LukApp.tipo.de(13, 600), color = c.warnInk,
                )
            }
        }

        Text(
            buildAnnotatedString {
                append("¿Abriste el enlace del correo? ")
                withStyle(SpanStyle(color = c.warnInk, textDecoration = TextDecoration.Underline)) { append("Entrar") }
            },
            Modifier.padding(top = 8.dp).pulsable { modelo.cambiarModo(ModoAcceso.ENTRAR) }.padding(vertical = 8.dp),
            style = LukApp.tipo.de(13, 600), color = c.inkSoft, textAlign = TextAlign.Center,
        )
    }
}

/** Un solo campo de texto dibujado como seis casillas: así el teclado, borrar y pegar funcionan como en cualquier campo. */
@Composable
private fun Casillas(codigo: String, fase: FaseCodigo, foco: FocusRequester, alCambiar: (String) -> Unit, modifier: Modifier) {
    val c = LukApp.colores
    var enfocado by remember { mutableStateOf(false) }
    BasicTextField(
        // El cursor siempre al final: no se ve, y en la mitad los dígitos entrarían en desorden.
        value = TextFieldValue(codigo, TextRange(codigo.length)),
        onValueChange = { if (it.text != codigo) alCambiar(it.text) },
        readOnly = fase != FaseCodigo.ESCRIBIENDO,
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done, autoCorrectEnabled = false),
        modifier = modifier
            .fillMaxWidth()
            .focusRequester(foco)
            .onFocusChanged { enfocado = it.isFocused }
            .semantics { contentDescription = "Código de $LARGO_CODIGO_CORREO dígitos" },
        decorationBox = {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                repeat(LARGO_CODIGO_CORREO) { i ->
                    // Dos grupos de tres, como se lee en el correo.
                    if (i == LARGO_CODIGO_CORREO / 2) Spacer(Modifier.width(8.dp))
                    val digito = codigo.getOrNull(i)
                    val borde by animateColorAsState(
                        when {
                            fase == FaseCodigo.ERROR -> c.salio
                            enfocado && i == codigo.length -> c.accent
                            else -> c.line
                        }, tween(200), label = "bordeCasilla",
                    )
                    Box(
                        Modifier.weight(1f).height(56.dp).clip(Medidas.formaControl)
                            .background(if (fase == FaseCodigo.ERROR) c.salioBg else c.soft)
                            .border(1.5.dp, borde, Medidas.formaControl),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            digito?.toString().orEmpty(),
                            style = LukApp.tipo.de(22, 700, 1.2f),
                            color = when (fase) {
                                FaseCodigo.ERROR -> c.salio
                                FaseCodigo.COMPROBANDO -> c.inkFaint
                                FaseCodigo.ESCRIBIENDO -> c.ink
                            },
                        )
                    }
                }
            }
        },
    )
}

private fun textoCopiado(contexto: Context): String = limpiarCodigoCorreo(
    contexto.getSystemService(ClipboardManager::class.java)?.primaryClip
        ?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(contexto)?.toString().orEmpty(),
)
