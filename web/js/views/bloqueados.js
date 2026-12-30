// Bloqueados: choferes a los que DiDi les bloqueó la cuenta y cómo va su caso con soporte.
import { S, esAdmin, usuarioNombre, recargar } from '../app.js';
import { api } from '../api.js';
import { esc, icon, fmtNum, fmtFecha, titulo, celBonito, hace, toast, modal } from '../util.js';
import { BLOQUEO_ESTADOS, BLOQUEO_MOTIVOS } from '../logic.js';

const SIN_AVANCE = 5; // días sin movimiento para resaltarlo
const hoy = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const estadoBloqueoHtml = (b) => `<span class="badge ${BLOQUEO_ESTADOS[b.estado]?.cls || ''}">${esc(BLOQUEO_ESTADOS[b.estado]?.label || b.estado)}</span>`;
export const diasBloqueado = (b) => Math.max(0, Math.round((Date.parse(b.cerrado_en?.slice(0, 10) || hoy()) - Date.parse(b.fecha)) / 864e5));
const abierto = (b) => !['reactivado', 'baja'].includes(b.estado);
/** Un reclutador ve sus casos: los que lleva, los que tiene asignados o los que reclutó. */
export const esMioBloqueo = (d) => [d.ch.bloqueo?.responsable, d.ch.asignado_a, d.ch.reclutado_por].includes(S.yo.usuario);
const quieto = (b) => abierto(b) && Date.now() - new Date(b.actualizado_en) > SIN_AVANCE * 864e5;

