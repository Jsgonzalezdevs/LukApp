import { generateKeyPairSync } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  configuracionReportesPlay,
  decodificarCsvPlay,
  elegirArchivosInstalaciones,
  leerCsv,
  leerDescargasPlay,
  normalizarBucket,
  resumirInstalacionesPlay,
} from './descargasPlay';
import { reiniciarCacheTokenGoogle } from './googlePlay';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const cuenta = {
  client_email: 'lukapp@lukapp-app.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
};
const config = { cuenta, paquete: 'lukApp.App', bucket: 'pubsite_prod_rev_0123456789' };

/** Así llegan de Google: UTF-16LE con BOM. */
const utf16 = (texto: string): Uint8Array => {
  const cuerpo = Buffer.from(texto, 'utf16le');
  return new Uint8Array(Buffer.concat([Buffer.from([0xff, 0xfe]), cuerpo]));
};

const CSV_NOVIEMBRE = [
  'Date,Package Name,Daily Device Installs,Daily Device Uninstalls,Daily Device Upgrades,Total User Installs,Daily User Installs,Daily User Uninstalls,Active Device Installs,Install events,Update events,Uninstall events',
  '2026-11-29,lukApp.App,4,1,0,118,3,1,90,4,2,1',
  '2026-11-30,lukApp.App,6,0,1,124,6,0,95,6,1,0',
].join('\n');

const CSV_DICIEMBRE = [
  'Date,Package Name,Daily Device Installs,Daily Device Uninstalls,Daily Device Upgrades,Total User Installs,Daily User Installs,Daily User Uninstalls,Active Device Installs,Install events,Update events,Uninstall events',
  '2026-12-01,lukApp.App,9,2,0,133,9,2,101,9,0,2',
].join('\r\n');

afterEach(() => reiniciarCacheTokenGoogle());

describe('configuración', () => {
  it('acepta el URI tal como lo copia Play Console o solo el nombre', () => {
    expect(normalizarBucket('gs://pubsite_prod_rev_0123456789/')).toBe('pubsite_prod_rev_0123456789');
    expect(normalizarBucket('  pubsite_prod_rev_0123456789  ')).toBe('pubsite_prod_rev_0123456789');
    expect(normalizarBucket('gs://pubsite_prod_rev_01/stats/installs')).toBe('pubsite_prod_rev_01');
    expect(normalizarBucket('')).toBeNull();
    expect(normalizarBucket('https://evil.example/x?y')).toBeNull();
  });

  it('dice qué variable falta', () => {
    expect(configuracionReportesPlay({})).toEqual({ listo: false, falta: 'GOOGLE_PLAY_BUCKET_REPORTES' });
    expect(configuracionReportesPlay({ GOOGLE_PLAY_BUCKET_REPORTES: 'gs://pubsite_prod_rev_1/' }))
      .toEqual({ listo: false, falta: 'GOOGLE_PLAY_SERVICE_ACCOUNT_JSON' });
    const listo = configuracionReportesPlay({
      GOOGLE_PLAY_BUCKET_REPORTES: 'gs://pubsite_prod_rev_1/',
      GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: JSON.stringify(cuenta),
    });
    expect(listo).toMatchObject({ listo: true, config: { bucket: 'pubsite_prod_rev_1', paquete: 'lukApp.App' } });
  });
});

