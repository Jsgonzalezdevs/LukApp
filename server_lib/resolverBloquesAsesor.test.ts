import { describe, expect, it } from 'vitest';
import { construirPerfilFinancieroCompleto } from './perfilAsesor';
import { pideSaldosDeHoy, priorizarSaldos, resolverBloquesAsesor, saldosComoTexto } from './resolverBloquesAsesor';
import { interpretarRespuestaModelo, leerRespuestaVisual, quitarDetallesInternos, quitarMontosRepetidos, RESPUESTA_SIN_DETALLES_INTERNOS, serializarRespuestaVisual } from '../src/lib/bloquesAsesor';

const perfil = construirPerfilFinancieroCompleto({
  cajitas: [{ id: 'nequi', nombre: 'Nequi', tipo: 'cuenta' }],
  categorias: [],
  transacciones: [
    { occurred_on: '2026-10-05', kind: 'ingreso', amount_cop: 1_000_000, category: 'Salario', cuenta_id: 'nequi' },
    { occurred_on: '2026-10-10', kind: 'gasto', amount_cop: 200_000, category: 'Comida', cuenta_id: 'nequi' },
    { occurred_on: '2026-11-02', kind: 'ingreso', amount_cop: 900_000, category: 'Salario', cuenta_id: 'nequi' },
    { occurred_on: '2026-11-03', kind: 'gasto', amount_cop: 300_000, category: 'Transporte', cuenta_id: 'nequi' },
    { occurred_on: '2026-11-04', kind: 'gasto', amount_cop: 100_000, category: 'Comida', cuenta_id: 'nequi' },
    { occurred_on: '2026-11-05', kind: 'gasto', amount_cop: 500_000, category: 'Transferencia', cuenta_id: 'nequi' },
  ],
  movimientosCajitas: [],
  metas: [],
  presupuestos: [],
  recurrentes: [],
});

describe('interpretarRespuestaModelo', () => {
  it('lee el JSON del modelo y descarta tipos que no están en el catálogo', () => {
    const { texto, solicitudes } = interpretarRespuestaModelo(JSON.stringify({
      texto: 'Vas bien este mes.',
      bloques: [{ tipo: 'cifras', mes: '2026-11' }, { tipo: 'html', contenido: '<script>' }, { tipo: 'accion', etiqueta: 'Ver mes', seccion: 'ajustes' }],
    }));
    expect(texto).toBe('Vas bien este mes.');
    expect(solicitudes).toEqual([{ tipo: 'cifras', mes: '2026-11' }]);
  });

  it('rescata el texto de un JSON cortado sin mostrar llaves', () => {
    expect(interpretarRespuestaModelo('{"texto": "Vas **bien**, sigue así.\\nOjo con", "bloques": [{"tipo": "cif')).toEqual({
      texto: 'Vas **bien**, sigue así.\nOjo con',
      solicitudes: [],
    });
  });

  it('acepta el texto aunque el modelo cambie el nombre del campo', () => {
    expect(interpretarRespuestaModelo('{"respuesta": "Hola"}')).toEqual({ texto: 'Hola', solicitudes: [] });
  });

  it('si el proveedor responde en prosa, la prosa queda como respuesta', () => {
    expect(interpretarRespuestaModelo('Hola, ¿cómo vas?')).toEqual({ texto: 'Hola, ¿cómo vas?', solicitudes: [] });
  });
});

describe('resolverBloquesAsesor', () => {
  it('pone las cifras del expediente, no las del modelo', () => {
    const [cifras] = resolverBloquesAsesor([{ tipo: 'cifras' }], perfil);
    expect(cifras).toEqual({ tipo: 'cifras', periodo: 'noviembre 2026', ingresosCop: 900_000, gastosCop: 900_000, balanceCop: 0 });
  });

  it('las barras son del mes pedido y omiten las transferencias propias', () => {
    const [barras] = resolverBloquesAsesor([{ tipo: 'barras_categorias', mes: '2026-11', top: 4 }], perfil);
    expect(barras).toEqual({
      tipo: 'barras_categorias',
      periodo: 'noviembre 2026',
      items: [{ nombre: 'Transporte', valorCop: 300_000 }, { nombre: 'Comida', valorCop: 100_000 }],
    });
  });

  it('descarta un bloque cuando el dato no existe', () => {
    expect(resolverBloquesAsesor([{ tipo: 'cifras', mes: '2025-01' }, { tipo: 'tendencia', meses: 4 }], null)).toEqual([]);
  });

  it('arma la tendencia con los últimos meses', () => {
    const [tendencia] = resolverBloquesAsesor([{ tipo: 'tendencia', meses: 4 }], perfil);
    expect(tendencia.tipo === 'tendencia' && tendencia.items.map((item) => item.etiqueta)).toEqual(['oct 26', 'nov 26']);
  });
});

