// Cálculo de ganancias (sin pantalla, para poder probarlo): ganancia = ingreso por viajes × % vigente en cada semana.
import { segmentoSemana } from './logic.js';

/** % vigente en una semana: el último que se definió con inicio en esa semana o antes. */
export const pctDe = (lista, semana) => (lista || []).filter((x) => x.desde <= semana).sort((a, b) => a.desde.localeCompare(b.desde)).pop()?.pct ?? null;

/**
 * D = respuesta de /ganancias, personas = Map(id → { ch }), umbrales = reglas de segmento.
 * f = { desde, hasta, rec, seg, ciudad, q }. Devuelve los totales por semana, por chofer y por responsable.
 */
export function calcular(D, personas, umbrales, f = {}) {
  const col = Object.fromEntries(D.columnas.map((c, i) => [c, i]));
  const todas = D.semanas; const hasta = todas.includes(f.hasta) ? f.hasta : todas[todas.length - 1]; const desde = todas.includes(f.desde) && f.desde <= hasta ? f.desde : todas[Math.max(0, todas.indexOf(hasta) - 7)];
  const responsable = (id) => { const c = personas.get(id)?.ch; return c?.asignado_a || c?.reclutado_por || ''; };
  const porChofer = new Map();
  for (const r of D.filas) {
    const id = r[col.id]; if (!porChofer.has(id)) porChofer.set(id, {});
    porChofer.get(id)[r[col.semana]] = { fuente: r[col.fuente], viajes: r[col.viajes], tsh: r[col.tsh], ingreso: r[col.ingreso] };
  }
  const q = String(f.q || '').trim().toLowerCase();
  const pasa = (id) => {
    const c = personas.get(id)?.ch;
    if (f.rec === '_none' ? responsable(id) : f.rec && responsable(id) !== f.rec) return false;
    if (f.ciudad && String(c?.ciudad || '').trim().toLowerCase() !== f.ciudad) return false;
    return !q || `${c?.nombre || ''} ${id}`.toLowerCase().includes(q);
  };
  const vacio = (w) => ({ w, pct: pctDe(D.pct, w), n: 0, activos: 0, viajes: 0, tsh: 0, ingreso: 0 });
  const sem = Object.fromEntries(todas.map((w) => [w, vacio(w)]));
  const enRango = todas.filter((w) => w >= desde && w <= hasta);
  const choferes = []; const equipo = {};
  const i0 = todas.indexOf(hasta); const previa = i0 > 0 ? todas[i0 - 1] : null; const cambios = [];
  for (const [id, m] of porChofer) {
    if (!pasa(id)) continue;
    const orden = Object.keys(m).sort(); const c = { id, nombre: personas.get(id)?.ch.nombre || 'Chofer eliminado', responsable: responsable(id), viajes: 0, ingreso: 0, ganancia: 0 };
    const cuenta = (w) => m[w] && (!f.seg || segmentoSemana(m[w], m[orden[orden.indexOf(w) - 1]], umbrales) === f.seg);
    for (const w of orden) {
      const s = sem[w]; if (!s || !cuenta(w)) continue;
      const x = m[w]; s.n++; s.viajes += x.viajes; s.tsh += x.tsh; s.ingreso += x.ingreso; if (x.viajes > 0) s.activos++;
      if (w >= desde && w <= hasta) { c.viajes += x.viajes; c.ingreso += x.ingreso; c.ganancia += x.ingreso * ((s.pct || 0) / 100); }
    }
    if (c.ingreso || c.viajes) {
      choferes.push(c);
      const e = (equipo[c.responsable] ||= { u: c.responsable, choferes: 0, viajes: 0, ingreso: 0, ganancia: 0 });
      e.choferes++; e.viajes += c.viajes; e.ingreso += c.ingreso; e.ganancia += c.ganancia;
    }
    // Subidas y caídas: solo quien tiene dato en las dos semanas (no confunde a quien DiDi dejó de mandar)
    if (previa && m[previa] && cuenta(hasta)) {
      const dif = m[hasta].ingreso - m[previa].ingreso;
      if (dif) cambios.push({ id, nombre: c.nombre, responsable: c.responsable, antes: m[previa].ingreso, ahora: m[hasta].ingreso, dif });
    }
  }
  for (const s of Object.values(sem)) s.ganancia = s.pct == null ? null : s.ingreso * (s.pct / 100);
  const serie = enRango.map((w) => sem[w]);
  const suma = (k) => serie.reduce((a, s) => a + (s[k] || 0), 0);
  const total = { ingreso: suma('ingreso'), viajes: suma('viajes'), ganancia: serie.some((s) => s.pct != null) ? suma('ganancia') : null, sinPct: serie.filter((s) => s.pct == null).map((s) => s.w) };
  choferes.sort((a, b) => b.ingreso - a.ingreso);
  return {
    desde, hasta, previa, serie, total, ult: sem[hasta], ant: previa ? sem[previa] : null, choferes,
    equipo: Object.values(equipo).sort((a, b) => b.ingreso - a.ingreso),
    suben: cambios.filter((x) => x.dif > 0).sort((a, b) => b.dif - a.dif).slice(0, 10), bajan: cambios.filter((x) => x.dif < 0).sort((a, b) => a.dif - b.dif).slice(0, 10),
  };
}
