// App instalable (PWA) y novedades por versión.
// - Android / Chrome / Edge: el botón «Instalar app» abre el diálogo nativo de instalación.
// - iPhone / iPad: Safari no tiene ese diálogo; se muestran los pasos de «Agregar a inicio».
// - El service worker (sw.js) siempre pide la versión más reciente a la red, así que la app abre actualizada.
import { esc, icon, modal, toast, fmtFecha } from './util.js';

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
      <li>O abre el menú <b>⋮</b> y elige <b>«Instalar Choferes Tamez»</b>.</li>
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
