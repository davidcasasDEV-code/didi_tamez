// App instalable (PWA) y novedades por versión.
// - Android / Chrome / Edge: el botón «Instalar app» abre el diálogo nativo de instalación.
// - iPhone / iPad: Safari no tiene ese diálogo; se muestran los pasos de «Agregar a inicio».
// - El service worker (sw.js) siempre pide la versión más reciente a la red, así que la app abre actualizada.
import { esc, icon, modal, toast, fmtFecha } from './util.js';
import { api, marca } from './api.js';

let avisoInstalar = null; // evento beforeinstallprompt guardado para usarlo cuando la persona toque el botón

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  avisoInstalar = e;
  document.dispatchEvent(new Event('pwa-cambio'));
});
window.addEventListener('appinstalled', () => {
  avisoInstalar = null;
  toast('App instalada. Ya la encuentras en tu pantalla de inicio.');
  document.dispatchEvent(new Event('pwa-cambio'));
});

export const enApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const esIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const esAndroid = () => /android/i.test(navigator.userAgent);

/** Botón «Instalar app»; vacío si ya se abrió como app instalada. */
export function botonInstalar(clase = 'btn sm', id = 'binstalar') {
  if (enApp()) return '';
  return `<button class="${clase}" id="${id}" type="button">${icon('phoneapp')} Instalar app</button>`;
}

export async function instalarApp() {
  if (avisoInstalar) {
    const ev = avisoInstalar; avisoInstalar = null;
    ev.prompt();
    try { await ev.userChoice; } catch { /* la persona cerró el diálogo */ }
    return;
  }
  let pasos;
  if (esIOS()) {
    pasos = `<ol class="pasos">
      <li>Abre este portal en <b>Safari</b>.</li>
      <li>Toca el botón <b>Compartir</b> ${icon('share')} (abajo en iPhone, arriba en iPad).</li>
      <li>Desliza y elige <b>«Agregar a inicio»</b>.</li>
      <li>Toca <b>Agregar</b>. El ícono queda en tu pantalla como cualquier app.</li></ol>`;
  } else if (esAndroid()) {
    pasos = `<ol class="pasos">
      <li>Abre este portal en <b>Chrome</b>.</li>
      <li>Toca el menú <b>⋮</b> (arriba a la derecha).</li>
      <li>Elige <b>«Instalar app»</b> o <b>«Agregar a la pantalla principal»</b>.</li>
      <li>Confirma con <b>Instalar</b>.</li></ol>`;
  } else {
    pasos = `<ol class="pasos">
      <li>En <b>Chrome</b> o <b>Edge</b>, busca el ícono de instalar ${icon('down')} al final de la barra de direcciones.</li>
      <li>O abre el menú <b>⋮</b> y elige <b>«Instalar ${esc(marca().portal)}»</b>.</li>
      <li>En el celular, abre esta misma dirección para instalarla ahí.</li></ol>`;
  }
  modal(`<h2>${icon('phoneapp')} Instalar la app</h2>
    <p class="muted">Queda como un ícono en tu celular, se abre a pantalla completa y siempre trae la versión más reciente.</p>
    ${pasos}
    <div class="actions"><button class="btn primary" data-close>Entendido</button></div>`);
}

/** Conecta los botones «Instalar app» que haya en pantalla (y los esconde si ya es app). */
export function conectarInstalar(root = document) {
  root.querySelectorAll('#binstalar, #binstalar2, #binstalar3, [data-instalar]').forEach((b) => {
    if (enApp()) { b.remove(); return; }
    b.onclick = instalarApp;
  });
}
document.addEventListener('pwa-cambio', () => conectarInstalar());

// ---------------------------------------------------------------- service worker
export function registrarSW() {
  if (!('serviceWorker' in navigator) || !/^https:|^http:\/\/(localhost|127\.0\.0\.1)/.test(location.href)) return;
  navigator.serviceWorker.register('sw.js').catch(() => { /* sin SW el portal funciona igual */ });
}

// ---------------------------------------------------------------- avisos (notificaciones push)
// En iPhone solo funcionan con la app instalada (iOS 16.4+); en Android y computadora, desde el navegador.
const soportaPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** 'activos' | 'inactivos' | 'bloqueados' | 'instalar' (iPhone sin instalar) | 'no' (navegador sin soporte) */
export async function estadoAvisos() {
  if (esIOS() && !enApp()) return 'instalar';
  if (!soportaPush()) return 'no';
  if (Notification.permission === 'denied') return 'bloqueados';
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    return sub && Notification.permission === 'granted' ? 'activos' : 'inactivos';
  } catch { return 'inactivos'; }
}

const b64uABytes = (s) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };

