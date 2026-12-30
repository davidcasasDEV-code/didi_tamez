// Ganancias del aliado (solo administrador): cuánto deja cada semana el ingreso por viajes de los choferes.
// El servidor solo entrega estos datos a un administrador; aquí se filtran y se grafican.
import { S, ir, recargar, usuarioNombre } from '../app.js';
import { api, marca } from '../api.js';
import { esc, icon, fmtNum, fmtMoney, fmtPct, titulo, toast, modal, confirmar, cargarXLSX } from '../util.js';
import { semanaLabel } from '../logic.js';
import { calcular, pctDe } from '../ganancias_calc.js';

const KPI_DINERO = /ganancia|recompensa|bono|ingreso|pago|multiplicador/i;
let cache = null;
const olvidar = () => { cache = null; };
window.addEventListener('demo-cambio', olvidar);
/** Se vuelve a pedir si hubo una importación nueva, cambió el % o pasaron 5 minutos. */
async function datos() {
  const clave = `${S.yo.usuario}|${S.data.importaciones?.[0]?.fecha || ''}|${S.data.semanas.join()}`;
  if (cache?.clave !== clave || Date.now() - cache.t > 3e5) cache = { clave, t: Date.now(), p: api('/ganancias') };
  try { return await cache.p; } catch (e) { olvidar(); throw e; }
}
const anio = (w) => w.slice(0, 4);
/** "Sem 52"; lleva el año si el rango cruza de uno a otro. */
const etiqueta = (w, serie) => (serie && anio(serie[0].w) !== anio(serie[serie.length - 1].w) ? `${semanaLabel(w)} ’${anio(w).slice(2)}` : semanaLabel(w));
const parcial = (w) => !!S.data.semanas_info?.[w]?.parcial;
const cambio = (a, b) => {
  if (a == null || !b) return '';
  const p = (a - b) / b; const c = p > 0.005 ? 'up' : p < -0.005 ? 'down' : 'flat';
  return `<span class="trend ${c}">${p > 0 ? '▲' : p < 0 ? '▼' : '•'} ${Math.abs(p * 100).toFixed(1)}%</span>`;
};
const compacto = (n) => (n >= 1e6 ? `$${(n / 1e6).toLocaleString('es-MX', { maximumFractionDigits: 1 })} M` : n >= 1e4 ? `$${fmtNum(n / 1e3)} mil` : fmtMoney(n));

