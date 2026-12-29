// Resumen semanal global: indicadores DiDi, Asignaciones (los 300), contactos del equipo y Reclutamiento, por semana.
import { S, usuarioNombre, esAdmin as esAdminR } from '../app.js';
import { api, marca } from '../api.js';
import { esc, icon, fmtNum, fmtMoney, fmtPct, toast, cargarXLSX, titulo, avatar } from '../util.js';
import { semanaLabel, semanaLabelInfo, partesRecluta, enEquipo } from '../logic.js';

// Lunes 00:00 y lunes siguiente (hora local) de una semana ISO "2026-W48"
function rangoSemana(k) {
  const [y, w] = k.split('-W').map(Number);
  const ene4 = new Date(y, 0, 4); const lunes = new Date(ene4);
  lunes.setDate(ene4.getDate() - ((ene4.getDay() || 7) - 1) + (w - 1) * 7); lunes.setHours(0, 0, 0, 0);
  const fin = new Date(lunes); fin.setDate(lunes.getDate() + 7);
  return { ini: lunes, fin };
}
const fechaCorta = (d) => d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });

/** Segmento de la lista de asignados para una semana dada (mismas reglas que Asignaciones). */
function segmentoSemana(m, mPrev, u) {
  if (!m || m.fuente !== 'asignados') return null;
  const v = +m.viajes || 0; const t0 = +m.tsh || 0; const t1 = mPrev ? +mPrev.tsh || 0 : 0;
  if (v === 0) return 'A';
  if (v < u.b_viajes_max || (t1 > 0 && t0 <= t1 * (1 - u.b_caida_tsh_pct / 100))) return 'B';
  if (v > u.c_viajes_min) return 'C';
  return null;
}

let eventosCache = { desde: null, evs: [] };
window.addEventListener('demo-cambio', () => { eventosCache = { desde: null, evs: [] }; });

