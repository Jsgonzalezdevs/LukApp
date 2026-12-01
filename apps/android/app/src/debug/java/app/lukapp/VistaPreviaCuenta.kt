package app.lukapp

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.LaunchedEffect
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import app.lukapp.datos.EstadoSincronizacion
import app.lukapp.dominio.CatalogoPremium
import app.lukapp.dominio.EstadoPlan
import app.lukapp.dominio.OpcionPremium
import app.lukapp.dominio.PlanPremium
import app.lukapp.ui.mas.ModeloCuenta
import app.lukapp.ui.mas.PantallaCuenta
import app.lukapp.ui.tema.PreferenciaTema
import app.lukapp.ui.tema.TemaLukApp
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow

/**
 * Cuenta pide sesión y servidor para mostrar el plan; esta pantalla, que no existe en la app publicada,
 * la enseña con datos de ejemplo para revisar el diseño en claro y oscuro:
 * `adb shell am start -n lukApp.App.nativa.debug/app.lukapp.VistaPreviaCuenta --es tema oscuro --ez premium false`.
 */
class VistaPreviaCuenta : ComponentActivity() {
    @Suppress("UNCHECKED_CAST")
    private fun <T> campo(dueno: Any, nombre: String): T =
        dueno.javaClass.getDeclaredField(nombre).also { it.isAccessible = true }.get(dueno) as T

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        val contenedor = (application as LukAppAplicacion).contenedor
        val modelo = ViewModelProvider(this, viewModelFactory {
            initializer { ModeloCuenta(contenedor.cuenta, contenedor.sesion, contenedor.preferencias, contenedor.facturacion) }
        })[ModeloCuenta::class.java]
        val premium = intent.getBooleanExtra("premium", false)
        val tema = PreferenciaTema.de(intent.getStringExtra("tema"))
        setContent {
            TemaLukApp(tema) {
                // El modelo intenta cargar el plan del servidor y falla sin sesión; se pisa con los datos de ejemplo cuando ya falló.
                LaunchedEffect(Unit) {
                    delay(1500)
                    campo<MutableStateFlow<EstadoPlan?>>(modelo, "_plan").value = EstadoPlan(
                        if (premium) "premium" else "normal", if (premium) "Premium" else "Normal", if (premium) "2026-12-23T04:59:00+00:00" else null,
                        listOf("Registro por voz", "Asesor IA", "Extractos PDF", "Espacios compartidos", "Personas por espacio"), 7,
                    )
                    campo<MutableStateFlow<String?>>(modelo, "_errorPlan").value = null
                    campo<MutableStateFlow<CatalogoPremium>>(contenedor.facturacion, "_catalogo").value = CatalogoPremium.Listo(
                        listOf(OpcionPremium(PlanPremium.MENSUAL, "$ 11.700", "m"), OpcionPremium(PlanPremium.ANUAL, "$ 94.000", "a")),
                    )
                }
                PantallaCuenta(modelo, EstadoSincronizacion.AL_DIA, null, 0, alSincronizar = {}, alCerrarSesion = {}, alCerrar = ::finish)
            }
        }
    }
}
