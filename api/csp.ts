/**
 * Recibe lo que el navegador reporta cuando algo de la página no cumple la
 * política de contenido (Content-Security-Policy-Report-Only de vercel.json).
 *
 * La política está solo en modo reporte: no bloquea nada. Estos avisos dicen
 * qué tendría que permitir antes de pasarla a obligatoria. Quedan en los logs
 * de la función en Vercel; no se guardan en la base.
 *
 * De cada URL queda el origen y la ruta. La consulta se descarta porque puede
 * traer el código de un inicio de sesión.
 */
export const config = { runtime: 'edge' };

/** Un reporte legítimo cabe de sobra; más que esto es basura o abuso. */
const MAX_BYTES = 8192;
const MAX_REPORTES_POR_ENVIO = 10;

export type ReporteCsp = {
  directiva: string;
  bloqueado: string;
  pagina: string;
  archivo: string | null;
  linea: number | null;
};

const texto = (valor: unknown): string => (typeof valor === 'string' ? valor : '');

/** Origen y ruta; sin consulta ni fragmento. Palabras como «inline» o «eval» pasan tal cual. */
export const sinConsulta = (valor: string): string => {
  if (!valor) return '';
  try {
    const url = new URL(valor);
    if (url.protocol === 'data:' || url.protocol === 'blob:') return url.protocol;
    return `${url.origin}${url.pathname}`.slice(0, 300);
  } catch {
    return valor.slice(0, 60);
  }
};

const uno = (crudo: Record<string, unknown>): ReporteCsp | null => {
  // report-uri manda guiones («violated-directive»); Reporting API, camelCase.
  const directiva = texto(crudo['effective-directive']) || texto(crudo.effectiveDirective)
    || texto(crudo['violated-directive']) || texto(crudo.violatedDirective);
  if (!directiva) return null;
  const linea = crudo['line-number'] ?? crudo.lineNumber;
  return {
    directiva: directiva.slice(0, 60),
    bloqueado: sinConsulta(texto(crudo['blocked-uri']) || texto(crudo.blockedURL)),
    pagina: sinConsulta(texto(crudo['document-uri']) || texto(crudo.documentURL)),
    archivo: sinConsulta(texto(crudo['source-file']) || texto(crudo.sourceFile)) || null,
    linea: typeof linea === 'number' && Number.isFinite(linea) ? linea : null,
  };
};

/** Acepta el formato de report-uri y el de Reporting API. */
export const leerReportesCsp = (cuerpo: unknown): ReporteCsp[] => {
  const crudos: unknown[] = Array.isArray(cuerpo)
    ? cuerpo.filter((r) => r && typeof r === 'object' && (r as { type?: unknown }).type === 'csp-violation')
      .map((r) => (r as { body?: unknown }).body)
    : [cuerpo && typeof cuerpo === 'object' ? (cuerpo as { 'csp-report'?: unknown })['csp-report'] : null];
  return crudos
    .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object')
    .slice(0, MAX_REPORTES_POR_ENVIO)
    .map(uno)
    .filter((r): r is ReporteCsp => r !== null);
};

const listo = () => new Response(null, { status: 204 });

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  let crudo: string;
  try {
    crudo = await req.text();
  } catch {
    return listo();
  }
  if (crudo.length > MAX_BYTES) return listo();
  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(crudo);
  } catch {
    return listo();
  }
  for (const reporte of leerReportesCsp(cuerpo)) console.warn('[csp]', JSON.stringify(reporte));
  return listo();
}