export async function renderResumen(el) {
  const semanas = S.data.semanas;
  if (!semanas.length) { el.innerHTML = '<div class="card empty"><h2>Aún no hay semanas importadas</h2></div>'; return; }
  S.ui.resSemana = semanas.includes(S.ui.resSemana) ? S.ui.resSemana : semanas[0];
  const w = S.ui.resSemana; const idx = semanas.indexOf(w);
  // Semana anterior con datos de la lista de asignados (DiDi a veces no manda una semana)
  const conDatos = (s) => [...S.d.values()].some((d) => d.cats.has('asignacion') && S.data.metricas[d.ch.id]?.[s]);
  const wPrev = semanas.slice(idx + 1).find(conDatos) || null;
  const { ini, fin } = rangoSemana(w);
  // Filtro por persona: el administrador elige; un reclutador ve lo suyo
  if (!esAdminR()) S.ui.resRec = S.yo.usuario;
  const rec = S.ui.resRec || '';
  const usuariosF = S.data.usuarios.filter((x) => x.activo);
  el.innerHTML = `<div class="topbar"><div><h1>Resumen semanal</h1><div class="muted">${rec ? esc(usuarioNombre(rec)) : 'Todo el equipo'} · ${esc(semanaLabelInfo(w, S.data.semanas_info))} · ${fechaCorta(ini)} – ${fechaCorta(new Date(fin - 1))}</div></div>
    <div class="spacer"></div>
    <div class="tabs" style="margin:0">${semanas.map((s) => `<button class="tab ${s === w ? 'active' : ''}" data-sem="${s}">${semanaLabel(s)}</button>`).join('')}</div>
    ${esAdminR() ? `<select class="input" id="rsrec" style="width:auto"><option value="">Todo el equipo</option>${usuariosF.map((x) => `<option value="${esc(x.usuario)}" ${rec === x.usuario ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select>` : ''}
    <button class="btn" id="rsexp">${icon('down')} Exportar Excel</button>
    <button class="btn primary" id="rspdf">${icon('doc')} Reporte ejecutivo PDF</button></div>
    <div id="rsbody"><div class="muted">Cargando…</div></div>`;
  el.querySelectorAll('[data-sem]').forEach((b) => (b.onclick = () => { S.ui.resSemana = b.dataset.sem; renderResumen(el); }));
  el.querySelector('#rsrec')?.addEventListener('change', (e) => { S.ui.resRec = e.target.value; renderResumen(el); });

  // Contactos registrados por el equipo (historial) en el rango de la semana
  const desde = rangoSemana(semanas[semanas.length - 1]).ini.toISOString();
  if (eventosCache.desde !== desde || Date.now() - (eventosCache.t || 0) > 60000) {
    try { eventosCache = { desde, evs: await api(`/actividad?desde=${encodeURIComponent(desde)}`), t: Date.now() }; } catch (e) { toast(e.message, { tipo: 'err' }); }
  }
  const evs = eventosCache.evs.filter((e) => { const f = new Date(e.fecha); return f >= ini && f < fin; });
  const R = calcular(w, wPrev, evs, rec);
  const body = el.querySelector('#rsbody'); if (!body) return;
  body.innerHTML = pintar(R, w, wPrev);
  el.querySelector('#rsexp').onclick = () => exportar(R, w);
  el.querySelector('#rspdf').onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true; const t = b.innerHTML; b.textContent = 'Generando…';
    try { const { reportePdf } = await import('../reporte_pdf.js'); await reportePdf(R, w, wPrev, ini, fin); }
    catch (err) { toast(`No se pudo generar el PDF: ${err.message}`, { tipo: 'err' }); }
    b.disabled = false; b.innerHTML = t;
  };
  body.querySelectorAll('[data-ir]').forEach((b) => (b.onclick = () => { location.hash = b.dataset.ir; }));
}

function calcular(w, wPrev, evsTodos, rec = '') {
  const u = S.data.umbrales; const todos = [...S.d.values()];
  const evs = rec ? evsTodos.filter((e) => e.usuario === rec) : evsTodos;
  // ---- Asignaciones (lista de 300; si hay filtro, solo los asignados a esa persona)
  const asignTodos = todos.filter((d) => d.cats.has('asignacion'));
  const asign = rec ? asignTodos.filter((d) => d.ch.asignado_a === rec) : asignTodos;
  const op = (sem) => {
    if (!sem) return null;
    const ms = asign.map((d) => S.data.metricas[d.ch.id]?.[sem]).filter(Boolean);
    const viajes = ms.reduce((a, m) => a + (+m.viajes || 0), 0); const tsh = ms.reduce((a, m) => a + (+m.tsh || 0), 0); const ingreso = ms.reduce((a, m) => a + (+m.ingreso || 0), 0);
    const activos = ms.filter((m) => +m.viajes > 0).length;
    return { n: ms.length, viajes, tsh, ingreso, activos, vpc: ms.length ? viajes / ms.length : 0, hpc: ms.length ? tsh / ms.length : 0 };
  };
  const prevDe = (id, sem) => { const m = S.data.metricas[id] || {}; const k = Object.keys(m).filter((x) => x < sem).sort().pop(); return k ? m[k] : null; };
  const segs = (sem) => {
    const c = { A: 0, B: 0, C: 0 };
    if (!sem) return c;
    asign.forEach((d) => { const s = segmentoSemana(S.data.metricas[d.ch.id]?.[sem], prevDe(d.ch.id, sem), u); if (s) c[s]++; });
    return c;
  };
  // ---- Contactos del equipo en la semana
  const contactos = {};
  for (const e of evs) {
    if (!['whatsapp', 'llamada', 'visita', 'nota', 'estatus'].includes(e.tipo) || !e.id || e.id.startsWith('_') || e.usuario === '_whatsapp') continue;
    const x = (contactos[e.usuario] ||= { nombre: e.usuario_nombre, whatsapp: 0, llamada: 0, visita: 0, otros: 0, choferes: new Set(), si: 0, no: 0 });
    if (['whatsapp', 'llamada', 'visita'].includes(e.tipo)) { x[e.tipo]++; x.choferes.add(e.id); } else x.otros++;
    if (/Respondió SÍ/.test(e.resultado || '')) x.si++;
    if (/Respondió NO/.test(e.resultado || '')) x.no++;
  }
  // Avance sobre los asignados de cada quien (contactados en la semana)
  const porAsignado = S.data.usuarios.filter((x) => x.activo).map((x) => {
    const mios = asign.filter((d) => d.ch.asignado_a === x.usuario);
    const ids = new Set(evs.filter((e) => ['whatsapp', 'llamada', 'visita'].includes(e.tipo)).map((e) => e.id));
    return { u: x.usuario, nombre: x.nombre, asignados: mios.length, contactados: mios.filter((d) => ids.has(d.ch.id)).length };
  }).filter((r) => r.asignados > 0 && (!rec || r.u === rec));
  // ---- Reclutamiento
  const reclutasTodos = todos.filter((d) => d.cats.has('recluta') && enEquipo(d));
  const reclutas = rec ? reclutasTodos.filter((d) => d.ch.reclutado_por === rec) : reclutasTodos;
  const { ini, fin } = rangoSemana(w);
  const activados = reclutas.filter((d) => d.ch.activado_semana === w).map((d) => ({ nombre: d.ch.nombre, id: d.ch.id, rec: d.ch.reclutado_por, primer: d.ch.fecha_primer_viaje }));
  const nuevos = reclutas.filter((d) => d.ch.reclutado_en && new Date(d.ch.reclutado_en) >= ini && new Date(d.ch.reclutado_en) < fin).length;
  const porReclutador = S.data.usuarios.filter((x) => x.activo).map((x) => {
    const ps = reclutas.map((d) => partesRecluta(d, x.usuario));
    return { u: x.usuario, nombre: x.nombre, esperando: ps.filter((p) => p.esperando).length, conduciendo: ps.filter((p) => p.conduciendo).length, activados: activados.filter((a) => a.rec === x.usuario).length };
  }).filter((r) => (r.esperando || r.conduciendo || r.activados) && (!rec || r.u === rec));
  // ---- Mayores caídas de viajes (asignados) contra su semana anterior con datos: lista para actuar
  const caidas = asign.map((d) => {
    const m = S.data.metricas[d.ch.id]?.[w]; const p = prevDe(d.ch.id, w);
    if (!m || !p || !(+p.viajes > 0)) return null;
    return { id: d.ch.id, nombre: d.ch.nombre, antes: +p.viajes, ahora: +m.viajes || 0, caida: (+p.viajes) - (+m.viajes || 0), asignado: d.ch.asignado_a, seg: segmentoSemana(m, p, u) };
  }).filter((x) => x && x.caida > 0).sort((a, b) => b.caida - a.caida).slice(0, 10);
  // ---- Mayores aumentos de viajes: lo contrario, para ver a quién le está yendo mejor (y si el equipo le dio seguimiento)
  const finSemana = rangoSemana(w).fin;
  const contactadosIds = new Set(evsTodos.filter((e) => ['whatsapp', 'llamada', 'visita'].includes(e.tipo) && new Date(e.fecha) < finSemana).map((e) => e.id));
  const aumentos = asign.map((d) => {
    const m = S.data.metricas[d.ch.id]?.[w]; const p = prevDe(d.ch.id, w);
    if (!m || !p) return null;
    const antes = +p.viajes || 0; const ahora = +m.viajes || 0;
    return { id: d.ch.id, nombre: d.ch.nombre, antes, ahora, aumento: ahora - antes, asignado: d.ch.asignado_a, contactado: contactadosIds.has(d.ch.id) };
  }).filter((x) => x && x.aumento > 0).sort((a, b) => b.aumento - a.aumento).slice(0, 10);
  // Tendencia de las semanas en la base (para la gráfica del reporte)
  const serie = [...S.data.semanas].reverse().map((sem) => ({ w: sem, ...op(sem), segs: segs(sem) })).filter((x) => x.n);
  // Solo quien sí registró contactos
  for (const [k, x] of Object.entries(contactos)) if (!(x.whatsapp + x.llamada + x.visita)) delete contactos[k];
  // ---- Radar del equipo: cada eje se compara contra el mejor del equipo (100% = el más alto)
  let radar = null;
  if (!rec) {
    const ejes = ['Choferes contactados', 'Contactos totales', 'Cobertura de asignados', 'Reclutas conduciendo', 'Reclutas esperando', 'Activados semana'];
    const filas = S.data.usuarios.filter((x) => x.activo).map((x) => {
      const c = contactos[x.usuario]; const a = porAsignado.find((p) => p.u === x.usuario); const rr = porReclutador.find((p) => p.u === x.usuario);
      return { u: x.usuario, nombre: x.nombre, crudos: [c ? c.choferes.size : 0, c ? c.whatsapp + c.llamada + c.visita : 0, a && a.asignados ? a.contactados / a.asignados : 0, rr?.conduciendo || 0, rr?.esperando || 0, rr?.activados || 0] };
    }).filter((x) => x.crudos.some((v) => v > 0));
    const max = ejes.map((_, i) => Math.max(0, ...filas.map((x) => x.crudos[i])));
    filas.forEach((x) => { x.valores = x.crudos.map((v, i) => (max[i] ? v / max[i] : 0)); });
    if (filas.length >= 2) radar = { ejes, filas };
  }
  // Indicadores DiDi sin duplicados (el archivo de Recompensas repite algunas filas)
  const vistos = new Set();
  const kpis = (S.data.general[w] || []).filter((k) => { const c = `${k.indicador}|${k.actual}`; if (vistos.has(c)) return false; vistos.add(c); return true; });
  return { rec, recNombre: rec ? usuarioNombre(rec) : '', radar, caidas, aumentos, serie, op: op(w), opPrev: op(wPrev), segs: segs(w), segsPrev: segs(wPrev), contactos, porAsignado, activados, nuevos, porReclutador, kpis: kpis.length ? kpis : null, eventos: evs.length };
}

// Colores del radar (uno por persona)
export const COLORES_RADAR = ['#ff5000', '#1d5fd1', '#138a4d', '#8e44ad', '#c0392b', '#16a085'];
/** Radar en SVG: ejes con etiquetas, anillos 25/50/75/100% y un polígono por persona. */
function radarSvg(radar) {
  const W = 560, H = 320, cx = W / 2, cy = 160, R0 = 108; const n = radar.ejes.length;
  const pto = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + Math.cos(a) * R0 * v, cy + Math.sin(a) * R0 * v]; };
  const anillos = [0.25, 0.5, 0.75, 1].map((k) => `<polygon points="${radar.ejes.map((_, i) => pto(i, k).join(',')).join(' ')}" fill="none" stroke="var(--border)" stroke-width="1"/>`).join('');
  const ejes = radar.ejes.map((e, i) => {
    const [x, y] = pto(i, 1); const [lx, ly] = pto(i, 1.2);
    const anchor = Math.abs(lx - cx) < 8 ? 'middle' : lx > cx ? 'start' : 'end';
    return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="var(--border)"/><text x="${lx}" y="${ly + 4}" text-anchor="${anchor}" font-size="14">${esc(e)}</text>`;
  }).join('');
  const polys = radar.filas.map((f, k) => {
    const c = COLORES_RADAR[k % COLORES_RADAR.length];
    return `<polygon points="${f.valores.map((v, i) => pto(i, Math.max(0.02, v)).join(',')).join(' ')}" fill="${c}" fill-opacity="0.16" stroke="${c}" stroke-width="2"><title>${esc(f.nombre)}</title></polygon>`;
  }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Radar de desempeño del equipo">${anillos}${ejes}${polys}</svg>
    <div class="legend" style="justify-content:center">${radar.filas.map((f, k) => `<span><i style="background:${COLORES_RADAR[k % COLORES_RADAR.length]}"></i>${esc(f.nombre)}</span>`).join('')}</div>`;
}

const delta = (a, b, money = false) => {
  if (b == null || !b) return '';
  const p = (a - b) / b; const c = p > 0.02 ? 'up' : p < -0.02 ? 'down' : 'flat';
  return `<span class="trend ${c}" title="vs semana anterior: ${money ? fmtMoney(b) : fmtNum(b, 1)}">${p > 0 ? '▲' : p < 0 ? '▼' : '•'}${Math.abs(p * 100).toFixed(0)}%</span>`;
};
const tile = (lbl, val, sub = '', extra = '') => `<div class="kpi"><div class="lbl">${lbl}</div><div class="val">${val}</div><div class="sub">${sub} ${extra}</div></div>`;

function pintar(R, w, wPrev) {
  const o = R.op || {}; const p = R.opPrev;
  const totalCont = Object.values(R.contactos).reduce((a, x) => a + x.whatsapp + x.llamada + x.visita, 0);
  const totalChoferes = new Set(Object.values(R.contactos).flatMap((x) => [...x.choferes])).size;
  const kTotal = R.kpis?.find((k) => /total/i.test(k.indicador));
  return `
  <h2 style="margin:4px 0 10px">Asignaciones · ${R.rec ? `asignados a ${esc(R.recNombre)}: ` : 'tus '}${fmtNum(o.n || 0)} conductores</h2>
  <div class="kpis">
    ${tile('Viajes totales', fmtNum(o.viajes), wPrev ? `vs ${semanaLabel(wPrev)}` : '', delta(o.viajes, p?.viajes))}
    ${tile('Con al menos 1 viaje', `${fmtNum(o.activos)} <span class="small muted">de ${fmtNum(o.n)}</span>`, fmtPct(o.n ? o.activos / o.n : 0), delta(o.activos, p?.activos))}
    ${tile('Viajes por conductor', fmtNum(o.vpc, 1), '', delta(o.vpc, p?.vpc))}
    ${tile('Horas conectado (prom.)', fmtNum(o.hpc, 1), '', delta(o.hpc, p?.hpc))}
    ${tile('Ingreso por viajes', fmtMoney(o.ingreso), '', delta(o.ingreso, p?.ingreso, true))}
    ${tile('Segmentos A / B / C', `<span class="seg A">${R.segs.A}</span> <span class="seg B">${R.segs.B}</span> <span class="seg C">${R.segs.C}</span>`, wPrev ? `antes: ${R.segsPrev.A} / ${R.segsPrev.B} / ${R.segsPrev.C}` : '')}
  </div>

  <div class="cols-2b" style="margin-bottom:14px">
    ${R.radar ? `<div class="card">
      <div class="card-h"><h2 style="flex:1">Desempeño del equipo</h2><span class="small muted">100% = el mejor del equipo en cada eje</span></div>
      ${radarSvg(R.radar)}
      <div class="table-wrap" style="border:0;margin-top:8px"><table class="t resp small"><thead><tr><th>Persona</th>${R.radar.ejes.map((e) => `<th class="num">${esc(e)}</th>`).join('')}</tr></thead><tbody>
        ${R.radar.filas.map((f) => `<tr style="cursor:default"><td><b>${esc(f.nombre)}</b></td>${f.crudos.map((v, i) => `<td class="num">${i === 2 ? fmtPct(v) : fmtNum(v)}</td>`).join('')}</tr>`).join('')}
      </tbody></table></div>
    </div>` : ''}
    <div class="card">
      <div class="card-h"><h2 style="flex:1">Mayor caída de viajes</h2><span class="small muted">vs su semana anterior · para contactar primero</span></div>
      ${R.caidas.length ? `<div class="table-wrap" style="border:0"><table class="t resp"><thead><tr><th>Conductor</th><th class="num">Antes</th><th class="num">Ahora</th><th class="num">Caída</th><th>Seg.</th><th>Asignado a</th></tr></thead><tbody>
        ${R.caidas.map((c) => `<tr data-ir="#/resumen?chofer=${encodeURIComponent(c.id)}"><td><b>${esc(titulo(c.nombre || ''))}</b></td><td class="num">${fmtNum(c.antes)}</td><td class="num">${fmtNum(c.ahora)}</td>
          <td class="num"><span class="trend down">-${fmtNum(c.caida)}</span></td><td>${c.seg ? `<span class="seg ${c.seg}">${c.seg}</span>` : '—'}</td><td class="small">${esc(c.asignado ? usuarioNombre(c.asignado) : 'Sin asignar')}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="muted small">Nadie bajó sus viajes contra la semana anterior con datos.</div>'}
    </div>
    <div class="card">
      <div class="card-h"><h2 style="flex:1">Mayor aumento de viajes</h2><span class="small muted">vs su semana anterior · a quién le va mejor</span></div>
      ${R.aumentos.length ? `<div class="table-wrap" style="border:0"><table class="t resp"><thead><tr><th>Conductor</th><th class="num">Antes</th><th class="num">Ahora</th><th class="num">Aumento</th><th>¿Lo contactamos?</th><th>Asignado a</th></tr></thead><tbody>
        ${R.aumentos.map((c) => `<tr data-ir="#/resumen?chofer=${encodeURIComponent(c.id)}"><td><b>${esc(titulo(c.nombre || ''))}</b></td><td class="num">${fmtNum(c.antes)}</td><td class="num">${fmtNum(c.ahora)}</td>
          <td class="num"><span class="trend up">+${fmtNum(c.aumento)}</span></td><td>${c.contactado ? '<span class="badge b-ok">Sí</span>' : '<span class="badge">No</span>'}</td><td class="small">${esc(c.asignado ? usuarioNombre(c.asignado) : 'Sin asignar')}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="small muted" style="margin-top:6px">${R.aumentos.filter((c) => c.contactado).length} de ${R.aumentos.length} habían recibido seguimiento del equipo.</div>` : '<div class="muted small">Nadie subió sus viajes contra la semana anterior con datos.</div>'}
    </div>
  </div>

  <div class="cols-2b" style="margin-bottom:14px">
    <div class="card">
      <div class="card-h"><h2 style="flex:1">Seguimiento del equipo</h2><span class="small muted">${fmtNum(totalCont)} contactos · ${fmtNum(totalChoferes)} choferes distintos</span></div>
      ${Object.keys(R.contactos).length ? `<div class="table-wrap" style="border:0"><table class="t resp"><thead><tr><th>Persona</th><th class="num">WhatsApp</th><th class="num">Llamadas</th><th class="num">Visitas</th><th class="num">Choferes</th><th class="num">Resp. SÍ / NO</th></tr></thead><tbody>
        ${Object.entries(R.contactos).sort((a, b) => b[1].choferes.size - a[1].choferes.size).map(([u, x]) => `<tr style="cursor:default"><td><div class="row" style="flex-wrap:nowrap">${avatar(x.nombre, u)}<b class="nowrap">${esc(x.nombre)}</b></div></td>
          <td class="num">${x.whatsapp}</td><td class="num">${x.llamada}</td><td class="num">${x.visita}</td><td class="num"><b>${x.choferes.size}</b></td><td class="num">${x.si} / ${x.no}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="muted small">No hay contactos registrados en el portal esta semana.</div>'}
      ${R.porAsignado.length ? `<h3 style="margin:14px 0 8px">Avance sobre sus asignados</h3><div class="grid">
        ${R.porAsignado.map((r) => `<div><div class="row small"><b style="flex:1">${esc(r.nombre)}</b><span>${r.contactados} de ${r.asignados}</span></div>
          <div class="bar"><i style="width:${r.asignados ? (r.contactados / r.asignados) * 100 : 0}%"></i></div></div>`).join('')}</div>` : ''}
    </div>
    <div class="card">
      <div class="card-h"><h2 style="flex:1">Indicadores DiDi</h2>${kTotal ? `<span class="badge b-brand">Cumplimiento ${fmtPct(kTotal.peso ?? kTotal.cumplimiento, 1)}</span>` : ''}</div>
      ${R.kpis ? `<div class="grid">${R.kpis.filter((k) => k !== kTotal).map((k) => {
        if (k.target == null || k.target === '') return `<div class="row small"><span style="flex:1">${esc(k.indicador)}</span><b>${fmtNum(k.actual, 1)}</b></div>`;
        const esPct = (k.target ?? 0) <= 1 && (k.actual ?? 0) <= 1; const f = (v) => (esPct ? fmtPct(v, 1) : fmtNum(v, 1));
        const pct = Math.max(0, Math.min(1, k.cumplimiento || 0));
        return `<div><div class="row small"><b style="flex:1">${esc(k.indicador)}</b><span>${f(k.actual)} / meta ${f(k.target)}</span></div>
          <div class="bar"><i style="width:${pct * 100}%;background:${pct >= 0.85 ? 'var(--ok)' : pct >= 0.5 ? 'var(--warn)' : 'var(--bad)'}"></i></div></div>`;
      }).join('')}</div>` : '<div class="muted small">Esta semana no trae la hoja General de DiDi.</div>'}
    </div>
  </div>

  <h2 style="margin:4px 0 10px">Reclutamiento</h2>
  <div class="cols-2b">
    <div class="card">
      <div class="card-h"><h2 style="flex:1">Por reclutador</h2><span class="small muted">al día de hoy</span></div>
      ${R.porReclutador.length ? `<div class="table-wrap" style="border:0"><table class="t resp"><thead><tr><th>Reclutador</th><th class="num">Esperando</th><th class="num">Conduciendo</th><th class="num">Activados ${semanaLabel(w)}</th></tr></thead><tbody>
        ${R.porReclutador.map((r) => `<tr style="cursor:default"><td><b>${esc(r.nombre)}</b></td><td class="num">${r.esperando}</td><td class="num">${r.conduciendo}</td><td class="num"><b>${r.activados}</b></td></tr>`).join('')}
      </tbody></table></div>` : '<div class="muted small">Sin reclutas registrados.</div>'}
    </div>
    <div class="card">
      <div class="card-h"><h2 style="flex:1">Activados en ${semanaLabel(w)} (para pago)</h2><span class="badge b-ok">${R.activados.length}</span></div>
      ${R.activados.length ? `<div class="grid small">${R.activados.map((a) => `<div class="row" data-ir="#/reclutamiento?chofer=${encodeURIComponent(a.id)}" style="cursor:pointer"><b style="flex:1">${esc(titulo(a.nombre || ''))}</b>
        <span class="muted">1er viaje ${esc(a.primer || '—')}</span><span class="badge">${esc(a.rec ? usuarioNombre(a.rec) : 'Sin reclutador')}</span></div>`).join('')}</div>`
      : '<div class="muted small">Nadie hizo su primer viaje esta semana.</div>'}
    </div>
  </div>`;
}

async function exportar(R, w) {
  try {
    const XLSX = await cargarXLSX(); const wb = XLSX.utils.book_new();
    const o = R.op || {}; const p = R.opPrev || {};
    const res = [
      ['Resumen semanal', semanaLabelInfo(w, S.data.semanas_info)], [],
      ['Asignaciones', 'Esta semana', 'Semana anterior'],
      ['Conductores con datos', o.n, p.n ?? ''], ['Viajes totales', o.viajes, p.viajes ?? ''], ['Con al menos 1 viaje', o.activos, p.activos ?? ''],
      ['Viajes por conductor', +(o.vpc || 0).toFixed(1), p.vpc != null ? +p.vpc.toFixed(1) : ''], ['Horas conectado promedio', +(o.hpc || 0).toFixed(1), p.hpc != null ? +p.hpc.toFixed(1) : ''],
      ['Ingreso por viajes', Math.round(o.ingreso || 0), p.ingreso != null ? Math.round(p.ingreso) : ''],
      ['Segmento A', R.segs.A, R.segsPrev.A], ['Segmento B', R.segs.B, R.segsPrev.B], ['Segmento C', R.segs.C, R.segsPrev.C], [],
      ['Indicadores DiDi', 'Actual', 'Meta', 'Cumplimiento'], ...(R.kpis || []).map((k) => [k.indicador, k.actual, k.target, k.cumplimiento ?? k.peso]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(res), 'Resumen');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(Object.entries(R.contactos).map(([, x]) => ({ persona: x.nombre, whatsapp: x.whatsapp, llamadas: x.llamada, visitas: x.visita, choferes_contactados: x.choferes.size, respondio_si: x.si, respondio_no: x.no }))), 'Seguimiento equipo');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(R.porReclutador.map((r) => ({ reclutador: r.nombre, esperando: r.esperando, conduciendo: r.conduciendo, [`activados ${semanaLabel(w)}`]: r.activados }))), 'Reclutamiento');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(R.activados.map((a) => ({ nombre: a.nombre, id_conductor: a.id, fecha_primer_viaje: a.primer, reclutado_por: a.rec ? usuarioNombre(a.rec) : '' }))), 'Activados');
    XLSX.writeFile(wb, `Resumen_semanal_${w}_${marca().archivo}.xlsx`);
  } catch (e) { toast(e.message, { tipo: 'err' }); }
}
