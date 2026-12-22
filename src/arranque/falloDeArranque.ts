/**
 * Lo que se ve si el código de LukApp no llegó a descargarse (sin señal, o justo
 * cuando salía una versión nueva). Sin React, porque puede ser lo que faltó.
 *
 * La portada y las páginas públicas se dejan como están: su HTML ya se lee y sus
 * enlaces funcionan sin JavaScript. En la app no hay nada debajo, solo la espera.
 */
export const avisarFalloDeArranque = (): void => {
  // `es-app` es lo que esconde la portada en index.html: sin esa clase, debajo
  // hay una página que se puede leer.
  if (!document.documentElement.classList.contains('es-app')) return;
  const raiz = document.getElementById('root');
  if (!raiz) return;

  const caja = document.createElement('main');
  caja.className = 'arranque-fallo';
  caja.setAttribute('role', 'alert');

  const titulo = document.createElement('h1');
  titulo.textContent = 'No pudimos abrir LukApp';
  const texto = document.createElement('p');
  texto.textContent = 'Revisa tu conexión y vuelve a intentarlo. Tus datos guardados siguen intactos.';
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.textContent = 'Volver a intentar';
  boton.addEventListener('click', () => window.location.reload());

  caja.append(titulo, texto, boton);
  raiz.replaceChildren(caja);
};
