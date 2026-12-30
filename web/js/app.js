// Shell de la aplicación: sesión, estado global, navegación y sincronización en tiempo (casi) real.
import { api, getToken, setToken, enDemo, usarDemo, marca } from './api.js';
import { $, $$, esc, icon, avatar, toast, modal, hace } from './util.js';
import { derivar } from './logic.js';
import { renderDashboard } from './views/dashboard.js';
import { renderChoferes } from './views/choferes.js';
import { renderReclutamiento } from './views/reclutamiento.js';
import { renderMensajes } from './views/mensajes.js';
import { renderResumen } from './views/resumen.js';
import { cargarEstadoWa, MENSAJERIA_ACTIVA } from './wa.js';
import { renderActividad } from './views/actividad.js';
import { renderImportar } from './views/importar.js';
import { renderAdmin } from './views/admin.js';
import { renderSistema } from './views/sistema.js';
import { renderGanancias } from './views/ganancias.js';
import { renderBloqueados } from './views/bloqueados.js';
import { pantallaSuspendido } from './views/suscripcion.js';
import { renderActivar } from './views/activar.js';
import { vigilarErrores } from './monitoreo.js';
import { abrirChofer, refrescarDrawer } from './views/chofer.js';
import { renderContacto, abrirContacto } from './views/contacto.js';
import { botonInstalar, conectarInstalar, registrarSW, avisarNovedades, cargarNovedades, verNovedades, versionActual, invitarAvisos } from './pwa.js';

const POLL_MS = 20000;

export const S = {
  data: null,        // respuesta de /bootstrap
  d: new Map(),      // derivados por chofer
  yo: null,
  version: -1,
  sincronizado: null,
  ui: { filtros: null, sel: new Set(), pagina: 0, orden: null },
};
export const esAdmin = () => S.yo?.rol === 'admin';
/** Dueño del sistema (ITIA): solo ve Sistema, Actividad y Contacto; el servidor no le envía datos. */
export const esDev = () => S.yo?.rol === 'dev';
export const ROL = { admin: 'Administrador', reclutador: 'Reclutador', dev: 'DEV · ITIA' };
export const usuarioNombre = (u) => S.data?.usuarios.find((x) => x.usuario === u)?.nombre || u || 'Sin asignar';

const VISTAS = {
  sistema: { label: 'Sistema', icon: 'gear', render: renderSistema, dev: true },
  dashboard: { label: 'Inicio', icon: 'home', render: renderDashboard },
  resumen: { label: 'Resumen semanal', corto: 'Resumen', icon: 'note', render: renderResumen },
  choferes: { label: 'Asignaciones', corto: 'Asignados', icon: 'car', render: renderChoferes },
  reclutamiento: { label: 'Reclutamiento', corto: 'Reclutas', icon: 'users', render: renderReclutamiento },
  bloqueados: { label: 'Bloqueados', icon: 'lock', render: renderBloqueados, movil: false },
  ganancias: { label: 'Ganancias', icon: 'money', render: renderGanancias, admin: true },
  mensajes: { label: 'Mensajes', corto: 'Mensajes', icon: 'wa', render: renderMensajes, oculto: !MENSAJERIA_ACTIVA },
  actividad: { label: 'Actividad', icon: 'pulse', render: renderActividad, dev: 'tambien', movil: false },
  importar: { label: 'Importar', icon: 'upload', render: renderImportar, movil: false }, // los de DiDi solo el administrador; cada reclutador su Excel de reclutas
  admin: { label: 'Administración', corto: 'Admin', icon: 'gear', render: renderAdmin, admin: true, movil: false },
  // movil: false → en celular va dentro de «Más»
  contacto: { label: 'Contacto', icon: 'info', render: renderContacto, movil: false, dev: 'tambien' },
};
const permitida = (k) => { const x = VISTAS[k]; return !!x && !x.oculto && (esDev() ? !!x.dev : x.dev !== true && (!x.admin || esAdmin())); };
const inicio = () => (esDev() ? 'sistema' : 'dashboard');

