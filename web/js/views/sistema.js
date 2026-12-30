// Sistema: pantalla del rol DEV (ITIA). Estado del portal, usuarios dados de alta y suscripción; no recibe datos de choferes.
import { ROL, entrarDemo } from '../app.js';
import { api } from '../api.js';
import { esc, icon, avatar, hace, fmtFecha, fmtNum } from '../util.js';
import { versionActual } from '../pwa.js';
import { panelSuscripcion, conectarSuscripcion } from './suscripcion.js';

const cuando = (f) => (f ? `<span title="${esc(fmtFecha(f, true))}">${hace(f)}</span>` : 'Sin registro');

export async function renderSistema(el) {
  if (!el.querySelector('#sis')) {
    el.innerHTML = `<div class="topbar"><div><h1>Sistema</h1><div class="muted">Estado del portal y suscripción · sin datos de choferes</div></div>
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
  const web = (r.errores_web || []).filter((e) => Date.now() - new Date(e.fecha) < 7 * 864e5);
  const seg = (ms) => (ms == null ? '—' : ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`);
  const uso = (t, u) => `<div><h3>${t}</h3><div class="sus-datos" style="margin-top:8px"><div><div class="small muted">Solicitudes</div><b>${fmtNum(u.solicitudes)}</b></div><div><div class="small muted">Fallas</div><b class="${u.fallas ? 'txt-bad' : ''}">${fmtNum(u.fallas)}</b></div><div><div class="small muted">Respuesta típica</div><b>${seg(u.promedio)}</b></div><div><div class="small muted">La más lenta (5%)</div><b>${seg(u.p95)}</b></div></div></div>`;
  const recientes = r.errores.filter((e) => Date.now() - new Date(e.fecha) < 7 * 864e5);
  cont.innerHTML = `
    <div class="card row" style="margin-bottom:14px;gap:12px">
      <span class="badge ${todoOk ? 'b-ok' : 'b-bad'}">${icon(todoOk ? 'check' : 'info')} ${todoOk ? 'Todo funciona' : 'Requiere atención'}</span>
      <span class="small muted">Versión v${esc(versionActual())} · última importación: ${cuando(r.ultima_importacion)} · revisión automática: ${r.revision ? `${cuando(r.revision.fecha)}${r.revision.ok ? '' : ` <b class="txt-bad">con fallas: ${esc(r.revision.fallas.join(', '))}</b>`}` : 'aún no corre'}</span></div>
    ${panelSuscripcion(r.suscripcion)}
    <div class="card" style="margin-bottom:14px"><h2 style="margin-bottom:12px">Uso del servidor</h2>${r.uso?.dia ? `<div class="cols-2b">${uso('Últimas 24 horas', r.uso.dia)}${uso('Últimos 7 días', r.uso.semana)}</div>` : '<div class="muted small">Las métricas de AWS no están disponibles en este momento.</div>'}</div>
    <div class="cols-2b" style="margin-bottom:14px">
      <div class="card"><h2>Servicios</h2><div class="grid" style="margin-top:10px">${servicios.map((s) => `
        <div class="row"><div style="flex:1;min-width:0"><b>${esc(s.nombre)}</b>${s.detalle ? `<div class="small muted">${esc(s.detalle)}</div>` : ''}</div>
          <span class="small muted nowrap">${s.ms} ms</span><span class="badge ${s.ok ? 'b-ok' : 'b-bad'}">${s.ok ? 'Bien' : 'Falla'}</span></div>`).join('')}</div></div>
      <div class="card"><h2>Fallas de los últimos 7 días</h2><div class="grid" style="margin-top:10px">${recientes.length ? recientes.map((e) => `
        <div class="row"><div style="flex:1;min-width:0"><b>${esc(e.error)}</b><div class="small muted">${esc(e.ruta)}</div></div><span class="small muted nowrap">${cuando(e.fecha)}</span></div>`).join('')
        : '<div class="muted">Sin fallas registradas.</div>'}</div></div>
    </div>
    <div class="card" style="margin-bottom:14px"><h2>Errores en los navegadores, últimos 7 días</h2><div class="grid" style="margin-top:10px">${web.length ? web.map((e) => `<div class="row"><div style="flex:1;min-width:0"><b>${esc(e.error)}</b><div class="small muted">${esc([e.donde, e.vista && `pantalla ${e.vista}`, e.version && `v${e.version}`].filter(Boolean).join(' · '))}</div></div><span class="small muted nowrap">${cuando(e.fecha)}</span></div>`).join('') : '<div class="muted">Sin errores registrados.</div>'}</div></div>
    <div class="card"><h2>Usuarios dados de alta</h2><div class="grid" style="margin-top:10px">${r.equipo.sort((a, b) => String(b.ultimo_acceso).localeCompare(String(a.ultimo_acceso))).map((u) => `
      <div class="row" style="flex-wrap:wrap;${u.activo ? '' : 'opacity:.55'}">${avatar(u.nombre, u.usuario)}<div style="flex:1;min-width:120px"><b>${esc(u.nombre)}</b><div class="small muted">${esc(u.usuario)} · ${ROL[u.rol] || esc(u.rol)}${u.activo ? '' : ' · inactivo'}${u.creado_en ? ` · alta ${fmtFecha(u.creado_en)}` : ''}</div></div>
        <div class="small muted" style="min-width:150px">Entró: ${cuando(u.ultimo_acceso)}<br>Última acción: ${cuando(u.ultima_accion)}</div></div>`).join('')}</div></div>`;
  conectarSuscripcion(cont, r.suscripcion, r.aliado, () => renderSistema(el));
}