// ---------------------------------------------------------------- gráfica (una serie: barras con detalle al pasar el cursor)
function escala(max) {
  if (!(max > 0)) return [0, 1];
  const paso = [1, 2, 2.5, 5, 10].map((k) => k * 10 ** Math.floor(Math.log10(max / 4))).find((x) => max / x <= 4.5);
  return Array.from({ length: Math.ceil(max / paso) + 1 }, (_, i) => i * paso);
}
function barras(serie, k, { ancho = 640, alto = 230, ejes = true } = {}) {
  const izq = ejes ? 64 : 4; const sup = 22; const inf = 24; const H = alto - sup - inf; const paso = (ancho - izq - 4) / serie.length; const bw = Math.min(24, paso * 0.62);
  const t = escala(Math.max(...serie.map((s) => s[k] || 0))); const max = t[t.length - 1]; const y = (v) => sup + H - (v / max) * H;
  const cada = Math.ceil(46 / paso); const tope = serie.reduce((a, s, i) => ((s[k] || 0) > (serie[a][k] || 0) ? i : a), 0); const ult = serie.length - 1;
  return `<svg class="gchart" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="${k === 'ganancia' ? 'Ganancia' : 'Ingreso por viajes'} por semana">
    ${ejes ? t.map((v) => `<line x1="${izq}" x2="${ancho}" y1="${y(v)}" y2="${y(v)}" stroke="var(--border)"/><text x="${izq - 8}" y="${y(v) + 4}" text-anchor="end">${compacto(v)}</text>`).join('') : `<line x1="0" x2="${ancho}" y1="${sup + H}" y2="${sup + H}" stroke="var(--border)"/>`}
    ${serie.map((s, i) => {
      const v = s[k] || 0; const h = Math.max(v ? 2 : 0, (v / max) * H); const x = izq + i * paso + (paso - bw) / 2; const r = Math.min(4, h); const b = sup + H;
      const rotulo = i === ult || (i === tope && (ult - tope) * paso > 64);
      return `<g class="gb" tabindex="0" data-i="${i}"><rect x="${izq + i * paso}" y="${sup}" width="${paso}" height="${H}" fill="transparent"/>
        <path d="M${x},${b}V${b - h + r}q0,-${r} ${r},-${r}h${bw - 2 * r}q${r},0 ${r},${r}V${b}z" fill="var(--brand)" ${parcial(s.w) ? 'opacity=".45"' : ''}/>
        ${rotulo && v ? `<text class="gv" x="${Math.min(x + bw / 2, ancho - 30)}" y="${b - h - 7}" text-anchor="middle">${compacto(v)}</text>` : ''}
        ${(ult - i) % cada === 0 ? `<text x="${x + bw / 2}" y="${alto - 6}" text-anchor="middle">${esc(semanaLabel(s.w))}</text>` : ''}</g>`;
    }).join('')}</svg>`;
}
function conectarGrafica(cont, serie) {
  const tip = document.createElement('div'); tip.className = 'gtip hidden'; cont.appendChild(tip);
  const ver = (g) => {
    const s = serie[+g.dataset.i]; tip.textContent = '';
    const l = (a, b, fuerte) => { const d = document.createElement('div'); const v = document.createElement('b'); v.textContent = b; const t = document.createElement('span'); t.textContent = a; d.append(v, t); if (fuerte) d.className = 'gt1'; tip.append(d); };
    if (s.ganancia != null) l(`ganancia (${s.pct}%)`, fmtMoney(s.ganancia), true);
    l('ingreso por viajes', fmtMoney(s.ingreso), s.ganancia == null); l('viajes', fmtNum(s.viajes)); l('choferes con viajes', fmtNum(s.activos));
    const h = document.createElement('div'); h.className = 'small'; h.textContent = `${semanaLabel(s.w)} de ${anio(s.w)}${parcial(s.w) ? ' · en curso' : ''}`; tip.prepend(h);
    tip.classList.remove('hidden');
    const c = cont.getBoundingClientRect(); const r = g.getBoundingClientRect();
    tip.style.left = `${Math.max(0, Math.min(c.width - tip.offsetWidth, r.left - c.left + r.width / 2 - tip.offsetWidth / 2))}px`; tip.style.top = '0px';
  };
  cont.querySelectorAll('.gb').forEach((g) => { g.onpointerenter = () => ver(g); g.onfocus = () => ver(g); g.onclick = () => ver(g); });
  cont.onpointerleave = () => tip.classList.add('hidden'); cont.addEventListener('focusout', () => tip.classList.add('hidden'));
}