describe('saldos de hoy', () => {
  const conSaldos = construirPerfilFinancieroCompleto({
    cajitas: [
      { id: 'nequi', nombre: 'Nequi', tipo: 'cuenta' },
      { id: 'viaje', nombre: 'Viaje', tipo: 'cajita' },
      { id: 'vacia', nombre: 'Vacía', tipo: 'cuenta' },
      { id: 'vieja', nombre: 'Vieja', tipo: 'cuenta', archived_at: '2026-01-01T00:00:00Z' },
      { id: 'visa', nombre: 'Visa', tipo: 'tarjeta' },
    ],
    categorias: [],
    transacciones: [
      { id: 't1', occurred_on: '2026-11-02', kind: 'ingreso', amount_cop: 900_000, category: 'ingreso', cuenta_id: 'nequi' },
      { id: 't2', occurred_on: '2026-11-03', kind: 'gasto', amount_cop: 200_000, category: 'comida', cuenta_id: 'nequi' },
      { id: 't3', occurred_on: '2025-11-03', kind: 'gasto', amount_cop: 5_000_000, category: 'comida', cuenta_id: 'nequi', afecta_saldo: false },
      { id: 't4', occurred_on: '2026-11-04', kind: 'gasto', amount_cop: 80_000, category: 'comida', cuenta_id: 'visa' },
    ],
    movimientosCajitas: [
      { id: 'm1', cajita_id: 'nequi', kind: 'ajuste', delta_cop: 100_000, occurred_on: '2026-10-01' },
      { id: 'm2', cajita_id: 'viaje', kind: 'deposito', delta_cop: 300_000, occurred_on: '2026-10-01' },
      { id: 'm3', cajita_id: 'vieja', kind: 'ajuste', delta_cop: 999_000, occurred_on: '2025-10-01' },
      { id: 't4', cajita_id: 'visa', kind: 'compra', delta_cop: 80_000, occurred_on: '2026-11-04' },
    ],
    metas: [], presupuestos: [], recurrentes: [],
  });
  const esperado = {
    tipo: 'saldos_cuentas',
    totalCop: 1_100_000,
    items: [{ nombre: 'Nequi', grupo: 'cuenta', saldoCop: 800_000 }, { nombre: 'Viaje', grupo: 'ahorro', saldoCop: 300_000 }],
  };

  it('suma lo que hay en cada cuenta como Dinero: sin archivadas, tarjetas ni movimientos históricos', () => {
    const [saldos] = resolverBloquesAsesor([{ tipo: 'saldos_cuentas' }], conSaldos);
    expect(saldos).toEqual(esperado);
    expect(conSaldos.saldosHoy).toMatchObject({ deudas: [{ nombre: 'Visa', debeCop: 80_000 }] });
    expect(leerRespuestaVisual(serializarRespuestaVisual({ texto: 'Hola', bloques: [saldos] }))?.bloques).toEqual([esperado]);
  });

  it('cambia las tarjetas de ingresos y gastos que pidió el modelo por los saldos', () => {
    const solicitudes = priorizarSaldos([{ tipo: 'cifras', mes: 'historico' }], conSaldos);
    expect(resolverBloquesAsesor(solicitudes, conSaldos)).toEqual([esperado]);
  });

  it('sin cuentas no inventa saldos y deja lo que pidió el modelo', () => {
    expect(priorizarSaldos([{ tipo: 'cifras' }], null)).toEqual([{ tipo: 'cifras' }]);
  });

  it('con muchas cuentas junta el resto y la lista sigue sumando el total', () => {
    const cuentas = Array.from({ length: 20 }, (_, i) => ({ nombre: `C${i}`, tipo: 'cuenta', saldoCop: 1_000 }));
    const [bloque] = resolverBloquesAsesor([{ tipo: 'saldos_cuentas' }], { saldosHoy: { totalCop: 20_000, cuentas } });
    if (bloque.tipo !== 'saldos_cuentas') throw new Error('se esperaba el bloque de saldos');
    expect(bloque.items).toHaveLength(12);
    expect(bloque.items.reduce((total, item) => total + item.saldoCop, 0)).toBe(20_000);
  });

  it('a las apps viejas les llegan los saldos escritos', () => {
    const [bloque] = resolverBloquesAsesor([{ tipo: 'saldos_cuentas' }], conSaldos);
    if (bloque.tipo !== 'saldos_cuentas') throw new Error('se esperaba el bloque de saldos');
    expect(saldosComoTexto(bloque)).toMatch(/1\.100\.000[\s\S]*Nequi[\s\S]*800\.000[\s\S]*Viaje[\s\S]*300\.000/);
  });

  it.each([
    'No me estas entendiendo quiero solo os valores con el dinero que tengo hoy',
    '¿Cuánto tengo?', '¿Cuánta plata tengo en total?', 'cuanto tengo en nequi', 'Dame el saldo de mis cuentas',
    'mis saldos', 'Detallado por cuenta', '¿Cuánto dinero hay en mis cuentas?',
  ])('reconoce que pide saldos: %s', (pregunta) => expect(pideSaldosDeHoy(pregunta)).toBe(true));

  it.each([
    '¿Cuánto tengo que pagar este mes?', '¿Cuánto tengo para gastar hoy?', '¿Cuánto dinero gasté hoy?', '¿Cuánto debo en mis tarjetas?',
    'Dame mi resumen', '¿Cómo agrego dinero a una cuenta?', '¿Qué gastos tengo por cuenta?', 'Hola',
  ])('no confunde otra pregunta: %s', (pregunta) => expect(pideSaldosDeHoy(pregunta)).toBe(false));
});