export function renderBloqueados(el) {
  const ui = (S.ui.blo ||= { parte: 'abiertos', q: '', resp: '' });
  const casos = [...S.d.values()].filter((d) => d.ch.bloqueo && (esAdmin() || esMioBloqueo(d)));
  const PARTES = { abiertos: ['En seguimiento', (d) => abierto(d.ch.bloqueo)], cerrados: ['Cerrados', (d) => !abierto(d.ch.bloqueo)] };
  const q = ui.q.trim().toLowerCase();
  const lista = casos.filter(PARTES[ui.parte][1]).filter((d) => (!ui.resp || d.ch.bloqueo.responsable === ui.resp) && (!q || `${d.ch.nombre} ${d.ch.id} ${d.ch.cel} ${d.ch.bloqueo.folio}`.toLowerCase().includes(q)))
    .sort((a, b) => (ui.parte === 'abiertos' ? a.ch.bloqueo.fecha.localeCompare(b.ch.bloqueo.fecha) : String(b.ch.bloqueo.cerrado_en).localeCompare(String(a.ch.bloqueo.cerrado_en))));
  const ab = casos.filter((d) => abierto(d.ch.bloqueo)); const n = (e) => ab.filter((d) => d.ch.bloqueo.estado === e).length;
  // DiDi ya los reporta bloqueados en su Excel, pero nadie abrió el caso
  const sugeridos = [...S.d.values()].filter((d) => !d.ch.bloqueo && /bloquead/i.test(d.ch.estatus_didi || '') && (esAdmin() || esMioBloqueo(d)));
  const kpi = (l, v, s) => `<div class="kpi"><div class="lbl">${l}</div><div class="val">${v}</div><div class="sub">${s}</div></div>`;
  el.innerHTML = `
  <div class="topbar"><div><h1>Bloqueados</h1><div class="muted">Cuentas que DiDi bloqueó y su seguimiento con soporte</div></div><div class="spacer"></div>
    <button class="btn primary" id="bnuevo">+ Marcar chofer bloqueado</button></div>
  <div class="kpis">${kpi('En seguimiento', ab.length, 'casos abiertos')}${kpi('Por reportar', n('por_reportar'), 'falta avisar a DiDi')}${kpi('En soporte', n('en_soporte') + n('apelacion'), 'esperando respuesta')}${kpi('Sin avance', ab.filter((d) => quieto(d.ch.bloqueo)).length, `más de ${SIN_AVANCE} días`)}</div>
  ${sugeridos.length ? `<div class="card" style="margin-bottom:14px"><h2>DiDi los reporta bloqueados y nadie les da seguimiento</h2><div class="grid" style="margin-top:10px">${sugeridos.slice(0, 20).map((d) => `<div class="row"><div style="flex:1;min-width:180px"><b>${esc(titulo(d.ch.nombre || ''))}</b><div class="small muted">${esc(d.ch.estatus_didi)}</div></div><button class="btn sm" data-abrir="${esc(d.ch.id)}">Abrir caso</button></div>`).join('')}</div>${sugeridos.length > 20 ? `<div class="small muted" style="margin-top:8px">y ${sugeridos.length - 20} más</div>` : ''}</div>` : ''}
  <div class="tabs">${Object.entries(PARTES).map(([k, [l, f]]) => `<button class="tab ${ui.parte === k ? 'active' : ''}" data-parte="${k}">${l} <span class="badge">${casos.filter(f).length}</span></button>`).join('')}</div>
  <div class="filters"><input class="input search" id="bq" placeholder="Buscar por nombre, celular, ID o folio…" value="${esc(ui.q)}">
    ${esAdmin() ? `<select class="input" id="bresp"><option value="">Responsable: todos</option>${S.data.usuarios.filter((u) => u.activo).map((u) => `<option value="${esc(u.usuario)}" ${ui.resp === u.usuario ? 'selected' : ''}>${esc(u.nombre)}</option>`).join('')}</select>` : ''}</div>
  ${lista.length ? `<div class="table-wrap"><table class="t resp"><thead><tr><th>Chofer</th><th>Estado</th><th>Motivo</th><th class="num">Días</th><th>Folio</th><th>Responsable</th><th>Último avance</th></tr></thead><tbody>
    ${lista.map(({ ch }) => { const b = ch.bloqueo; return `<tr data-abrir="${esc(ch.id)}"><td class="name-cell"><b>${esc(titulo(ch.nombre || '(sin nombre)'))}</b><span>${esc(celBonito(ch.cel))}</span></td><td>${estadoBloqueoHtml(b)}</td><td>${esc(BLOQUEO_MOTIVOS[b.motivo] || '')}</td><td class="num"><b>${fmtNum(diasBloqueado(b))}</b></td><td>${esc(b.folio || '—')}</td><td>${esc(usuarioNombre(b.responsable))}</td>
      <td class="small"><div>${esc(b.ultima_nota ? (b.ultima_nota.length > 90 ? b.ultima_nota.slice(0, 90) + '…' : b.ultima_nota) : 'Sin comentarios')}</div><span class="${quieto(b) ? 'txt-bad' : 'muted'}">${hace(b.actualizado_en)}${quieto(b) ? ' · sin avance' : ''}</span></td></tr>`; }).join('')}</tbody></table></div>`
    : `<div class="card empty"><h2>${ui.parte === 'abiertos' ? 'Ningún caso abierto' : 'Ningún caso cerrado'}</h2><p>${ui.parte === 'abiertos' ? 'Cuando DiDi bloquee la cuenta de un chofer, márcalo aquí o desde su ficha.' : 'Aquí quedan los reactivados y las bajas definitivas.'}</p></div>`}`;
  const rer = () => renderBloqueados(el);
  el.querySelectorAll('[data-parte]').forEach((b) => (b.onclick = () => { ui.parte = b.dataset.parte; rer(); }));
  el.querySelector('#bresp')?.addEventListener('change', (e) => { ui.resp = e.target.value; rer(); });
  let t; el.querySelector('#bq').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { ui.q = e.target.value; rer(); const i = el.querySelector('#bq'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }, 250); };
  el.querySelectorAll('[data-abrir]').forEach((r) => (r.onclick = () => abrirBloqueo(r.dataset.abrir)));
  el.querySelector('#bnuevo').onclick = elegir;
}

/** Buscador para marcar a un chofer sin salir de la pestaña. */
function elegir() {
  const m = modal(`<h2>¿A quién le bloquearon la cuenta?</h2><input class="input" id="eq" placeholder="Nombre, celular o ID…"><div class="grid" id="eres" style="margin-top:12px;max-height:50vh;overflow:auto"></div><div class="actions"><button class="btn" data-close>Cancelar</button></div>`);
  const pinta = (q) => {
    const xs = q.length < 2 ? [] : [...S.d.values()].filter((d) => !d.ch.bloqueo?.activo && `${d.ch.nombre} ${d.ch.id} ${d.ch.cel}`.toLowerCase().includes(q)).slice(0, 12);
    m.el.querySelector('#eres').innerHTML = xs.map((d) => `<button class="btn" data-id="${esc(d.ch.id)}" style="justify-content:flex-start;text-align:left"><span><b>${esc(titulo(d.ch.nombre || ''))}</b><br><span class="small muted">${esc(celBonito(d.ch.cel))} · ${esc(usuarioNombre(d.ch.asignado_a || d.ch.reclutado_por))}</span></span></button>`).join('') || `<div class="muted small">${q.length < 2 ? 'Escribe al menos 2 letras.' : 'No encontré a nadie.'}</div>`;
    m.el.querySelectorAll('[data-id]').forEach((b) => (b.onclick = () => { m.close(); abrirBloqueo(b.dataset.id); }));
  };
  m.el.querySelector('#eq').oninput = (e) => pinta(e.target.value.trim().toLowerCase()); pinta('');
}

