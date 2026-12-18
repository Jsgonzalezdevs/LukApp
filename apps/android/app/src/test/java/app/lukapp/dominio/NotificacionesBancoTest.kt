package app.lukapp.dominio

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/**
 * Textos con la forma de las notificaciones de cada banco. Los datos personales son inventados. Cuando lleguen
 * notificaciones reales (con los datos tapados), se agregan aquí tal cual para que ninguna se rompa después.
 */
class NotificacionesBancoTest {
    private val BANCOLOMBIA = "co.com.bancolombia.personas.superapp"
    private val NEQUI = "com.nequi.MobileApp"
    private val DAVIPLATA = "com.davivienda.daviplataapp"
    private val DAVIVIENDA = "com.davivienda.daviviendaapp"
    /** 16 de diciembre de 2026, 10:30 en Bogotá. */
    private val ahora = Instant.parse("2026-12-16T15:30:00Z")

    private fun leer(paquete: String, titulo: String, texto: String, pruebas: Boolean = false) =
        leerNotificacionBanco(NotificacionRecibida(paquete, titulo, texto, ahora), pruebas)

    // ── Bancolombia ──

    @Test fun bancolombiaCompraConDebito() {
        val m = leer(BANCOLOMBIA, "Bancolombia", "Bancolombia: Compraste \$45.000,00 en EXITO COLOMBIA con tu T.Deb *1234, el 15/12/2026 a las 10:20. Si tienes dudas, llamanos.")!!
        assertEquals("Bancolombia", m.entidad)
        assertEquals("gasto", m.tipo)
        assertEquals(45_000L, m.montoCop)
        assertEquals("Exito Colombia", m.descripcion)
        assertEquals("2026-12-15", m.fecha)
        assertFalse(m.conTarjetaCredito)
        assertTrue(m.texto.startsWith("Bancolombia: Compraste"))
    }

    @Test fun bancolombiaCompraConCreditoFormatoLeInforma() {
        val m = leer(BANCOLOMBIA, "Bancolombia", "Bancolombia le informa Compra por \$128.900,00 en RAPPI COLOMBIA 09:14. 16/12/2026 T.Cred *9876.")!!
        assertEquals("gasto", m.tipo)
        assertEquals(128_900L, m.montoCop)
        assertEquals("Rappi Colombia", m.descripcion)
        assertTrue(m.conTarjetaCredito)
        assertEquals("2026-12-16", m.fecha)
    }

    @Test fun bancolombiaTransferenciaEnviada() {
        val m = leer(BANCOLOMBIA, "Bancolombia", "Transferiste \$50.000 desde tu cuenta *1234 a la cuenta *9876 el 16/12/2026 a las 08:00.")!!
        assertEquals("gasto", m.tipo)
        assertEquals(50_000L, m.montoCop)
        assertEquals("Transferencia desde Bancolombia", m.descripcion)
    }

    @Test fun bancolombiaTransferenciaRecibida() {
        val m = leer(BANCOLOMBIA, "Bancolombia", "Recibiste una transferencia por \$100.000 de JUAN PEREZ en tu cuenta *1234, el 16/12/2026 a las 07:45.")!!
        assertEquals("ingreso", m.tipo)
        assertEquals(100_000L, m.montoCop)
        assertEquals("Recibido de Juan Perez", m.descripcion)
    }

    @Test fun bancolombiaPagoDeNominaEsIngreso() {
        val m = leer(BANCOLOMBIA, "Bancolombia", "Bancolombia le informa Pago de Nomina de EMPRESA EJEMPLO SAS por \$2.500.000,00 en su cuenta Ahorros. 10:00 30/11/2026")!!
        assertEquals("ingreso", m.tipo)
        assertEquals(2_500_000L, m.montoCop)
        assertEquals("Nómina Empresa Ejemplo", m.descripcion)
        // Más de una semana atrás: se usa el día en que llegó.
        assertEquals("2026-12-16", m.fecha)
    }

    @Test fun bancolombiaPagoDeFactura() {
        val m = leer(BANCOLOMBIA, "Bancolombia", "Pagaste \$120.000,00 a CLARO COLOMBIA desde tu producto *1234 el 16/12/2026.")!!
        assertEquals("gasto", m.tipo)
        assertEquals("Claro Colombia", m.descripcion)
    }

    @Test fun bancolombiaMontoConComasDeMiles() {
        val m = leer(BANCOLOMBIA, "Bancolombia", "Compraste COP 1,250,000.00 en ALKOSTO con tu T.Deb *1234")!!
        assertEquals(1_250_000L, m.montoCop)
        assertEquals("Alkosto", m.descripcion)
    }