describe('respuesta guardada', () => {
  it('sobrevive al viaje por la base de datos', () => {
    const bloques = resolverBloquesAsesor([{ tipo: 'cifras' }, { tipo: 'alerta', tono: 'atento', titulo: 'Ojo', detalle: 'Gastaste todo lo que entró.' }], perfil);
    const guardado = serializarRespuestaVisual({ texto: 'Mes justo.', bloques });
    expect(leerRespuestaVisual(guardado)).toEqual({ texto: 'Mes justo.', bloques });
  });

  it('una respuesta sin bloques se guarda como texto normal', () => {
    expect(serializarRespuestaVisual({ texto: 'Hola', bloques: [] })).toBe('Hola');
    expect(leerRespuestaVisual('Hola')).toBeNull();
  });
});

describe('quitarMontosRepetidos', () => {
  const cifras = resolverBloquesAsesor([{ tipo: 'cifras' }], perfil);

  it('con tarjetas, quita las frases con montos de otro período y deja el consejo', () => {
    const texto = '**Resumen:** Ingresos totales ≈ 16.7 M, gastos ≈ 13.5 M, saldo ≈ 3.2 M. Reduce gastos hormiga y destina más a ahorros.';
    expect(quitarMontosRepetidos(texto, cifras)).toBe('Reduce gastos hormiga y destina más a ahorros.');
  });

  it('reconoce montos con signo de pesos, puntos de miles o COP', () => {
    expect(quitarMontosRepetidos('Gastaste $369.933. Bien.', cifras)).toBe('Bien.');
    expect(quitarMontosRepetidos('Salud se llevó 340.000. Ojo.', cifras)).toBe('Ojo.');
    expect(quitarMontosRepetidos('Van 6000 COP en bus. Camina más.', cifras)).toBe('Camina más.');
  });

  it('no deja colgando el anuncio de una lista que se quitó', () => {
    expect(quitarMontosRepetidos('Detallado por cuenta:\n- Nequi: $800.000\n- Viaje: $300.000', cifras)).toBe('Aquí tienes tu resumen.');
  });

  it('conserva porcentajes y textos sin montos', () => {
    expect(quitarMontosRepetidos('Ahorras el 50 % de lo que entra. Sigue así.', cifras)).toBe('Ahorras el 50 % de lo que entra. Sigue así.');
  });

  it('sin tarjetas el texto queda intacto, montos incluidos', () => {
    expect(quitarMontosRepetidos('Llevas $369.933 este mes.', [])).toBe('Llevas $369.933 este mes.');
  });

  it('si todo eran montos, deja una frase neutra', () => {
    expect(quitarMontosRepetidos('Ingresos $750.000, gastos $369.933.', cifras)).toBe('Aquí tienes tu resumen.');
  });
});

describe('quitarDetallesInternos', () => {
  it('quita la frase que nombra la infraestructura y deja la que la persona puede usar', () => {
    const texto = 'En LukApp no puedes cambiar el nombre de usuario desde la app; debes hacerlo en tu perfil de Supabase. Abre **Más → Funciones solicitadas** y propónlo.';
    expect(quitarDetallesInternos(texto)).toBe('Abre **Más → Funciones solicitadas** y propónlo.');
  });

  it('si todo era técnico, responde con algo útil para la persona', () => {
    expect(quitarDetallesInternos('Eso se guarda en la base de datos del servidor.')).toBe(RESPUESTA_SIN_DETALLES_INTERNOS);
  });

  it('no toca respuestas normales', () => {
    const texto = 'Abre **Dinero** y pulsa **Agregar cuenta**. Ahí eliges el nombre.';
    expect(quitarDetallesInternos(texto)).toBe(texto);
  });
});