// ---------------------------------------------------------------- pantalla
const filtros0 = () => ({ desde: '', hasta: '', rec: '', seg: '', ciudad: '', q: '' });
export async function renderGanancias(el) {
  if (!el.querySelector('#gan')) el.innerHTML = '<div class="topbar"><div><h1>Ganancias</h1><div class="muted">Solo para administradores</div></div></div><div id="gan"><div class="card muted">Cargando…</div></div>';
  let D; try { D = await datos(); } catch (e) { const g = el.querySelector('#gan'); if (g) g.innerHTML = `<div class="card err">${esc(e.message)}</div>`; return; }
  if (el.dataset.vista !== 'ganancias' || !S.data) return;
  if (!D.semanas.length) { el.innerHTML = `<div class="card empty"><h2>Aún no hay ingresos cargados</h2><p>Al importar los Excel semanales de DiDi aquí verás el ingreso y tu ganancia por semana.</p><button class="btn primary" id="gimp">${icon('upload')} Importar Excel</button></div>`; el.querySelector('#gimp').onclick = () => ir('importar'); return; }
  const f = (S.ui.gan ||= filtros0()); const R = calcular(D, S.d, S.data.umbrales, f); const hayPct = R.total.ganancia != null;
  if (!hayPct) S.ui.ganK = 'ingreso'; else S.ui.ganK ||= 'ganancia';
  const k = S.ui.ganK; const u = R.ult; const a = R.ant; const s = R.serie; const vigente = pctDe(D.pct, D.semanas[D.semanas.length - 1]);
  const ciudades = new Map(); for (const d of S.d.values()) { const c = String(d.ch.ciudad || '').trim(); if (c) ciudades.set(c.toLowerCase(), titulo(c)); }
  const top = R.choferes.slice(0, 10); const parte = R.total.ingreso ? top.reduce((x, c) => x + c.ingreso, 0) / R.total.ingreso : 0;
  const didi = (S.data.general[R.hasta] || []).filter((x) => KPI_DINERO.test(x.indicador)).filter((x, i, xs) => xs.findIndex((y) => y.indicador === x.indicador && y.actual === x.actual) === i);
  const opSem = (v) => D.semanas.map((w) => `<option value="${w}" ${w === v ? 'selected' : ''}>${semanaLabel(w)} · ${anio(w)}</option>`).join('');
  const tile = (l, v, sub, extra = '') => `<div class="kpi"><div class="lbl">${l}</div><div class="val">${v}</div><div class="sub">${sub} ${extra}</div></div>`;
  const quien = (x) => (x ? usuarioNombre(x) : 'Sin asignar');
  const filaCh = (c, tds) => `<tr ${S.d.has(c.id) ? `data-ch="${esc(c.id)}"` : 'style="cursor:default"'}><td><b>${esc(titulo(c.nombre))}</b><div class="small muted">${esc(quien(c.responsable))}</div></td>${tds}</tr>`;
  const movs = (xs, c, vacio) => (xs.length ? `<div class="table-wrap gtop" style="border:0"><table class="t resp"><thead><tr><th>Chofer</th><th class="num">Antes</th><th class="num">Ahora</th><th class="num">Cambio</th></tr></thead><tbody>
    ${xs.map((x) => filaCh(x, `<td class="num">${fmtMoney(x.antes)}</td><td class="num">${fmtMoney(x.ahora)}</td><td class="num"><span class="trend ${c}">${x.dif > 0 ? '+' : '-'}${fmtMoney(Math.abs(x.dif))}</span></td>`)).join('')}</tbody></table></div>` : `<div class="muted small">${vacio}</div>`);

  el.innerHTML = `
  <div class="topbar" id="gan"><div><h1>Ganancias</h1><div class="muted">Solo para administradores · ${esc(etiqueta(R.desde, s))} a ${esc(etiqueta(R.hasta, s))}</div></div><div class="spacer"></div>
    <button class="btn" id="gpct">${icon('edit')} ${vigente == null ? 'Definir mi porcentaje' : `Mi porcentaje: ${vigente}%`}</button>
    <button class="btn" id="gxls">${icon('down')} Exportar Excel</button>
    <button class="btn primary" id="gpdf">${icon('doc')} Reporte de ganancias PDF</button></div>
  ${!hayPct ? `<div class="card aviso-warn row"><div style="flex:1;min-width:220px"><b>Falta definir tu porcentaje de ganancia.</b><div class="small">Mientras tanto se muestra solo el ingreso por viajes de tus choferes.</div></div><button class="btn sm primary" id="gpct2">Definir porcentaje</button></div>`
    : R.total.sinPct.length ? `<div class="card aviso-warn small">Sin porcentaje en ${R.total.sinPct.map(semanaLabel).join(', ')}: esas semanas no suman a la ganancia.</div>` : ''}
  ${parcial(R.hasta) ? `<div class="card aviso-warn small"><b>${semanaLabel(R.hasta)} sigue en curso.</b> Sus montos van a subir cuando importes la semana completa.</div>` : ''}
  <div class="filters">
    <input class="input search" id="gq" placeholder="Buscar chofer…" value="${esc(f.q)}">
    <select class="input" data-f="desde" aria-label="Desde la semana">${opSem(R.desde)}</select><select class="input" data-f="hasta" aria-label="Hasta la semana">${opSem(R.hasta)}</select>
    <select class="input" data-f="rec"><option value="">Responsable: todos</option>${S.data.usuarios.map((x) => `<option value="${esc(x.usuario)}" ${f.rec === x.usuario ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}<option value="_none" ${f.rec === '_none' ? 'selected' : ''}>Sin asignar</option></select>
    <select class="input" data-f="seg"><option value="">Segmento: todos</option>${['A', 'B', 'C'].map((x) => `<option value="${x}" ${f.seg === x ? 'selected' : ''}>Segmento ${x}</option>`).join('')}</select>
    ${ciudades.size > 1 ? `<select class="input" data-f="ciudad"><option value="">Ciudad: todas</option>${[...ciudades].sort((x, y) => x[1].localeCompare(y[1])).map(([c, n]) => `<option value="${esc(c)}" ${f.ciudad === c ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` : ''}
    ${Object.values(f).some(Boolean) ? '<button class="btn" id="glimpiar">Limpiar</button>' : ''}
  </div>
  <div class="kpis">
    ${hayPct ? tile(`Ganancia ${semanaLabel(R.hasta)}`, fmtMoney(u.ganancia), `${u.pct == null ? 'sin %' : `${u.pct}% del ingreso`}`, cambio(u.ganancia, a?.ganancia)) : ''}
    ${tile(`Ingreso ${semanaLabel(R.hasta)}`, fmtMoney(u.ingreso), a ? `vs ${semanaLabel(R.previa)}` : 'por viajes', cambio(u.ingreso, a?.ingreso))}
    ${hayPct ? tile('Ganancia del periodo', fmtMoney(R.total.ganancia), `${s.length} semana(s)`) : tile('Ingreso del periodo', fmtMoney(R.total.ingreso), `${s.length} semana(s)`)}
    ${tile(hayPct ? 'Ganancia por chofer activo' : 'Ingreso por chofer activo', fmtMoney(u.activos ? (hayPct ? u.ganancia : u.ingreso) / u.activos : null), `${fmtNum(u.activos)} con viajes en ${semanaLabel(R.hasta)}`)}
    ${tile(hayPct ? 'Ganancia por viaje' : 'Ingreso por viaje', u.viajes ? `$${fmtNum((hayPct ? u.ganancia : u.ingreso) / u.viajes, 2)}` : '—', `${fmtNum(u.viajes)} viajes`)}
  </div>
  <div class="card" style="margin-bottom:14px"><div class="card-h" style="flex-wrap:wrap"><h2 style="flex:1">${k === 'ganancia' ? 'Ganancia' : 'Ingreso por viajes'} por semana</h2>
    ${hayPct ? `<div class="tabs" style="margin:0"><button class="tab ${k === 'ganancia' ? 'active' : ''}" data-k="ganancia">Ganancia</button><button class="tab ${k === 'ingreso' ? 'active' : ''}" data-k="ingreso">Ingreso</button></div>` : ''}</div>
    <div class="gwrap" id="gch"></div></div>
  <div class="cols-2b" style="margin-bottom:14px">
    <div class="card"><h2 style="margin-bottom:8px">Detalle por semana</h2><div class="table-wrap galto" style="border:0"><table class="t resp"><thead><tr><th>Semana</th><th class="num">Con viajes</th><th class="num">Viajes</th><th class="num">Ingreso</th>${hayPct ? '<th class="num">%</th><th class="num">Ganancia</th>' : ''}<th class="num">Cambio</th></tr></thead><tbody>
      ${[...s].reverse().map((x) => { const p = D.semanas.indexOf(x.w) > 0 && s.find((z) => z.w === D.semanas[D.semanas.indexOf(x.w) - 1]); return `<tr style="cursor:default"><td class="nowrap"><b>${esc(etiqueta(x.w, s))}</b>${parcial(x.w) ? ' <span class="badge b-warn">en curso</span>' : ''}</td><td class="num">${fmtNum(x.activos)}</td><td class="num">${fmtNum(x.viajes)}</td><td class="num">${fmtMoney(x.ingreso)}</td>${hayPct ? `<td class="num">${x.pct == null ? '—' : `${x.pct}%`}</td><td class="num"><b>${fmtMoney(x.ganancia)}</b></td>` : ''}<td class="num nowrap">${p ? cambio(x.ingreso, p.ingreso) : '—'}</td></tr>`; }).join('')}
    </tbody></table></div><div class="small muted" style="margin-top:6px">El cambio compara el ingreso contra la semana anterior.</div></div>
    <div class="card"><div class="card-h"><h2 style="flex:1">Quiénes aportan más</h2></div><div class="small muted" style="margin:-6px 0 8px">Los primeros ${top.length} generan ${fmtPct(parte)} del ingreso del periodo.</div>
      <div class="table-wrap gtop" style="border:0"><table class="t resp"><thead><tr><th>Chofer</th><th class="num">Viajes</th><th class="num">Ingreso</th>${hayPct ? '<th class="num">Ganancia</th>' : ''}</tr></thead><tbody>
      ${top.map((c) => filaCh(c, `<td class="num">${fmtNum(c.viajes)}</td><td class="num">${fmtMoney(c.ingreso)}</td>${hayPct ? `<td class="num"><b>${fmtMoney(c.ganancia)}</b></td>` : ''}`)).join('') || '<tr><td colspan="4" class="muted">Sin choferes con estos filtros</td></tr>'}</tbody></table></div></div>
  </div>
  ${R.previa ? `<div class="cols-2b" style="margin-bottom:14px">
    <div class="card"><div class="card-h"><h2 style="flex:1">Más bajaron su ingreso</h2><span class="small muted">${semanaLabel(R.previa)} → ${semanaLabel(R.hasta)}</span></div>${movs(R.bajan, 'down', 'Nadie bajó.')}</div>
    <div class="card"><div class="card-h"><h2 style="flex:1">Más subieron su ingreso</h2><span class="small muted">${semanaLabel(R.previa)} → ${semanaLabel(R.hasta)}</span></div>${movs(R.suben, 'up', 'Nadie subió.')}</div></div>` : ''}
  <div class="cols-2b">
    <div class="card"><h2 style="margin-bottom:8px">Por responsable</h2><div class="table-wrap" style="border:0"><table class="t resp"><thead><tr><th>Persona</th><th class="num">Choferes</th><th class="num">Ingreso</th>${hayPct ? '<th class="num">Ganancia</th>' : ''}<th class="num">Parte</th></tr></thead><tbody>
      ${R.equipo.map((e) => `<tr style="cursor:default"><td><b>${esc(quien(e.u))}</b></td><td class="num">${fmtNum(e.choferes)}</td><td class="num">${fmtMoney(e.ingreso)}</td>${hayPct ? `<td class="num"><b>${fmtMoney(e.ganancia)}</b></td>` : ''}<td class="num">${fmtPct(R.total.ingreso ? e.ingreso / R.total.ingreso : 0)}</td></tr>`).join('')}</tbody></table></div>
      <div class="small muted" style="margin-top:6px">Quien tiene asignado hoy al chofer o, si no tiene, quien lo reclutó.</div></div>
    ${didi.length ? `<div class="card"><h2 style="margin-bottom:8px">Lo que reporta DiDi en ${semanaLabel(R.hasta)}</h2><div class="grid">${didi.map((x) => `<div class="row small"><span style="flex:1">${esc(x.indicador)}</span><b>${/%/.test(x.indicador) && x.actual <= 1 ? fmtPct(x.actual, 1) : fmtNum(x.actual, 1)}</b></div>`).join('')}</div><div class="small muted" style="margin-top:8px">Viene tal cual en su Dashboard; no se suma a los cálculos de esta pantalla.</div></div>` : ''}
  </div>`;

  const ch = el.querySelector('#gch'); ch.innerHTML = barras(s, k, { ancho: Math.max(300, ch.clientWidth), alto: 240 }); conectarGrafica(ch, s);
  const set = (p) => { Object.assign(f, p); if (f.desde && f.hasta && f.desde > f.hasta) f[p.desde ? 'hasta' : 'desde'] = p.desde || p.hasta; renderGanancias(el); };
  el.querySelectorAll('[data-f]').forEach((x) => (x.onchange = () => set(['desde', 'hasta'].includes(x.dataset.f) ? { desde: el.querySelector('[data-f=desde]').value, hasta: el.querySelector('[data-f=hasta]').value, [x.dataset.f]: x.value } : { [x.dataset.f]: x.value })));
  let t; el.querySelector('#gq').oninput = (e) => { clearTimeout(t); t = setTimeout(async () => { f.q = e.target.value; await renderGanancias(el); const i = el.querySelector('#gq'); i?.focus(); i?.setSelectionRange(i.value.length, i.value.length); }, 250); };
  el.querySelector('#glimpiar')?.addEventListener('click', () => { S.ui.gan = filtros0(); renderGanancias(el); });
  el.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => { S.ui.ganK = b.dataset.k; renderGanancias(el); }));
  el.querySelectorAll('[data-ch]').forEach((r) => (r.onclick = () => { location.hash = `#/ganancias?chofer=${encodeURIComponent(r.dataset.ch)}`; }));
  el.querySelector('#gpct').onclick = () => editarPct(D, el); el.querySelector('#gpct2')?.addEventListener('click', () => editarPct(D, el));
  el.querySelector('#gxls').onclick = () => exportar(R, D, hayPct, quien);
  el.querySelector('#gpdf').onclick = (e) => pdf(e.currentTarget, R, f);
}

