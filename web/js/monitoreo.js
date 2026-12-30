// Avisa a ITIA si el portal truena en el navegador de alguien. Solo manda el tipo de error, el archivo y la pantalla.
import { api, getToken, enDemo } from './api.js';
let enviados = 0; const vistos = new Set();
export function vigilarErrores(contexto) {
  const mandar = (error, donde) => {
    if (enDemo() || !getToken() || enviados >= 5 || vistos.has(error + donde)) return;
    vistos.add(error + donde); enviados++;
    api('/error-cliente', { method: 'POST', body: { error, donde, ...contexto() } }).catch(() => {});
  };
  const lugar = (pila) => String(pila || '').match(/js\/[\w/]+\.js:\d+/)?.[0] || '';
  window.addEventListener('error', (e) => { if (e.filename?.startsWith(location.origin)) mandar(e.error?.name || 'Error', lugar(e.error?.stack) || `${e.filename.split('/').pop()}:${e.lineno}`); });
  // Solo fallas del código: un aviso del servidor o quedarse sin internet no lo es
  window.addEventListener('unhandledrejection', (e) => { const n = e.reason?.name; if (['TypeError', 'ReferenceError', 'RangeError', 'SyntaxError'].includes(n) && !/fetch|network|load failed/i.test(e.reason.message)) mandar(n, lugar(e.reason.stack)); });
}
