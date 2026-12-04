import { describe, expect, it } from 'vitest';
import {
  PREFIJO_LLAVE,
  categoriaPorHistorial,
  diaBogota,
  diaBogotaHoy,
  generarLlave,
  hashLlave,
  idDesdeClaveIdempotencia,
  llaveDeCabecera,
  mensajeDeError,
  mensajeDeRegistro,
  montoEnPesos,
  movimientoDesdeAtajo,
  nombreDeCategoria,
  normalizarMensajeBancolombia,
  normalizarNotificacionNequi,
  normalizarTipo,
  pistaDeLlave,
  resolverCategoria,
  seleccionarCuentaDeBanco,
  pareceAvisoDelBanco,
  buscarGemelo,
  seleccionarCuentaNequi,
  transferenciaDesdeSmsBancolombia,
  vistaPreviaDesdeAtajo,
} from './atajos';

describe('seleccionarCuentaNequi', () => {
  const nequiAntigua = { id: 'nequi-antigua', nombre: 'Nequi', tipo: 'cuenta', clase_cuenta: null, archived_at: null };
  const nequi = { ...nequiAntigua, id: 'nequi-personal', nombre: 'Nequi personal', clase_cuenta: 'billetera' };

  it('reconoce una cuenta Nequi antigua sin clase guardada', () => {
    expect(seleccionarCuentaNequi([nequiAntigua])).toEqual(nequiAntigua);
  });

  it('exige seleccionar una cuenta cuando hay varias Nequi activas', () => {
    expect(seleccionarCuentaNequi([nequiAntigua, nequi])).toBeNull();
    expect(seleccionarCuentaNequi([nequiAntigua, nequi], nequi.id)).toEqual(nequi);
  });

  it('rechaza una selección que no corresponde a una cuenta Nequi válida', () => {
    expect(seleccionarCuentaNequi([nequi], 'otra-cuenta')).toBeNull();
    expect(seleccionarCuentaNequi([{ ...nequi, nombre: 'Bancolombia' }])).toBeNull();
  });

  it('respeta la clase explícita, el tipo y el archivo de la cuenta', () => {
    expect(seleccionarCuentaNequi([{ ...nequi, clase_cuenta: 'efectivo' }])).toBeNull();
    expect(seleccionarCuentaNequi([{ ...nequi, tipo: 'ahorro' }])).toBeNull();
    expect(seleccionarCuentaNequi([{ ...nequi, archived_at: '2026-10-27' }])).toBeNull();
  });
});

describe('generarLlave', () => {
  it('lleva el prefijo de la app', () => {
    expect(generarLlave().startsWith(PREFIJO_LLAVE)).toBe(true);
  });

  it('nunca repite dos llaves seguidas', () => {
    // No prueba aleatoriedad de verdad, pero sí que no hay una constante
    // olvidada donde debería haber randomBytes.
    const a = generarLlave();
    const b = generarLlave();
    expect(a).not.toBe(b);
  });

  it('solo usa caracteres seguros para una URL o un campo de texto', () => {
    expect(generarLlave()).toMatch(/^atj_[A-Za-z0-9_-]+$/);
  });
});