// ---------------------------------------------------------------- porcentaje
function editarPct(D, el) {
  const lista = [...D.pct].sort((a, b) => b.desde.localeCompare(a.desde)); const ultima = D.semanas[D.semanas.length - 1];
  const defecto = lista.length ? ultima : D.semanas[0]; // la primera vez cubre todo el historial
  const m = modal(`<h2>Mi porcentaje de ganancia</h2><p class="muted small">Se aplica al ingreso por viajes de tus choferes. Es confidencial: solo lo ven los administradores.</p>
    <form id="fpct" class="grid"><div class="grid" style="grid-template-columns:1fr 1fr">
      <label class="field">Porcentaje (%)<input class="input" name="pct" type="number" min="0.01" max="100" step="0.01" required value="${lista[0]?.pct ?? ''}" placeholder="Ej. 5"></label>
      <label class="field">Aplica desde<select class="input" name="desde">${[...D.semanas].reverse().map((w) => `<option value="${w}" ${w === defecto ? 'selected' : ''}>${semanaLabel(w)} · ${anio(w)}</option>`).join('')}</select></label></div>
      <div class="small muted">Las semanas anteriores conservan el porcentaje que tenían.</div>
      <div class="actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>
    ${lista.length ? `<h3 style="margin:14px 0 8px">Historial</h3><div class="grid small">${lista.map((x) => `<div class="row"><b>${x.pct}%</b><span style="flex:1">desde ${semanaLabel(x.desde)} de ${anio(x.desde)} <span class="muted">· ${esc(x.por || '')}</span></span><button class="btn sm danger" data-quitar="${esc(x.desde)}">Quitar</button></div>`).join('')}</div>` : ''}`);
  const listo = async (msg) => { olvidar(); m.close(); toast(msg); await recargar(); renderGanancias(el); };
  m.el.querySelector('#fpct').onsubmit = async (e) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target));
    try { await api('/ganancias/pct', { method: 'PUT', body: { pct: Number(f.pct), desde: f.desde } }); await listo('Porcentaje guardado'); } catch (err) { toast(err.message, { tipo: 'err' }); }
  };
  m.el.querySelectorAll('[data-quitar]').forEach((b) => (b.onclick = async () => {
    if (!(await confirmar('Quitar este porcentaje: esas semanas tomarán el anterior, si existe.', { ok: 'Quitar', peligro: true }))) return;
    try { await api(`/ganancias/pct/${b.dataset.quitar}`, { method: 'DELETE' }); await listo('Porcentaje quitado'); } catch (err) { toast(err.message, { tipo: 'err' }); }
  }));
}

