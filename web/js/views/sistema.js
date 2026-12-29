// Sistema: pantalla del rol DEV (ITIA). Solo dice si todo funciona y quién ha entrado; no recibe datos de choferes.
import { ROL, entrarDemo } from '../app.js';
import { api } from '../api.js';
import { esc, icon, avatar, hace, fmtFecha } from '../util.js';
import { versionActual } from '../pwa.js';

const cuando = (f) => (f ? `<span title="${esc(fmtFecha(f, true))}">${hace(f)}</span>` : 'Sin registro');

export async function renderSistema(el) {
  if (!el.querySelector('#sis')) {
    el.innerHTML = `<div class="topbar"><div><h1>Sistema</h1><div class="muted">Estado del portal · solo lectura, sin datos de choferes</div></div>
      <div class="spacer"></div><button class="btn sm primary" id="sdemo">Abrir demo</button><button class="btn sm" id="srev">Revisar ahora</button></div><div id="sis"><div class="card muted">Revisando…</div></div>`;
    el.querySelector('#sdemo').onclick = () => entrarDemo();
    el.querySelector('#srev').onclick = () => renderSistema(el);
  }
  const cont = el.querySelector('#sis');
  const t0 = performance.now();
  let r;
  try { r = await api('/sistema'); } catch (e) {
    if (cont.isConnected) cont.innerHTML = `<div class="card"><span class="badge b-bad">El servidor no respondió</span><p class="err">${esc(e.message)}</p></div>`;
    return;
  }
  const servicios = [{ nombre: 'Servidor (API)', ok: true, ms: Math.round(performance.now() - t0), detalle: 'Respuesta completa desde tu dispositivo' }, ...r.servicios];
  const todoOk = servicios.every((s) => s.ok);
  const recientes = r.errores.filter((e) => Date.now() - new Date(e.fecha) < 7 * 864e5);
  cont.innerHTML = `
    <div class="card row" style="margin-bottom:14px;gap:12px">
      <span class="badge ${todoOk ? 'b-ok' : 'b-bad'}">${icon(todoOk ? 'check' : 'info')} ${todoOk ? 'Todo funciona' : 'Requiere atención'}</span>
      <span class="small muted">Versión v${esc(versionActual())} · última importación: ${cuando(r.ultima_importacion)}</span></div>
    <div class="cols-2b" style="margin-bottom:14px">
      <div class="card"><h2>Servicios</h2><div class="grid" style="margin-top:10px">${servicios.map((s) => `
        <div class="row"><div style="flex:1;min-width:0"><b>${esc(s.nombre)}</b>${s.detalle ? `<div class="small muted">${esc(s.detalle)}</div>` : ''}</div>
          <span class="small muted nowrap">${s.ms} ms</span><span class="badge ${s.ok ? 'b-ok' : 'b-bad'}">${s.ok ? 'Bien' : 'Falla'}</span></div>`).join('')}</div></div>
      <div class="card"><h2>Fallas de los últimos 7 días</h2><div class="grid" style="margin-top:10px">${recientes.length ? recientes.map((e) => `
        <div class="row"><div style="flex:1;min-width:0"><b>${esc(e.error)}</b><div class="small muted">${esc(e.ruta)}</div></div><span class="small muted nowrap">${cuando(e.fecha)}</span></div>`).join('')
        : '<div class="muted">Sin fallas registradas.</div>'}</div></div>
    </div>
    <div class="card"><h2>Uso del equipo</h2><div class="grid" style="margin-top:10px">${r.equipo.sort((a, b) => String(b.ultimo_acceso).localeCompare(String(a.ultimo_acceso))).map((u) => `
      <div class="row" style="flex-wrap:wrap;${u.activo ? '' : 'opacity:.55'}">${avatar(u.nombre, u.usuario)}<div style="flex:1;min-width:120px"><b>${esc(u.nombre)}</b><div class="small muted">${ROL[u.rol] || esc(u.rol)}${u.activo ? '' : ' · inactivo'}</div></div>
        <div class="small muted" style="min-width:150px">Entró: ${cuando(u.ultimo_acceso)}<br>Última acción: ${cuando(u.ultima_accion)}</div></div>`).join('')}</div></div>`;
}