describe('lectura de los CSV', () => {
  it('decodifica UTF-16 con y sin marca, y UTF-8', () => {
    expect(decodificarCsvPlay(utf16('Date,Total\n'))).toBe('Date,Total\n');
    expect(decodificarCsvPlay(new Uint8Array(Buffer.from('Date,Total\n', 'utf16le')))).toBe('Date,Total\n');
    const be = Buffer.from('Da', 'utf16le').swap16();
    expect(decodificarCsvPlay(new Uint8Array(Buffer.concat([Buffer.from([0xfe, 0xff]), be])))).toBe('Da');
    expect(decodificarCsvPlay(new Uint8Array(Buffer.from('﻿Date,Total', 'utf8')))).toBe('Date,Total');
  });

  it('lee comillas, comas dentro de comillas y busca columnas por nombre', () => {
    expect(leerCsv('Date,"Package, Name",X\n2026-12-01,"a ""b"", c",3\n\n')).toEqual([
      { date: '2026-12-01', 'package, name': 'a "b", c', x: '3' },
    ]);
  });

  it('resume el general: total y activos del último día, instalaciones por día', () => {
    expect(resumirInstalacionesPlay(leerCsv(`${CSV_NOVIEMBRE}\n${CSV_DICIEMBRE.split('\r\n')[1]}`))).toEqual({
      totalUsuarios: 133,
      dispositivosActivos: 101,
      ultimaFecha: '2026-12-01',
      porDia: [
        { fecha: '2026-11-29', instalaciones: 3, desinstalaciones: 1 },
        { fecha: '2026-11-30', instalaciones: 6, desinstalaciones: 0 },
        { fecha: '2026-12-01', instalaciones: 9, desinstalaciones: 2 },
      ],
    });
  });

  it('suma por día el reporte de países y tolera nombres viejos de columnas', () => {
    const filas = leerCsv([
      'Date,Package Name,Country,Current Device Installs,Daily Device Installs,Daily Device Uninstalls',
      '2026-12-01,lukApp.App,CO,80,5,1',
      '2026-12-01,lukApp.App,MX,3,1,0',
    ].join('\n'));
    expect(resumirInstalacionesPlay(filas)).toEqual({
      totalUsuarios: null,
      dispositivosActivos: 83,
      ultimaFecha: '2026-12-01',
      porDia: [{ fecha: '2026-12-01', instalaciones: 6, desinstalaciones: 1 }],
    });
  });

  it('elige los dos meses más recientes, el general si existe y si no el de países', () => {
    expect(elegirArchivosInstalaciones([
      'stats/installs/installs_lukApp.App_202610_overview.csv',
      'stats/installs/installs_lukApp.App_202611_country.csv',
      'stats/installs/installs_lukApp.App_202612_overview.csv',
      'stats/installs/installs_lukApp.App_202612_country.csv',
      'stats/installs/installs_otra.app_202612_overview.csv',
      'stats/crashes/crashes_lukApp.App_202612_overview.csv',
    ], 'lukApp.App')).toEqual([
      'stats/installs/installs_lukApp.App_202611_country.csv',
      'stats/installs/installs_lukApp.App_202612_overview.csv',
    ]);
  });
});

describe('leerDescargasPlay', () => {
  const respuestaJson = (cuerpo: unknown, status = 200) =>
    new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });

  it('pide un token de solo lectura, lista el bucket y baja los dos meses', async () => {
    const fetchFalso = vi.fn(async (entrada: string | URL | Request) => {
      const url = String(entrada);
      if (url.startsWith('https://oauth2.googleapis.com/')) return respuestaJson({ access_token: 'ya29.storage', expires_in: 3600 });
      if (url.includes('/o?')) {
        return respuestaJson({ items: [
          { name: 'stats/installs/installs_lukApp.App_202611_overview.csv' },
          { name: 'stats/installs/installs_lukApp.App_202612_overview.csv' },
        ] });
      }
      if (url.includes('202611')) return new Response(utf16(CSV_NOVIEMBRE));
      return new Response(utf16(CSV_DICIEMBRE));
    });

    const resumen = await leerDescargasPlay(config, fetchFalso as unknown as typeof fetch);
    expect(resumen.totalUsuarios).toBe(133);
    expect(resumen.porDia).toHaveLength(3);
    expect(resumen.archivos).toHaveLength(2);

    const [, opcionesToken] = fetchFalso.mock.calls[0] as unknown as [string, RequestInit];
    const assertion = new URLSearchParams(String(opcionesToken.body)).get('assertion')!;
    const reclamos = JSON.parse(Buffer.from(assertion.split('.')[1], 'base64url').toString());
    expect(reclamos.scope).toBe('https://www.googleapis.com/auth/devstorage.read_only');

    const lista = String(fetchFalso.mock.calls[1][0]);
    expect(lista).toContain('https://storage.googleapis.com/storage/v1/b/pubsite_prod_rev_0123456789/o?');
    expect(lista).toContain('prefix=stats%2Finstalls%2F');
    expect(String(fetchFalso.mock.calls[2][0])).toContain('/o/stats%2Finstalls%2Finstalls_lukApp.App_202611_overview.csv?alt=media');
  });

  it('explica qué permiso falta cuando Google responde 403', async () => {
    const fetchFalso = vi.fn(async (entrada: string | URL | Request) =>
      String(entrada).startsWith('https://oauth2.googleapis.com/')
        ? respuestaJson({ access_token: 'ya29.storage', expires_in: 3600 })
        : respuestaJson({ error: 'forbidden' }, 403));
    await expect(leerDescargasPlay(config, fetchFalso as unknown as typeof fetch))
      .rejects.toMatchObject({ status: 403, message: expect.stringContaining('descargar informes masivos') });
  });
});