// ---------------------------------------------------------------- exportar
async function exportar(R, D, hayPct, quien) {
  try {
    const X = await cargarXLSX(); const wb = X.utils.book_new(); const r2 = (n) => (n == null ? '' : Math.round(n * 100) / 100); const g = (o) => (hayPct ? o : {});
    const hoja = (xs, n) => X.utils.book_append_sheet(wb, X.utils.json_to_sheet(xs), n);
    hoja(R.serie.map((s) => ({ semana: s.w, choferes_con_viajes: s.activos, viajes: s.viajes, horas: r2(s.tsh), ingreso_por_viajes: r2(s.ingreso), ...g({ porcentaje: s.pct ?? '', ganancia: r2(s.ganancia) }), en_curso: parcial(s.w) ? 'Sí' : '' })), 'Por semana');
    hoja(R.choferes.map((c) => ({ id_conductor: c.id, nombre: c.nombre, responsable: quien(c.responsable), viajes: c.viajes, ingreso_por_viajes: r2(c.ingreso), ...g({ ganancia: r2(c.ganancia) }) })), 'Por chofer');
    hoja(R.equipo.map((e) => ({ responsable: quien(e.u), choferes: e.choferes, viajes: e.viajes, ingreso_por_viajes: r2(e.ingreso), ...g({ ganancia: r2(e.ganancia) }) })), 'Por responsable');
    X.writeFile(wb, `Ganancias_${R.desde}_a_${R.hasta}_${marca().archivo}.xlsx`);
  } catch (e) { toast(e.message, { tipo: 'err' }); }
}
async function pdf(b, R, f = {}) {
  const t = b.innerHTML; b.disabled = true; b.textContent = 'Generando…';
  const filtro = [f.rec && (f.rec === '_none' ? 'Sin asignar' : usuarioNombre(f.rec)), f.seg && `Segmento ${f.seg}`, f.ciudad && titulo(f.ciudad), f.q && `"${f.q}"`].filter(Boolean).join(' · ');
  try { const { reporteGanancias } = await import('../reporte_ganancias.js'); await reporteGanancias(R, { filtro, parcial }); } catch (e) { toast(`No se pudo generar el PDF: ${e.message}`, { tipo: 'err' }); }
  b.disabled = false; b.innerHTML = t;
}
/** Botón del Resumen semanal: reporte de las últimas 8 semanas hasta la que se está viendo. */
export async function reporteGananciasBoton(b) {
  try { const D = await datos(); if (!D.semanas.length) { toast('Aún no hay ingresos cargados', { tipo: 'err' }); return; } await pdf(b, calcular(D, S.d, S.data.umbrales, { hasta: S.ui.resSemana })); } catch (e) { toast(e.message, { tipo: 'err' }); }
}