export function abrirBloqueo(id) {
  const d = S.d.get(id); if (!d) return; const c = d.ch; const b = c.bloqueo; const resp = b?.responsable || c.asignado_a || c.reclutado_por || S.yo.usuario;
  const reabrir = b && b.estado === 'reactivado';
  const m = modal(`<div class="row" style="margin-bottom:10px"><div style="flex:1"><h2>${esc(titulo(c.nombre || ''))}</h2><div class="small muted">${esc(celBonito(c.cel))} · ID ${esc(c.id)}</div></div>${b ? estadoBloqueoHtml(b) : ''}</div>
    <form id="fb" class="grid"><div class="grid g2">
      <label class="field">Estado del caso<select class="input" name="estado">${Object.entries(BLOQUEO_ESTADOS).filter(([k]) => b || !['reactivado', 'baja'].includes(k)).map(([k, v]) => `<option value="${k}" ${(b?.estado || 'por_reportar') === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select></label>
      <label class="field">Motivo<select class="input" name="motivo" required><option value="">Elige…</option>${Object.entries(BLOQUEO_MOTIVOS).map(([k, l]) => `<option value="${k}" ${b?.motivo === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <label class="field">Fecha del bloqueo<input class="input" type="date" name="fecha" required max="${hoy()}" value="${esc(b?.fecha || hoy())}"></label>
      <label class="field">Folio de soporte DiDi<input class="input" name="folio" maxlength="60" value="${esc(b?.folio || '')}" placeholder="Si ya lo tienes"></label></div>
      <label class="field">Responsable${esAdmin() ? `<select class="input" name="responsable">${S.data.usuarios.filter((u) => u.activo || u.usuario === resp).map((u) => `<option value="${esc(u.usuario)}" ${u.usuario === resp ? 'selected' : ''}>${esc(u.nombre)}</option>`).join('')}</select>` : `<b style="color:var(--text)">${esc(usuarioNombre(resp))}</b>`}</label>
      <label class="field">${b ? 'Avance' : 'Qué pasó'}<textarea class="input" name="nota" rows="3" placeholder="${b ? 'Qué respondió DiDi, qué sigue…' : 'Qué le dijo DiDi al chofer…'}"></textarea></label>
      <div class="small muted">Mientras esté bloqueado no aparece en los segmentos A/B/C. Al marcarlo Reactivado regresa solo.</div>
      <div class="actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">${!b ? 'Marcar como bloqueado' : reabrir ? 'Guardar' : 'Guardar avance'}</button></div></form>
    ${b ? '<h3 style="margin:14px 0 8px">Historial del caso</h3><div class="grid small" id="bh"><span class="muted">Cargando…</span></div>' : ''}`);
  m.el.querySelector('#fb').onsubmit = async (e) => {
    e.preventDefault(); const btn = e.target.querySelector('.primary'); btn.disabled = true;
    try { await api(`/choferes/${encodeURIComponent(id)}/bloqueo`, { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) }); m.close(); toast(b ? 'Caso actualizado' : 'Marcado como bloqueado'); await recargar(); }
    catch (err) { toast(err.message, { tipo: 'err' }); btn.disabled = false; }
  };
  if (b) api(`/choferes/${encodeURIComponent(id)}/seguimiento`).then((evs) => {
    m.el.querySelector('#bh').innerHTML = evs.filter((e) => e.tipo === 'bloqueo').map((e) => `<div><b>${esc(e.resultado)}</b> <span class="muted">· ${esc(e.usuario_nombre)} · ${fmtFecha(e.fecha, true)}</span>${e.nota ? `<div>${esc(e.nota)}</div>` : ''}</div>`).join('') || '<span class="muted">Sin historial.</span>';
  }).catch((e) => { m.el.querySelector('#bh').textContent = e.message; });
}
