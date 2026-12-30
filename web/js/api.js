// Cliente de la API (/api/* lo sirve CloudFront → Lambda; mismo dominio, sin CORS).
import { CLIENTE } from './cliente.js'; // lo genera deploy.sh con los datos de cliente/cliente.json
const BASE = window.API_BASE || '/api';
// Modo demo (solo rol DEV): si está activo, todo se resuelve en el navegador con datos ficticios y nada llega al servidor.
let demo = null;
export const enDemo = () => !!demo;
export const usarDemo = (modulo) => { demo = modulo; };
/** Nombres que se muestran: en el demo no aparece el aliado real. */
export const marca = () => (demo ? { portal: 'Choferes Demo', empresa: 'Tu Empresa', archivo: 'Demo' } : CLIENTE);
let token = null;
try { token = localStorage.getItem('token'); } catch {}

export const getToken = () => token;
export function setToken(t) {
  token = t;
  try { t ? localStorage.setItem('token', t) : localStorage.removeItem('token'); } catch {}
}

export async function api(path, { method = 'GET', body } = {}) {
  if (demo) return demo.responder(path, method, body);
  const res = await fetch(BASE + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (res.status === 401 && path !== '/login') {
    setToken(null);
    window.dispatchEvent(new CustomEvent('sesion-expirada'));
  }
  if (data.codigo === 'suspendido') window.dispatchEvent(new CustomEvent('suspendido'));
  if (!res.ok) throw Object.assign(new Error(data.error || `Error ${res.status}`), { codigo: data.codigo });
  return data;
}