/** Tarjeta de Inicio (solo administrador). */
export async function pintarResumenGanancias(cont) {
  if (!cont) return; let D; try { D = await datos(); } catch { return; }
  if (!cont.isConnected || !D.semanas.length) return;
  const R = calcular(D, S.d, S.data.umbrales, {}); const u = R.ult; const a = R.ant; const hay = u.ganancia != null; const k = hay ? 'ganancia' : 'ingreso';
  cont.innerHTML = `<div class="card gan-inicio"><div><div class="lbl muted small">${hay ? 'Tu ganancia' : 'Ingreso por viajes'} · ${semanaLabel(R.hasta)}${parcial(R.hasta) ? ' (en curso)' : ''}</div><div class="gan-n">${fmtMoney(u[k])}</div><div class="small muted">${cambio(u[k], a?.[k])} ${a ? `vs ${semanaLabel(R.previa)}` : ''}</div></div>
    ${hay ? `<div><div class="muted small">Ingreso por viajes</div><div class="gan-n2">${fmtMoney(u.ingreso)}</div><div class="small muted">${fmtNum(u.activos)} choferes con viajes</div></div>` : ''}
    <div class="gwrap gmini"></div><div class="gan-b"><button class="btn sm" id="gver">Ver ganancias</button>${hay ? '' : '<button class="btn sm primary" id="gdef">Definir mi porcentaje</button>'}</div></div>`;
  const g = cont.querySelector('.gmini'); g.innerHTML = barras(R.serie, k, { ancho: Math.max(220, g.clientWidth), alto: 104, ejes: false }); conectarGrafica(g, R.serie);
  cont.querySelector('#gver').onclick = () => ir('ganancias'); cont.querySelector('#gdef')?.addEventListener('click', () => ir('ganancias'));
}