    @Test fun bancolombiaRetiro() {
        val m = leer(BANCOLOMBIA, "Bancolombia", "Retiraste \$200.000 en el cajero SUC CENTRO de tu cuenta *1234.")!!
        assertEquals("gasto", m.tipo)
        assertEquals(200_000L, m.montoCop)
        assertEquals("Retiro de efectivo", m.descripcion)
    }

    // ── Nequi ──

    @Test fun nequiPago() {
        val m = leer(NEQUI, "Nequi", "Pagaste \$12.000 en TIENDA D1 CALLE 80.")!!
        assertEquals("Nequi", m.entidad)
        assertEquals("gasto", m.tipo)
        assertEquals(12_000L, m.montoCop)
        assertEquals("Tienda D1 Calle 80", m.descripcion)
        assertEquals("2026-12-16", m.fecha)
    }

    @Test fun nequiEnvio() {
        val m = leer(NEQUI, "Nequi", "Le enviaste \$20.000 a MARIA GOMEZ.")!!
        assertEquals("gasto", m.tipo)
        assertEquals(20_000L, m.montoCop)
        assertEquals("Envío a Maria Gomez", m.descripcion)
    }

    @Test fun nequiTeLlegoPlata() {
        val m = leer(NEQUI, "¡Te llegó plata!", "JUAN PÉREZ te envió \$50.000.")!!
        assertEquals("ingreso", m.tipo)
        assertEquals(50_000L, m.montoCop)
        assertEquals("Recibido de Juan Perez", m.descripcion)
    }

    @Test fun nequiConElNombreDelBancoAdelante() {
        assertEquals("Recibido de Juan Perez", leer(NEQUI, "Nequi", "Nequi: JUAN PEREZ te envió \$50.000.")!!.descripcion)
    }

    @Test fun nequiRecibiste() {
        val m = leer(NEQUI, "Nequi", "Recibiste \$35.500 de CARLOS RUIZ")!!
        assertEquals("ingreso", m.tipo)
        assertEquals(35_500L, m.montoCop)
        assertEquals("Recibido de Carlos Ruiz", m.descripcion)
    }

    @Test fun nequiPagoConQrSiEsMovimiento() {
        val m = leer(NEQUI, "Nequi", "Pagaste \$8.500 a PANADERIA LA ESPIGA con código QR")!!
        assertEquals("Panaderia la Espiga", m.descripcion)
    }

    // ── DaviPlata y Davivienda ──

    @Test fun daviplataRecibido() {
        val m = leer(DAVIPLATA, "DaviPlata", "Recibiste \$40.000 de ANA TORRES en tu DaviPlata.")!!
        assertEquals("DaviPlata", m.entidad)
        assertEquals("ingreso", m.tipo)
        assertEquals("Recibido de Ana Torres", m.descripcion)
    }

    @Test fun daviviendaCompraAprobada() {
        val m = leer(DAVIVIENDA, "Davivienda", "Davivienda le informa: Compra aprobada por \$64.300 en CINE COLOMBIA con tarjeta de credito *4455.")!!
        assertEquals("Davivienda", m.entidad)
        assertEquals("gasto", m.tipo)
        assertEquals(64_300L, m.montoCop)
        assertEquals("Cine Colombia", m.descripcion)
        assertTrue(m.conTarjetaCredito)
    }

    // ── Lo que NO se propone ──

    @Test fun otraAppNoSeLeeAunqueHableDeBancos() {
        assertNull(leer("com.whatsapp", "Bancolombia", "Compraste \$45.000 en EXITO"))
        assertNull(leer("com.google.android.apps.messaging", "87400", "Bancolombia: Compraste \$45.000 en EXITO"))
    }

    @Test fun codigosYAccesosNoSonMovimientos() {
        assertNull(leer(BANCOLOMBIA, "Bancolombia", "Tu clave dinámica es 123456. No la compartas con nadie."))
        assertNull(leer(NEQUI, "Nequi", "Tu código de seguridad para pagar \$50.000 es 4821"))
        assertNull(leer(BANCOLOMBIA, "Bancolombia", "Iniciaste sesión en la App Mi Bancolombia desde un nuevo dispositivo."))
    }