export function vistaActual() { return (location.hash.replace(/^#\/?/, '').split('?')[0] || 'dashboard'); }
export function ir(v, params) { location.hash = `#/${v}${params ? '?' + new URLSearchParams(params) : ''}`; }
export function hashParams() { return new URLSearchParams(location.hash.split('?')[1] || ''); }

// ---------------------------------------------------------------- datos
export async function cargar({ silencioso = false } = {}) {
  const data = await api('/bootstrap');
  S.data = data; S.yo = data.yo; S.version = data.version; S.sincronizado = new Date();
  S.d = derivar(data);
  if (MENSAJERIA_ACTIVA) await cargarEstadoWa();
  if (!silencioso) render(); else rerender();
}
/** Recarga tras una acción propia, conservando la vista. */
export async function recargar() { await cargar({ silencioso: true }); }

// Versión publicada del portal: si se publica una nueva mientras alguien lo tiene abierto, se recarga sola
// (así nadie importa con código viejo). Si está a media importación o con una ventana abierta, solo avisa.
let buildActual = null; let avisoBuild = false;
async function revisarBuild() {
  if (enDemo()) return; // no interrumpir un recorrido
  try {
    const r = await fetch('version.json', { cache: 'no-store' }); if (!r.ok) return;
    const { v } = await r.json();
    if (!buildActual) { buildActual = v; return; }
    if (v === buildActual) return;
    const ocupado = vistaActual() === 'importar' || document.querySelector('.modal') || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '');
    if (!ocupado) { location.reload(); return; }
    if (!avisoBuild) { avisoBuild = true; toast('Hay una versión nueva del portal: actualiza para ver lo que se agregó', { accion: 'Actualizar', onAccion: () => location.reload(), ms: 60000 }); }
  } catch { /* sin conexión: se revisa en la siguiente vuelta */ }
}

let pollTimer;
async function poll() {
  clearTimeout(pollTimer);
  if (getToken() && document.visibilityState === 'visible' && S.data) {
    revisarBuild();
    try {
      const { version } = await api('/version');
      if (version !== S.version) await cargar({ silencioso: true });
      else S.sincronizado = new Date();
      marcarLive(true);
    } catch { marcarLive(false); }
  }
  pollTimer = setTimeout(poll, POLL_MS);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') poll(); });
function marcarLive(ok) {
  $$('.live').forEach((el) => {
    el.classList.toggle('off', !ok);
    el.querySelector('span').textContent = ok ? `En vivo · ${hace(S.sincronizado?.toISOString())}` : 'Sin conexión';
  });
}
setInterval(() => marcarLive(!$('.live.off')), 15000);

// ---------------------------------------------------------------- tema
export function toggleTema() {
  const dark = document.documentElement.dataset.theme !== 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  try { localStorage.setItem('tema', dark ? 'dark' : 'light'); } catch {}
  rerender();
}
const temaIcon = () => (document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon');

// ---------------------------------------------------------------- login
function renderLogin(msg = '') {
  $('#root').innerHTML = `
  <div class="login-wrap"><div class="login-card">
    <img class="logo" src="assets/didi-mark.jpg" alt="">
    <h1>${esc(marca().portal)}</h1>
    <p class="muted" style="margin:4px 0 0">Seguimiento de conductores · Aliado Autorizado de DiDi</p>
    <form id="flogin" autocomplete="on">
      <label class="field">Usuario<input class="input" name="usuario" autocomplete="username" required autocapitalize="none"></label>
      <label class="field">Contraseña<input class="input" type="password" name="password" autocomplete="current-password" required></label>
      <div class="err" id="lerr">${esc(msg)}</div>
      <button class="btn primary" style="justify-content:center;padding:11px">Entrar</button>
    </form>
    <div class="row" style="margin-top:14px;justify-content:center;flex-wrap:wrap">
      ${botonInstalar('btn ghost sm', 'binstalar')}
      <button class="btn ghost sm" id="lcontacto" type="button">${icon('info')} Contacto</button>
      <button class="btn ghost sm" id="ltema">${icon(temaIcon())} Modo ${document.documentElement.dataset.theme === 'dark' ? 'día' : 'noche'}</button>
    </div>
    <div class="powered">Una plataforma de <img class="itia-n" src="assets/itia-negro.png" alt="ITIA"><img class="itia-b" src="assets/itia-blanco.png" alt="ITIA"></div>
  </div></div>`;
  $('#lcontacto').onclick = abrirContacto; conectarInstalar($('#root'));
  $('#ltema').onclick = () => { toggleTema(); renderLogin(); };
  $('#flogin').onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target); const btn = e.target.querySelector('button.primary');
    btn.disabled = true; $('#lerr').textContent = '';
    try {
      const r = await api('/login', { method: 'POST', body: { usuario: f.get('usuario'), password: f.get('password') } });
      setToken(r.token); await iniciar();
    } catch (err) { if (err.codigo === 'suspendido') return; const le = $('#lerr'); if (le) { le.textContent = err.message; btn.disabled = false; } }
  };
}

// ---------------------------------------------------------------- layout
function navHtml(clase) {
  const v = permitida(vistaActual()) ? vistaActual() : inicio();
  let lista = Object.entries(VISTAS).filter(([k]) => permitida(k));
  // En celular caben 5: las de uso diario y «Más» con el resto
  const resto = clase === 'm' && lista.length > 5 ? lista.filter(([, x]) => x.movil === false) : [];
  if (resto.length) lista = lista.filter(([, x]) => x.movil !== false);
  return lista.map(([k, x]) => {
    let badge = '';
    if (k === 'mensajes') {
      const n = [...S.d.values()].filter((d) => d.ch.wa_no_leidos > 0).length;
      if (n) badge = `<span class="badge b-brand">${n}</span>`;
    }
    if (k === 'choferes') {
      const mios = [...S.d.values()].filter((d) => d.ch.asignado_a === S.yo.usuario && d.seg && !d.contactadoSemana).length;
      if (mios) badge = `<span class="badge b-brand">${mios}</span>`;
    }
    return `<a href="#/${k}" class="${v === k ? 'active' : ''}">${icon(x.icon)}<span>${clase === 'm' ? x.corto || x.label : x.label}</span>${clase === 'm' ? '' : badge}</a>`;
  }).join('') + (resto.length ? `<a href="#" data-mas class="${resto.some(([k]) => k === v) ? 'active' : ''}">${icon('mas')}<span>Más</span></a>` : '');
}

function abrirMas() {
  const m = modal(`<h2>Más secciones</h2><div class="grid">${Object.entries(VISTAS).filter(([k, x]) => permitida(k) && x.movil === false).map(([k, x]) => `<button class="btn" data-ir="${k}" style="padding:12px 14px">${icon(x.icon)} ${x.label}</button>`).join('')}</div><div class="actions"><button class="btn" data-close>Cerrar</button></div>`);
  m.el.querySelectorAll('[data-ir]').forEach((b) => (b.onclick = () => { m.close(); ir(b.dataset.ir); }));
}
document.addEventListener('click', (e) => { if (e.target.closest?.('[data-mas]')) { e.preventDefault(); abrirMas(); } });

function shell() {
  $('#root').innerHTML = `
  <div class="app">
    <aside class="side">
      <div class="brand"><img src="assets/didi-mark.jpg" alt=""><div><b>${esc(marca().portal)}</b><span>Aliado Autorizado DiDi</span></div></div>
      <nav class="nav" id="nav">${navHtml()}</nav>
      <div class="foot">
        <div class="live"><i></i><span>En vivo</span></div>
        <div class="me">${avatar(S.yo.nombre, S.yo.usuario)}<div style="min-width:0;flex:1"><b style="display:block;font-size:13px">${esc(S.yo.nombre)}</b><span class="small muted">${ROL[S.yo.rol] || esc(S.yo.rol)}</span></div></div>
        <div class="row">
          <button class="btn sm" id="btema" title="Cambiar tema">${icon(temaIcon())}</button>
          <button class="btn sm" id="bpass" title="Cambiar contraseña">${icon('key')}</button>
          <button class="btn sm" id="bsalir" title="Cerrar sesión">${icon('logout')} Salir</button>
        </div>
        ${botonInstalar('btn sm', 'binstalar')}
        <span data-avisos="btn sm" class="side-avisos"></span>
        <button class="powered side-powered" id="bver" type="button" title="Ver novedades">
          <img class="itia-n" src="assets/itia-negro.png" alt="ITIA"><img class="itia-b" src="assets/itia-blanco.png" alt="ITIA">
          <span id="vtag">${versionActual() ? 'v' + versionActual() : ''}</span></button>
      </div>
    </aside>
    <main class="main">
      <div class="mobile-top"><img src="assets/didi-mark.jpg" alt=""><b style="flex:1">${esc(marca().portal)}</b>
        <div class="live"><i></i><span>En vivo</span></div>
        <button class="btn icon sm" id="btema2">${icon(temaIcon())}</button>
        <button class="btn icon sm" id="bmenu">${icon('user')}</button></div>
      ${enDemo() ? barraDemo() : ''}
      <div id="view"></div>
    </main>
    <nav class="mobile-nav" id="mnav">${navHtml('m')}</nav>
  </div>`;
  if (enDemo()) conectarDemo();
  $('#btema').onclick = toggleTema; $('#btema2').onclick = toggleTema;
  $('#bsalir').onclick = salir; $('#bpass').onclick = cambiarPassword;
  $('#bver').onclick = verNovedades; conectarInstalar($('.side')); document.dispatchEvent(new Event('avisos-cambio'));
  $('#bmenu').onclick = () => {
    const m = modal(`<div class="me" style="margin-bottom:14px">${avatar(S.yo.nombre, S.yo.usuario)}<div><b>${esc(S.yo.nombre)}</b><div class="small muted">${esc(S.yo.usuario)} · ${ROL[S.yo.rol] || esc(S.yo.rol)}</div></div></div>
      <div class="grid">${botonInstalar('btn primary', 'binstalar2')}
        <span data-avisos="btn" class="grid"></span>
        <button class="btn" id="mc">${icon('info')} Contacto</button>
        <button class="btn" id="mn">${icon('spark')} Novedades · v${esc(versionActual())}</button>
        <button class="btn" id="mp">${icon('key')} Cambiar contraseña</button><button class="btn danger" id="ms">${icon('logout')} Cerrar sesión</button></div>
      <div class="powered">Una plataforma de <img class="itia-n" src="assets/itia-negro.png" alt="ITIA"><img class="itia-b" src="assets/itia-blanco.png" alt="ITIA"></div>
      <div class="actions"><button class="btn" data-close>Cerrar</button></div>`);
    conectarInstalar(m.el); document.dispatchEvent(new Event('avisos-cambio'));
    m.el.querySelector('#mc').onclick = () => { m.close(); ir('contacto'); };
    m.el.querySelector('#mn').onclick = () => { m.close(); verNovedades(); };
    m.el.querySelector('#mp').onclick = () => { m.close(); cambiarPassword(); };
    m.el.querySelector('#ms').onclick = () => { m.close(); salir(); };
  };
}

// ---------------------------------------------------------------- modo demo (interno, solo rol DEV)
const CLAVE_DEMO = 'demo_usuario';
const guardado = (v) => { try { if (v === undefined) return sessionStorage.getItem(CLAVE_DEMO); v ? sessionStorage.setItem(CLAVE_DEMO, v) : sessionStorage.removeItem(CLAVE_DEMO); } catch {} return null; };
async function activarDemo(usuario) {
  const m = await import('./demo/demo.js'); m.verComo(usuario); usarDemo(m); guardado(usuario);
  S.ui = { filtros: null, sel: new Set(), pagina: 0, orden: null };
  document.title = marca().portal; window.dispatchEvent(new Event('demo-cambio'));
}
/** Abre el portal completo con datos ficticios, como dueño ("demo") o reclutadora ("laura"). */
export async function entrarDemo(usuario = 'demo') {
  await activarDemo(usuario); $('#root').innerHTML = ''; history.replaceState(null, '', '#/dashboard'); ultimaVista = 'dashboard'; await cargar(); window.scrollTo(0, 0);
}
function salirDemo() { guardado(null); history.replaceState(null, '', '#/sistema'); location.reload(); }
const barraDemo = () => `<div class="demo-bar"><span><b>Demo</b> · datos ficticios</span><span class="spacer"></span>
  <button class="btn sm ${esAdmin() ? 'primary' : ''}" data-demo="demo">Dueño</button><button class="btn sm ${esAdmin() ? '' : 'primary'}" data-demo="laura">Reclutadora</button>
  <button class="btn sm" id="demosalir">Salir del demo</button></div>`;
function conectarDemo() {
  $$('[data-demo]').forEach((b) => (b.onclick = () => entrarDemo(b.dataset.demo)));
  $('#demosalir').onclick = salirDemo;
}
// Los teléfonos del demo son inventados: no se abre WhatsApp ni se marca. El contacto sí queda registrado en el demo.
document.addEventListener('click', (e) => {
  const a = enDemo() && e.target.closest?.('a[href^="tel:+52810000"], a[href*="wa.me/52810000"]');
  if (a) { e.preventDefault(); toast('En el demo no se abre WhatsApp ni se hacen llamadas'); }
}, true);

function cambiarPassword() {
  const m = modal(`<h2>Cambiar contraseña</h2><form id="fp" class="grid">
    <label class="field">Contraseña actual<input class="input" type="password" name="actual" required autocomplete="current-password"></label>
    <label class="field">Nueva contraseña (mín. 8)<input class="input" type="password" name="nueva" minlength="8" required autocomplete="new-password"></label>
    <div class="actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`);
  m.el.querySelector('#fp').onsubmit = async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    try { await api('/password', { method: 'POST', body: { actual: f.get('actual'), nueva: f.get('nueva') } }); toast('Contraseña actualizada'); m.close(); }
    catch (err) { toast(err.message, { tipo: 'err' }); }
  };
}

function salir() { if (enDemo()) return salirDemo(); setToken(null); S.data = null; location.hash = ''; renderLogin(); }
// Suscripción en espera de renovación: se quita lo que hubiera en pantalla y se vuelve a intentar cada 20 s
let suspendido = false; let reintento;
window.addEventListener('suspendido', () => {
  if (suspendido || enDemo()) return;
  suspendido = true; clearTimeout(pollTimer); S.data = null; S.d = new Map();
  document.querySelectorAll('.drawer, .drawer-scrim, .modal, .modal-scrim').forEach((x) => x.remove());
  const probar = async () => {
    clearTimeout(reintento); if (!getToken()) return;
    try { await api('/version'); suspendido = false; $('#root').innerHTML = ''; iniciar(); return; } catch (e) { if (e.codigo !== 'suspendido' && !getToken()) return; }
    reintento = setTimeout(probar, POLL_MS);
  };
  pantallaSuspendido($('#root'), { conSesion: !!getToken(), reintentar: probar, salir: () => { suspendido = false; clearTimeout(reintento); setToken(null); renderLogin(); } });
  reintento = setTimeout(probar, POLL_MS);
});
window.addEventListener('sesion-expirada', () => renderLogin('Tu sesión expiró. Vuelve a entrar.'));

// ---------------------------------------------------------------- render
export function render() {
  if (!S.data) return;
  if (!$('#nav')) shell();
  let v = vistaActual();
  if (!permitida(v)) v = inicio();
  $('#nav').innerHTML = navHtml(); $('#mnav').innerHTML = navHtml('m');
  const el = $('#view');
  el.dataset.vista = v;
  VISTAS[v].render(el);
  const id = hashParams().get('chofer');
  if (id && !esDev()) abrirChofer(id);
  marcarLive(true);
}
/** Re-render sin perder scroll (para la sincronización). */
function rerender() {
  if (!S.data || !$('#nav')) return render();
  const y = window.scrollY;
  const v = permitida(vistaActual()) ? vistaActual() : inicio();
  $('#nav').innerHTML = navHtml(); $('#mnav').innerHTML = navHtml('m');
  // No re-pintamos Importar mientras hay un proceso en curso
  if (v !== 'importar' && !document.querySelector('.modal')) { const el = $('#view'); el.dataset.vista = v; VISTAS[v].render(el); }
  refrescarDrawer();
  window.scrollTo(0, y);
}

let ultimaVista = null;
window.addEventListener('hashchange', () => {
  const v = vistaActual();
  if (v !== ultimaVista) { ultimaVista = v; window.scrollTo(0, 0); }
  const id = hashParams().get('chofer');
  if (!id) document.querySelectorAll('.drawer, .drawer-scrim').forEach((x) => x.remove());
  if (S.data && $('#view')?.dataset.vista === v && id && !esDev()) { abrirChofer(id); return; }
  render();
});

async function iniciar() {
  $('#root').innerHTML = '<div class="login-wrap"><div class="muted">Cargando…</div></div>';
  try {
    if (guardado()) { if ((await api('/bootstrap')).yo.rol === 'dev') await activarDemo(guardado()); else guardado(null); }
    await cargar(); if (enDemo()) { ultimaVista = vistaActual(); poll(); return; }
    ultimaVista = vistaActual(); poll(); avisarNovedades().then(() => { const t = $('#vtag'); if (t) t.textContent = 'v' + versionActual(); invitarAvisos(); }); }
  catch (e) { if (getToken() && e.codigo !== 'suspendido') renderLogin(e.message); }
}

registrarSW();
vigilarErrores(() => ({ vista: vistaActual(), version: versionActual() }));
cargarNovedades();
if (vistaActual() === 'activar') renderActivar($('#root'), hashParams().get('t'), () => iniciar());
else if (getToken()) iniciar(); else renderLogin();

// Tablas "resp": en celular cada celda muestra el nombre de su columna (ver styles.css). Se etiquetan solas al pintarse.
function etiquetarTablas(root = document) {
  root.querySelectorAll?.('table.t.resp').forEach((t) => {
    const hs = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    t.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (hs[i] && !td.dataset.label) td.dataset.label = hs[i]; }));
  });
}
new MutationObserver((muts) => { if (muts.some((m) => m.addedNodes.length)) etiquetarTablas(); }).observe(document.body, { childList: true, subtree: true });