describe('hashLlave', () => {
  it('la misma llave produce siempre el mismo hash', () => {
    const llave = generarLlave();
    expect(hashLlave(llave)).toBe(hashLlave(llave));
  });

  it('llaves distintas producen hashes distintos', () => {
    expect(hashLlave('atj_uno')).not.toBe(hashLlave('atj_dos'));
  });

  it('ignora espacio en blanco alrededor, como llega de una cabecera copiada a mano', () => {
    expect(hashLlave('  atj_abc  ')).toBe(hashLlave('atj_abc'));
  });

  it('nunca deja ver la llave en el resultado', () => {
    const llave = 'atj_secreta-de-verdad';
    expect(hashLlave(llave)).not.toContain(llave);
  });

  it('produce un hex de 64 caracteres (sha256)', () => {
    expect(hashLlave('atj_x')).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('pistaDeLlave', () => {
  it('son los últimos cuatro caracteres', () => {
    expect(pistaDeLlave('atj_abcdWXYZ')).toBe('WXYZ');
  });

  it('recorta espacio en blanco antes de tomar los últimos cuatro', () => {
    expect(pistaDeLlave('atj_abcdWXYZ  ')).toBe('WXYZ');
  });
});

describe('llaveDeCabecera', () => {
  it('acepta el formato Bearer', () => {
    expect(llaveDeCabecera('Bearer atj_123')).toBe('atj_123');
  });

  it('acepta bearer en minúscula', () => {
    expect(llaveDeCabecera('bearer atj_123')).toBe('atj_123');
  });

  it('acepta la llave pelada, sin Bearer', () => {
    // Es el caso real: en Atajos se pega el valor en un campo de texto, y
    // escribir "Bearer " delante es el paso que la gente se salta.
    expect(llaveDeCabecera('atj_123')).toBe('atj_123');
  });

  it('recorta espacio en blanco', () => {
    expect(llaveDeCabecera('  atj_123  ')).toBe('atj_123');
  });

  it('null en null, undefined en null, vacío en null', () => {
    expect(llaveDeCabecera(null)).toBeNull();
    expect(llaveDeCabecera(undefined)).toBeNull();
    expect(llaveDeCabecera('')).toBeNull();
    expect(llaveDeCabecera('   ')).toBeNull();
  });

  it('"Bearer" solo, sin nada más allá del recorte, se trata como llave literal', () => {
    // El recorte de espacio en blanco pasa antes que la regla del prefijo, así
    // que "Bearer " (con el espacio que delataría el prefijo) ya llegó sin él.
    // No hay ninguna llave real que sea la palabra "Bearer", así que esto no
    // pasa en la práctica — se documenta el comportamiento, no se le exige uno.
    expect(llaveDeCabecera('Bearer ')).toBe('Bearer');
    expect(llaveDeCabecera('Bearer')).toBe('Bearer');
  });
});

describe('montoEnPesos', () => {
  it('un entero llano', () => {
    expect(montoEnPesos('24000')).toBe(24000);
  });

  it('punto de miles a la colombiana', () => {
    expect(montoEnPesos('24.000')).toBe(24000);
  });

  it('coma de miles a la gringa', () => {
    expect(montoEnPesos('24,000')).toBe(24000);
  });

  it('símbolo de moneda y espacios', () => {
    expect(montoEnPesos('$ 24.000')).toBe(24000);
    expect(montoEnPesos('COP 24,000')).toBe(24000);
  });

  it('centavos con coma decimal a la colombiana: 24.000,50 -> 24000', () => {
    // Dos dígitos después del último separador = decimal. Se redondea a
    // pesos enteros, la moneda no tiene fracción en la práctica.
    expect(montoEnPesos('24.000,50')).toBe(24001);
  });

  it('centavos con punto decimal a la gringa: 24,000.50 -> 24001', () => {
    expect(montoEnPesos('24,000.50')).toBe(24001);
  });

  it('miles sin separador decimal detrás no se confunden con decimales', () => {
    // Tres dígitos después del separador: es de miles, no decimal.
    expect(montoEnPesos('1.234')).toBe(1234);
    expect(montoEnPesos('1,234')).toBe(1234);
  });

  it('un número ya numérico', () => {
    expect(montoEnPesos(24000)).toBe(24000);
    expect(montoEnPesos(24000.4)).toBe(24000);
    expect(montoEnPesos(24000.6)).toBe(24001);
  });

  it('rechaza cero y negativos', () => {
    expect(montoEnPesos('0')).toBeNull();
    expect(montoEnPesos('-24000')).toBeNull();
    expect(montoEnPesos(-5)).toBeNull();
    expect(montoEnPesos(0)).toBeNull();
  });

  it('rechaza lo que no tiene ni un dígito', () => {
    expect(montoEnPesos('abc')).toBeNull();
    expect(montoEnPesos('$')).toBeNull();
    expect(montoEnPesos('')).toBeNull();
  });

  it('rechaza tipos que no son número ni texto', () => {
    expect(montoEnPesos(null)).toBeNull();
    expect(montoEnPesos(undefined)).toBeNull();
    expect(montoEnPesos({})).toBeNull();
    expect(montoEnPesos([24000])).toBeNull();
  });

  it('rechaza no-finitos', () => {
    expect(montoEnPesos(Infinity)).toBeNull();
    expect(montoEnPesos(NaN)).toBeNull();
  });

  it('rechaza un monto absurdo, señal de un dedo pegado en el 0', () => {
    expect(montoEnPesos('9999999999999')).toBeNull();
  });
});

describe('diaBogota / diaBogotaHoy', () => {
  it('sin fecha, devuelve hoy en Bogotá', () => {
    const ahora = new Date('2026-08-21T23:30:00Z'); // 6:30pm en Bogotá
    expect(diaBogota(undefined, ahora)).toBe(diaBogotaHoy(ahora));
    expect(diaBogota(null, ahora)).toBe(diaBogotaHoy(ahora));
    expect(diaBogota('', ahora)).toBe(diaBogotaHoy(ahora));
  });

  it('un YYYY-MM-DD válido se devuelve tal cual', () => {
    expect(diaBogota('2026-08-15')).toBe('2026-08-15');
  });

  it('una fecha ISO con hora se convierte al día de Bogotá', () => {
    // 2026-08-21T23:30:00Z son las 6:30pm en Bogotá, mismo día calendario.
    expect(diaBogota('2026-08-21T23:30:00Z')).toBe('2026-08-21');
  });

  it('una fecha ISO cerca de medianoche puede caer en el día anterior en Bogotá', () => {
    // 2026-08-22T02:00:00Z son las 9pm del 21 en Bogotá (UTC-5).
    expect(diaBogota('2026-08-22T02:00:00Z')).toBe('2026-08-21');
  });

  it('rechaza un día calendario que no existe', () => {
    expect(diaBogota('2026-02-30')).toBeNull();
    expect(diaBogota('2026-04-31')).toBeNull();
  });

  it('rechaza texto que no es una fecha', () => {
    expect(diaBogota('no es una fecha')).toBeNull();
  });

  it('rechaza tipos que no son texto', () => {
    expect(diaBogota(12345 as unknown as string)).toBeNull();
    expect(diaBogota({} as unknown as string)).toBeNull();
  });
});

describe('movimientoDesdeAtajo', () => {
  const AHORA = new Date('2026-08-21T20:00:00Z');

  it('arma un gasto mínimo válido', () => {
    const r = movimientoDesdeAtajo({ monto: '24.000', comercio: 'Juan Valdez' }, 'user-1', AHORA);
    expect('fila' in r).toBe(true);
    if (!('fila' in r)) throw new Error('esperaba fila');
    expect(r.fila.user_id).toBe('user-1');
    expect(r.fila.kind).toBe('gasto');
    expect(r.fila.amount_cop).toBe(24000);
    expect(r.fila.description).toBe('Juan Valdez');
    expect(r.fila.raw_transcript).toBe('Juan Valdez');
    expect(r.fila.cuenta_id).toBeNull();
    expect(r.fila.occurred_on).toBe(diaBogotaHoy(AHORA));
  });

  it('el raw_transcript nunca lleva "apple pay" ni el monto, solo el comercio', () => {
    // Es el material del que aprende el léxico del usuario (aprenderDe): si
    // aquí se colara "apple pay" o el monto, le enseñaría al léxico que esas
    // palabras predicen la categoría, y no es cierto para nada.
    const r = movimientoDesdeAtajo(
      { monto: '24000', comercio: 'Éxito' },
      'user-1',
      AHORA,
    );
    if (!('fila' in r)) throw new Error('esperaba fila');
    expect(r.fila.raw_transcript.toLowerCase()).not.toContain('apple');
    expect(r.fila.raw_transcript).not.toContain('24000');
  });

  it('categoriza el comercio igual que el importador de extractos', () => {
    const r = movimientoDesdeAtajo({ monto: '10000', comercio: 'Rappi' }, 'user-1', AHORA);
    if (!('fila' in r)) throw new Error('esperaba fila');
    expect(r.fila.category).not.toBe('otros');
  });

  it('un ingreso siempre se categoriza como ingreso, sin adivinar por comercio', () => {
    const r = movimientoDesdeAtajo(
      { monto: '10000', comercio: 'Rappi', tipo: 'ingreso' },
      'user-1',
      AHORA,
    );
    if (!('fila' in r)) throw new Error('esperaba fila');
    expect(r.fila.kind).toBe('ingreso');
    expect(r.fila.category).toBe('ingreso');
  });

  it('acepta una cuentaId válida', () => {
    const cuentaId = '11111111-1111-1111-1111-111111111111';
    const r = movimientoDesdeAtajo({ monto: '10000', comercio: 'X', cuentaId }, 'user-1', AHORA);
    if (!('fila' in r)) throw new Error('esperaba fila');
    expect(r.fila.cuenta_id).toBe(cuentaId);
  });

  it('rechaza una cuentaId que no es un uuid', () => {
    const r = movimientoDesdeAtajo(
      { monto: '10000', comercio: 'X', cuentaId: 'no-es-un-uuid' },
      'user-1',
      AHORA,
    );
    expect('error' in r).toBe(true);
  });

  it('respeta un id propio para que un reintento no duplique el gasto', () => {
    const id = '22222222-2222-2222-2222-222222222222';
    const r = movimientoDesdeAtajo({ monto: '10000', comercio: 'X', id }, 'user-1', AHORA);
    if (!('fila' in r)) throw new Error('esperaba fila');
    expect(r.fila.id).toBe(id);
  });

  it('rechaza un id que no es un uuid', () => {
    const r = movimientoDesdeAtajo(
      { monto: '10000', comercio: 'X', id: 'no-es-un-uuid' },
      'user-1',
      AHORA,
    );
    expect('error' in r).toBe(true);
  });

  it('sin id, genera uno distinto cada vez', () => {
    const a = movimientoDesdeAtajo({ monto: '10000', comercio: 'X' }, 'user-1', AHORA);
    const b = movimientoDesdeAtajo({ monto: '10000', comercio: 'X' }, 'user-1', AHORA);
    if (!('fila' in a) || !('fila' in b)) throw new Error('esperaba fila');
    expect(a.fila.id).not.toBe(b.fila.id);
  });

  it('rechaza sin comercio', () => {
    expect('error' in movimientoDesdeAtajo({ monto: '10000' }, 'user-1', AHORA)).toBe(true);
    expect('error' in movimientoDesdeAtajo({ monto: '10000', comercio: '' }, 'user-1', AHORA)).toBe(
      true,
    );
    expect(
      'error' in movimientoDesdeAtajo({ monto: '10000', comercio: '   ' }, 'user-1', AHORA),
    ).toBe(true);
  });

  it('rechaza sin monto o con un monto inválido', () => {
    expect('error' in movimientoDesdeAtajo({ comercio: 'X' }, 'user-1', AHORA)).toBe(true);
    expect(
      'error' in movimientoDesdeAtajo({ monto: 'no-es-plata', comercio: 'X' }, 'user-1', AHORA),
    ).toBe(true);
    expect('error' in movimientoDesdeAtajo({ monto: '-100', comercio: 'X' }, 'user-1', AHORA)).toBe(
      true,
    );
  });

  it('rechaza una fecha que no se entiende', () => {
    expect(
      'error' in
        movimientoDesdeAtajo({ monto: '10000', comercio: 'X', fecha: 'ayer nomás' }, 'user-1', AHORA),
    ).toBe(true);
  });

  it('rechaza un tipo que no es gasto ni ingreso', () => {
    expect(
      'error' in
        movimientoDesdeAtajo({ monto: '10000', comercio: 'X', tipo: 'transferencia' }, 'user-1', AHORA),
    ).toBe(true);
  });

  it('recorta y colapsa espacios largos del comercio', () => {
    const r = movimientoDesdeAtajo(
      { monto: '10000', comercio: '  Juan   Valdez  Café  ' },
      'user-1',
      AHORA,
    );
    if (!('fila' in r)) throw new Error('esperaba fila');
    expect(r.fila.description).toBe('Juan Valdez Café');
  });

  it('acepta nombres de campo en inglés y mayúsculas como los exporta Apple Wallet (Merchant, Amount, Date)', () => {
    const r = movimientoDesdeAtajo(
      {
        Merchant: 'Starbucks Parque 93',
        Amount: '$18.500 COP',
        Date: '2026-08-27',
      },
      'user-1',
      AHORA,
    );
    if (!('fila' in r)) throw new Error('esperaba fila');
    expect(r.fila.description).toBe('Starbucks Parque 93');
    expect(r.fila.amount_cop).toBe(18500);
    expect(r.fila.occurred_on).toBe('2026-08-27');
  });

  it('acepta aliases comunes (merchant, amount, valor, date)', () => {
    const r = movimientoDesdeAtajo(
      {
        merchant: 'Farmatodo Calle 100',
        amount: '45000',
        date: '2026-08-25',
      },
      'user-1',
      AHORA,
    );
    if (!('fila' in r)) throw new Error('esperaba fila');
    expect(r.fila.description).toBe('Farmatodo Calle 100');
    expect(r.fila.amount_cop).toBe(45000);
    expect(r.fila.occurred_on).toBe('2026-08-25');
  });
});

describe('vistaPreviaDesdeAtajo', () => {
  it('normaliza los campos para mostrar la vista previa sin crear una transacción', () => {
    const r = vistaPreviaDesdeAtajo(
      { monto: '$38.500', comercio: 'Juan Pérez', fecha: '2026-10-25' },
      new Date('2026-10-25T15:00:00Z'),
    );
    if (!('vista' in r)) throw new Error('esperaba vista previa');
    expect(r.vista).toEqual({
      monto: 38500,
      comercio: 'Juan Pérez',
      fecha: '2026-10-25',
      tipo: 'gasto',
      categoria: expect.any(String),
    });
  });

  it('rechaza datos incompletos sin devolver una vista', () => {
    expect(vistaPreviaDesdeAtajo({ monto: '0', comercio: '' })).toEqual({
      error: 'Falta el comercio',
    });
  });
});

describe('normalizarNotificacionNequi', () => {
  const ahora = new Date('2026-10-25T15:00:00Z');

  it('identifica un ingreso y limpia el conector previo al monto', () => {
    const resultado = normalizarNotificacionNequi(
      { origen: 'nequi', notificacion: 'Acabas de recibir plata de María por $25.000 COP' },
      ahora,
    );

    expect(resultado).toMatchObject({
      cuerpo: {
        origen: 'nequi',
        monto: 25000,
        comercio: 'María',
        fecha: '2026-10-25',
        tipo: 'ingreso',
      },
    });
  });

  it('identifica un gasto confirmado y conserva el comercio', () => {
    const resultado = normalizarNotificacionNequi(
      { origen: 'nequi', notificacion: 'Pagaste $18.500 COP en Café Central.' },
      ahora,
    );

    expect(resultado).toMatchObject({
      cuerpo: {
        monto: 18500,
        comercio: 'Café Central',
        tipo: 'gasto',
      },
    });
  });

  it('rechaza transferencias Transfiya pendientes', () => {
    expect(
      normalizarNotificacionNequi(
        { origen: 'nequi', notificacion: 'Te enviaron plata por Transfiya. Acepta para recibir $40.000' },
        ahora,
      ),
    ).toEqual({
      error: 'La transferencia Transfiya sigue pendiente; espera la confirmación de que la plata ya llegó',
    });
  });
});

describe('transferenciaDesdeSmsBancolombia', () => {
  it('extrae solo monto, destinatario y fecha del SMS de una transferencia Bre-B', () => {
    const mensaje =
      'Bancolombia: USUARIO, transferiste $18,000.00 a la llave 1234567890 desde tu cuenta *6674 a Cliente De Prueba el 09/10/26 a las 21:12. Con Bre-b es de una y gratis. Dudas al 018000000000';

    expect(transferenciaDesdeSmsBancolombia(mensaje)).toEqual({
      monto: 18000,
      comercio: 'Cliente De Prueba',
      fecha: '2026-10-09',
    });
  });

  it('ignora compras con tarjeta y fechas imposibles', () => {
    expect(
      transferenciaDesdeSmsBancolombia('Bancolombia: Compraste COP4.490,00 en TIENDA DE PRUEBA.'),
    ).toBeNull();
    expect(
      transferenciaDesdeSmsBancolombia(
        'Bancolombia: Usuario, transferiste $18,000.00 a la llave 1234567890 desde tu cuenta *6674 a Cliente De Prueba el 31/02/26 a las 21:12.',
      ),
    ).toBeNull();
  });
});

describe('normalizarMensajeBancolombia', () => {
  const ahora = new Date('2026-12-03T20:00:00Z');
  const leer = (mensaje: string) => normalizarMensajeBancolombia({ mensaje }, ahora);

  it('lee una compra con tarjeta débito en el formato nuevo', () => {
    expect(leer('Bancolombia: Compraste COP45.000,00 en EXITO CALLE 80 con tu T.Deb *1234, el 03/12/2026 a las 16:25. Si tienes dudas, encuentranos aqui: 6045109095.')).toEqual({
      cuerpo: expect.objectContaining({ origen: 'bancolombia', tipo: 'gasto', monto: 45000, comercio: 'EXITO CALLE 80', fecha: '2026-12-03', medio: 'cuenta' }),
    });
  });

  it('lee el formato antiguo «le informa Compra por» y reconoce la tarjeta de crédito', () => {
    expect(leer('Bancolombia le informa Compra por $45.000,00 en EXITO CALLE 80 16:25. 02/12/2026 T.Cred *1234. Inquietudes al 018000931987.')).toEqual({
      cuerpo: expect.objectContaining({ tipo: 'gasto', monto: 45000, comercio: 'EXITO CALLE 80', fecha: '2026-12-02', medio: 'tarjeta' }),
    });
  });

  it('lee pagos de servicios y transferencias a cuentas', () => {
    expect(leer('Bancolombia: Pagaste $120.000,00 a CLARO COLOMBIA desde tu producto *1234 el 03/12/2026 a las 08:00.')).toEqual({
      cuerpo: expect.objectContaining({ tipo: 'gasto', monto: 120000, comercio: 'CLARO COLOMBIA' }),
    });
    expect(leer('Bancolombia: Transferiste $50,000.00 desde tu cuenta *1234 a la cuenta *5678 el 03/12/2026 a las 10:15.')).toEqual({
      cuerpo: expect.objectContaining({ tipo: 'gasto', monto: 50000, comercio: 'Cuenta *5678' }),
    });
  });

  it('lee una transferencia Bre-B con el destinatario después de la cuenta de origen', () => {
    expect(leer('Bancolombia: USUARIO, transferiste $18,000.00 a la llave 1234567890 desde tu cuenta *6674 a Cliente De Prueba el 09/10/26 a las 21:12. Con Bre-b es de una.')).toEqual({
      cuerpo: expect.objectContaining({ tipo: 'gasto', monto: 18000, comercio: 'Cliente De Prueba', fecha: '2026-10-09' }),
    });
  });

  it('reconoce ingresos y quién los mandó, antes o después del monto', () => {
    expect(leer('Bancolombia: Recibiste una transferencia por $200,000.00 de MARIA PEREZ en tu cuenta *1234, el 03/12/2026 a las 11:20.')).toEqual({
      cuerpo: expect.objectContaining({ tipo: 'ingreso', monto: 200000, comercio: 'MARIA PEREZ' }),
    });
    expect(leer('Bancolombia: Recibiste un pago de Nomina de EMPRESA SAS por $2,500,000.00 en tu cuenta de Ahorros el 30/11/2026 a las 06:00.')).toEqual({
      cuerpo: expect.objectContaining({ tipo: 'ingreso', monto: 2500000, comercio: 'Nomina de EMPRESA SAS', fecha: '2026-11-30' }),
    });
  });

  it('no confunde el saldo con el monto del movimiento', () => {
    expect(leer('Bancolombia: Saldo disponible $1.500.000. Compraste $30.000 en CINE COLOMBIA el 03/12/2026.')).toEqual({
      cuerpo: expect.objectContaining({ monto: 30000, comercio: 'CINE COLOMBIA' }),
    });
  });

  it('rechaza lo que no es un gasto ni un ingreso real', () => {
    expect(leer('Bancolombia: Retiraste $100.000,00 en BOGOTA CALLE 72 de tu cuenta *1234 el 03/12/2026.')).toHaveProperty('error');
    expect(leer('Bancolombia: Tu compra por $45.000 en EXITO fue rechazada por fondos insuficientes.')).toHaveProperty('error');
    expect(leer('Bancolombia: Pagaste $300.000 a tu tarjeta de credito *4321 el 03/12/2026.')).toHaveProperty('error');
    expect(leer('Bancolombia: Tu clave dinamica es 123456. No la compartas.')).toHaveProperty('error');
    expect(normalizarMensajeBancolombia({}, ahora)).toEqual({ error: 'Falta el texto del mensaje de Bancolombia', motivo: 'pedir' });
  });

  it('distingue lo que se ignora, lo que se omite y lo que hay que preguntar', () => {
    expect(leer('Bancolombia: Tu clave dinamica es 123456. No la compartas.')).toMatchObject({ motivo: 'ignorar' });
    expect(leer('Bancolombia: Haz tu compra con tu tarjeta y gana $50.000 en bonos.')).toMatchObject({ motivo: 'ignorar' });
    expect(leer('Bancolombia: Retiraste $100.000,00 en BOGOTA CALLE 72.')).toMatchObject({ motivo: 'omitir' });
    expect(leer('Bancolombia: Compraste en EXITO con tu T.Deb *1234.')).toMatchObject({ motivo: 'pedir' });
  });

  it('sin fecha legible o con una fecha futura usa el día de hoy en Bogotá', () => {
    expect(leer('Bancolombia: Compraste $9.000 en PANADERIA.')).toEqual({ cuerpo: expect.objectContaining({ fecha: '2026-12-03' }) });
    expect(leer('Bancolombia: Compraste $9.000 en PANADERIA el 25/12/2026.')).toEqual({ cuerpo: expect.objectContaining({ fecha: '2026-12-03' }) });
  });

  it('el mismo SMS siempre da el mismo id, para que reenviarlo no duplique', () => {
    const sms = 'Bancolombia: Compraste $9.000 en PANADERIA el 02/12/2026 a las 07:10.';
    expect(idDesdeClaveIdempotencia('u1', 'sms', sms, 'bancolombia')).toBe(idDesdeClaveIdempotencia('u1', 'sms', sms, 'bancolombia'));
    expect(idDesdeClaveIdempotencia('u1', 'sms', sms, 'bancolombia')).not.toBe(idDesdeClaveIdempotencia('u1', 'sms', sms, 'nequi'));
  });
});

describe('seleccionarCuentaDeBanco', () => {
  const base = { clase_cuenta: null, archived_at: null };
  it('asocia solo cuando hay una única cuenta o tarjeta del banco', () => {
    const cuentas = [
      { ...base, id: 'a', nombre: 'Bancolombia Ahorros', tipo: 'cuenta' },
      { ...base, id: 't', nombre: 'Visa Bancolombia', tipo: 'tarjeta' },
      { ...base, id: 'n', nombre: 'Nequi', tipo: 'cuenta' },
    ];
    expect(seleccionarCuentaDeBanco(cuentas, /bancolombia/i, 'cuenta')?.id).toBe('a');
    expect(seleccionarCuentaDeBanco(cuentas, /bancolombia/i, 'tarjeta')?.id).toBe('t');
    expect(seleccionarCuentaDeBanco([...cuentas, { ...base, id: 'b', nombre: 'Bancolombia Corriente', tipo: 'cuenta' }], /bancolombia/i, 'cuenta')).toBeNull();
    expect(seleccionarCuentaDeBanco([{ ...base, id: 'x', nombre: 'Bancolombia', tipo: 'cuenta', archived_at: '2026-01-01' }], /bancolombia/i, 'cuenta')).toBeNull();
  });
});

describe('resolverCategoria', () => {
  const propias = [{ id: 'cat-mascotas', nombre: 'Mascotas 🐶' }];
  it('acepta la clave, el nombre, el nombre con emoji y sin tilde', () => {
    expect(resolverCategoria('comida')).toBe('comida');
    expect(resolverCategoria('🍔 Comida')).toBe('comida');
    expect(resolverCategoria('Educación')).toBe('educacion');
    expect(resolverCategoria('EDUCACION')).toBe('educacion');
    expect(resolverCategoria('📦 Otros')).toBe('otros');
  });

  it('reconoce las categorías propias por su nombre', () => {
    expect(resolverCategoria('mascotas', propias)).toBe('cat-mascotas');
  });

  it('deduce por palabras conocidas y devuelve null si no hay pista', () => {
    expect(resolverCategoria('restaurante')).toBe('comida');
    expect(resolverCategoria('cosa rara')).toBeNull();
    expect(resolverCategoria('')).toBeNull();
    expect(resolverCategoria(42)).toBeNull();
  });
});

describe('categoriaPorHistorial', () => {
  it('reutiliza la categoría que ese comercio ya tuvo', () => {
    const historial = [{ description: 'Tostao Calle 72', category: 'comida', kind: 'gasto' }];
    expect(categoriaPorHistorial('TOSTAO CALLE 72', historial)).toBe('comida');
  });

  it('aprende palabra por palabra cuando el comercio exacto no aparece', () => {
    const historial = [
      { description: 'Agrocampo Norte', category: 'cat-mascotas', kind: 'gasto' },
      { description: 'Agrocampo Sur', category: 'cat-mascotas', kind: 'gasto' },
    ];
    expect(categoriaPorHistorial('AGROCAMPO CENTRO', historial)).toBe('cat-mascotas');
  });

  it('ignora ingresos y devuelve null sin evidencia', () => {
    expect(categoriaPorHistorial('Empresa SAS', [{ description: 'Empresa SAS', category: 'ingreso', kind: 'ingreso' }])).toBeNull();
    expect(categoriaPorHistorial('Nuevo', [])).toBeNull();
  });
});

describe('normalizarTipo', () => {
  it('acepta mayúsculas y sinónimos', () => {
    expect(normalizarTipo('Gasto')).toBe('gasto');
    expect(normalizarTipo('INGRESO')).toBe('ingreso');
    expect(normalizarTipo('egreso')).toBe('gasto');
    expect(normalizarTipo('entrada')).toBe('ingreso');
    expect(normalizarTipo('')).toBeUndefined();
    expect(normalizarTipo('transferencia')).toBeNull();
  });
});

describe('mensajes para la notificación del Atajo', () => {
  const datos = { tipo: 'gasto' as const, monto: 24000, comercio: 'Éxito', categoria: '🥑 Mercado', cuenta: 'Bancolombia' };
  it('dice si quedó guardado, cuánto, dónde y en qué categoría', () => {
    expect(mensajeDeRegistro(datos, 'guardado')).toBe('✅ Anotado en LukApp: Gasto de $24.000 en Éxito · 🥑 Mercado · Bancolombia');
    expect(mensajeDeRegistro({ ...datos, tipo: 'ingreso', cuenta: null }, 'repetido')).toBe('ℹ️ Ya estaba en LukApp: Ingreso de $24.000 de Éxito · 🥑 Mercado');
    expect(mensajeDeRegistro(datos, 'prueba')).toMatch(/^🧪 Prueba correcta \(no se guardó\)/);
    expect(mensajeDeError('Falta el comercio')).toBe('⚠️ LukApp no anotó el movimiento: Falta el comercio');
  });

  it('nombra categorías base con emoji y las propias por su nombre', () => {
    expect(nombreDeCategoria('mercado')).toBe('🥑 Mercado');
    expect(nombreDeCategoria('cat-x', [{ id: 'cat-x', nombre: 'Mascotas' }])).toBe('Mascotas');
    expect(nombreDeCategoria('cat-borrada')).toBe('Otra categoría');
  });
});

describe('movimientoDesdeAtajo con lo que pide el atajo manual', () => {
  const AHORA = new Date('2026-12-03T20:00:00Z');
  it('acepta «lugar» y «precio» como los pregunta el atajo', () => {
    const r = movimientoDesdeAtajo({ precio: '32.500', lugar: 'Crepes & Waffles' }, 'u1', AHORA);
    expect(r).toEqual({ fila: expect.objectContaining({ amount_cop: 32500, description: 'Crepes & Waffles' }) });
  });

  it('respeta la categoría resuelta por quien llama, también en ingresos', () => {
    expect(movimientoDesdeAtajo({ monto: 5000, comercio: 'X' }, 'u1', AHORA, { categoria: 'salud' })).toEqual({ fila: expect.objectContaining({ category: 'salud' }) });
    expect(movimientoDesdeAtajo({ monto: 5000, comercio: 'X', tipo: 'Ingreso' }, 'u1', AHORA, { categoria: 'cat-x' })).toEqual({ fila: expect.objectContaining({ kind: 'ingreso', category: 'cat-x' }) });
  });
});

describe('pareceAvisoDelBanco', () => {
  it('reconoce los avisos reales de Bancolombia', () => {
    for (const aviso of [
      'Bancolombia: Compraste COP45.000,00 en EXITO CALLE 80 con tu T.Deb *1234, el 03/12/2026 a las 16:25.',
      'Bancolombia le informa Compra por $45.000,00 en EXITO CALLE 80 16:25. 02/12/2026 T.Cred *1234.',
      '  BANCOLOMBIA: Recibiste una transferencia por $200,000.00 de MARIA PEREZ',
      '85540: Bancolombia: Pagaste $120.000,00 a CLARO desde tu producto *1234 el 03/12/2026',
    ]) expect(pareceAvisoDelBanco(aviso)).toBe(true);
  });

  it('descarta una conversación que solo nombra al banco', () => {
    expect(pareceAvisoDelBanco('Oye, ¿ya me pagaste los $20.000? Te paso mi Bancolombia')).toBe(false);
    expect(pareceAvisoDelBanco('Mañana te transferiste a Bancolombia lo del arriendo, $800.000')).toBe(false);
  });
});

describe('buscarGemelo', () => {
  const banco = { id: 'b', cuenta_id: 'cuenta-1' };
  const sinCuenta = { id: 'a', cuenta_id: null };

  it('Apple Pay se junta con el aviso del banco, nunca con otro pago de Apple Pay', () => {
    expect(buscarGemelo('apple_pay', null, [sinCuenta, banco])).toBe(banco);
    expect(buscarGemelo('apple_pay', null, [sinCuenta])).toBeNull();
  });

  it('el aviso del banco se junta con uno sin cuenta, nunca con otro del banco', () => {
    expect(buscarGemelo('bancolombia', 'cuenta-1', [banco, sinCuenta])).toBe(sinCuenta);
    expect(buscarGemelo('nequi', 'cuenta-2', [banco])).toBeNull();
  });

  it('sin cuenta resuelta o desde el atajo manual no adivina', () => {
    expect(buscarGemelo('bancolombia', null, [sinCuenta])).toBeNull();
    expect(buscarGemelo('manual', null, [banco, sinCuenta])).toBeNull();
  });
});