    @Test fun rechazosRecordatoriosYPublicidadNoSonMovimientos() {
        assertNull(leer(BANCOLOMBIA, "Bancolombia", "Tu compra por \$300.000 en AMAZON fue rechazada por fondos insuficientes."))
        assertNull(leer(NEQUI, "Nequi", "Recuerda que tu pago de \$80.000 vence mañana."))
        assertNull(leer(NEQUI, "Nequi", "¡Paga con Nequi y gana hasta \$10.000 de cashback!"))
        assertNull(leer(NEQUI, "Nequi", "MARIA GOMEZ te pidió \$15.000."))
        assertNull(leer(NEQUI, "Nequi", "Tienes un mensaje nuevo."))
    }

    @Test fun lasNotificacionesDePruebaSoloEnDepuracion() {
        assertNull(leer(PAQUETE_PRUEBAS, "Nequi", "Pagaste \$12.000 en TIENDA D1"))
        val m = leer(PAQUETE_PRUEBAS, "Nequi", "Pagaste \$12.000 en TIENDA D1", pruebas = true)!!
        assertEquals("Nequi", m.entidad)
        assertNull(leer(PAQUETE_PRUEBAS, "WhatsApp", "Pagaste \$12.000 en TIENDA D1", pruebas = true))
        assertEquals("Nequi", leer(PAQUETE_PRUEBAS, "¡Te llegó plata!", "Nequi: JUAN PÉREZ te envió \$50.000.", pruebas = true)?.entidad)
    }

    // ── Montos ──

    @Test fun montosColombianos() {
        assertEquals(45_000L, leerMontoCop("45.000"))
        assertEquals(45_000L, leerMontoCop("45.000,00"))
        assertEquals(45_000L, leerMontoCop("45,000.00"))
        assertEquals(45_000L, leerMontoCop("45,000"))
        assertEquals(1_250_000L, leerMontoCop("1.250.000"))
        assertEquals(12_001L, leerMontoCop("12000,50"))
        assertEquals(800L, leerMontoCop("800"))
        assertNull(leerMontoCop("0"))
    }

    // ── Bandeja ──

    @Test fun laMismaNotificacionNoEntraDosVeces() {
        val a = leer(NEQUI, "Nequi", "Pagaste \$12.000 en TIENDA D1")!!
        val b = leer(NEQUI, "Nequi", "Pagaste  \$12.000 en tienda d1")!!
        assertEquals(a.id, b.id)
        val c = leer(NEQUI, "Nequi", "Pagaste \$13.000 en TIENDA D1")!!
        assertNotEquals(a.id, c.id)
        val bandeja = BandejaDetectados().agregar(a).agregar(b).agregar(c)
        assertEquals(2, bandeja.pendientes.size)
    }

    @Test fun loResueltoNoVuelveAProponerse() {
        val a = leer(NEQUI, "Nequi", "Pagaste \$12.000 en TIENDA D1")!!
        val bandeja = BandejaDetectados().agregar(a).resolver(a.id)
        assertTrue(bandeja.pendientes.isEmpty())
        assertEquals(bandeja, bandeja.agregar(a))
    }

    @Test fun seProponeLaCuentaDelBanco() {
        fun caja(id: String, nombre: String, tipo: String) = Cajita(id, nombre, "wallet", tipo, createdAt = "2026-01-01")
        val cajitas = listOf(caja("a", "Ahorros Bancolombia", TipoCajita.CUENTA), caja("b", "Nequi", TipoCajita.CUENTA), caja("c", "Visa Bancolombia", TipoCajita.TARJETA))
        val debito = leer(BANCOLOMBIA, "Bancolombia", "Compraste \$45.000 en EXITO con tu T.Deb *1234")!!
        val credito = leer(BANCOLOMBIA, "Bancolombia", "Compraste \$45.000 en EXITO con tu T.Cred *1234")!!
        val nequi = leer(NEQUI, "Nequi", "Pagaste \$12.000 en TIENDA D1")!!
        val daviplata = leer(DAVIPLATA, "DaviPlata", "Recibiste \$40.000 de ANA")!!
        assertEquals("a", cuentaParaDetectado(debito, cajitas)?.id)
        assertEquals("c", cuentaParaDetectado(credito, cajitas)?.id)
        assertEquals("b", cuentaParaDetectado(nequi, cajitas)?.id)
        assertNull(cuentaParaDetectado(daviplata, cajitas))
    }

    @Test fun laFraseParaElInterpreteNoLlevaDatosDeLaCuenta() {
        val m = leer(BANCOLOMBIA, "Bancolombia", "Compraste \$45.000,00 en EXITO COLOMBIA con tu T.Deb *1234")!!
        assertEquals("pagué 45000 en exito colombia", fraseDeDetectado(m))
    }
}