export async function activarAvisos() {
  const est = await estadoAvisos();
  if (est === 'instalar') {
    modal(`<h2>${icon('bell')} Avisos en iPhone</h2><p>En iPhone los avisos solo llegan a la app instalada. Primero instálala y ábrela desde el ícono de tu pantalla de inicio; luego activa los avisos desde ahí.</p>
      <div class="actions"><button class="btn" data-close>Cerrar</button><button class="btn primary" id="ai">${icon('phoneapp')} Cómo instalarla</button></div>`).el.querySelector('#ai').onclick = (e) => { e.target.closest('.modal').querySelector('[data-close]').click(); instalarApp(); };
    return;
  }
  if (est === 'no') { toast('Este navegador no permite avisos. Usa Chrome, Edge o la app instalada.', { tipo: 'err', ms: 6000 }); return; }
  if (est === 'bloqueados') { toast('Los avisos están bloqueados para este sitio. Actívalos en los permisos del navegador o del celular.', { tipo: 'err', ms: 7000 }); return; }
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') { toast('No se activaron los avisos.', { tipo: 'err' }); return; }
  try {
    const reg = await navigator.serviceWorker.ready;
    const { clave } = await api('/push/clave');
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uABytes(clave) });
    const dispositivo = `${esIOS() ? 'iPhone/iPad' : esAndroid() ? 'Android' : 'Computadora'}${enApp() ? ' (app)' : ''}`;
    await api('/push/suscribir', { method: 'POST', body: { suscripcion: sub.toJSON(), dispositivo } });
    try { localStorage.setItem('avisos_preguntado', '1'); } catch {}
    toast('Avisos activados. Te mandamos uno de prueba.');
    api('/push/prueba', { method: 'POST' }).catch(() => {});
  } catch (e) { toast('No se pudieron activar los avisos: ' + e.message, { tipo: 'err', ms: 6000 }); }
  document.dispatchEvent(new Event('avisos-cambio'));
}

export async function desactivarAvisos() {
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) { await api('/push/baja', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {}); await sub.unsubscribe(); }
    toast('Avisos desactivados en este dispositivo.');
  } catch (e) { toast(e.message, { tipo: 'err' }); }
  document.dispatchEvent(new Event('avisos-cambio'));
}

/** Pinta el botón de avisos en `el` según el estado del dispositivo. */
export async function pintarBotonAvisos(el, clase = 'btn sm') {
  if (!el) return;
  const est = await estadoAvisos();
  if (est === 'no') { el.innerHTML = ''; return; }
  const activos = est === 'activos';
  el.innerHTML = `<button class="${clase}" type="button">${icon(activos ? 'bellOff' : 'bell')} ${activos ? 'Desactivar avisos' : 'Activar avisos'}</button>`;
  el.firstChild.onclick = activos ? desactivarAvisos : activarAvisos;
}
document.addEventListener('avisos-cambio', () => document.querySelectorAll('[data-avisos]').forEach((x) => pintarBotonAvisos(x, x.dataset.avisos)));

/** Una sola vez, al abrir la app instalada: invita a activar los avisos. */
export async function invitarAvisos() {
  let ya = null; try { ya = localStorage.getItem('avisos_preguntado'); } catch {}
  if (ya || !enApp() || (await estadoAvisos()) !== 'inactivos') return;
  try { localStorage.setItem('avisos_preguntado', '1'); } catch {}
  toast('¿Quieres que te avisemos cuando haya una versión nueva?', { accion: 'Activar avisos', onAccion: activarAvisos, ms: 15000 });
}

// ---------------------------------------------------------------- novedades
let novedades = null;
export async function cargarNovedades() {
  try {
    const r = await fetch('novedades.json', { cache: 'no-store' });
    if (r.ok) novedades = await r.json();
  } catch { /* sin conexión */ }
  return novedades || [];
}
export const versionActual = () => novedades?.[0]?.version || '';

const cmpVer = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
};

function bloque(n) {
  return `<div class="nov">
    <div class="nov-h"><span class="badge b-brand">v${esc(n.version)}</span><b>${esc(n.titulo || '')}</b><span class="muted small">${esc(fmtFecha(n.fecha + 'T12:00:00'))}</span></div>
    <ul>${(n.cambios || []).map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>`;
}

/** Historial completo de versiones. */
export async function verNovedades() {
  const lista = novedades || await cargarNovedades();
  modal(`<h2>${icon('spark')} Novedades del portal</h2>
    <p class="muted">Versión actual: <b>v${esc(versionActual())}</b></p>
    <div class="nov-lista">${lista.map(bloque).join('')}</div>
    <div class="actions"><button class="btn primary" data-close>Cerrar</button></div>`, { wide: true });
}

/** Si se publicó una versión que esta persona no ha visto, le muestra qué se agregó. */
export async function avisarNovedades() {
  const lista = await cargarNovedades();
  const actual = versionActual(); if (!actual) return;
  let vista = null; try { vista = localStorage.getItem('version_vista'); } catch {}
  try { localStorage.setItem('version_vista', actual); } catch {}
  if (!vista || cmpVer(actual, vista) <= 0) return; // primera vez en este dispositivo o ya la vio
  const nuevas = lista.filter((n) => cmpVer(n.version, vista) > 0);
  modal(`<h2>${icon('spark')} ¡Hay una versión nueva!</h2>
    <p class="muted">El portal se actualizó a la <b>v${esc(actual)}</b>. Esto es lo que se agregó:</p>
    <div class="nov-lista">${nuevas.map(bloque).join('')}</div>
    <div class="actions"><button class="btn primary" data-close>Entendido</button></div>`, { wide: true });
}
