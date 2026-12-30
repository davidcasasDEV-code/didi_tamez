// Reporte ejecutivo semanal en PDF (se genera en el navegador con jsPDF; no pasa por ningún servidor).
import { marca } from './api.js';
import { S, usuarioNombre, esAdmin } from './app.js';
import { semanaLabel, semanaLabelInfo } from './logic.js';
import { titulo } from './util.js';

const LIBS = [
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',
];
let cargadas;
export function cargarLibs() {
  cargadas ||= LIBS.reduce((p, src) => p.then(() => new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar el generador de PDF'));
    document.head.appendChild(s);
  })), Promise.resolve());
  return cargadas;
}
export async function logoDataUrl() {
  try {
    const b = await (await fetch('assets/didi-mark.jpg')).blob();
    return await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });
  } catch { return null; }
}

// ---------- formato (solo caracteres que soporta la fuente estándar del PDF)
export const n0 = (v) => (v == null || Number.isNaN(+v) ? '-' : Math.round(+v).toLocaleString('es-MX'));
export const n1 = (v) => (v == null || Number.isNaN(+v) ? '-' : (+v).toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
export const money = (v) => (v == null ? '-' : '$' + Math.round(+v).toLocaleString('es-MX'));
export const pct = (v, d = 0) => (v == null || !Number.isFinite(+v) ? '-' : `${(+v * 100).toFixed(d)}%`);
const delta = (a, b) => (b ? (a - b) / b : null);
const deltaTxt = (d) => (d == null ? '' : `${d > 0 ? '+' : ''}${(d * 100).toFixed(0)}% vs sem. anterior`);
export const limpio = (t) => String(t ?? '').replace(/[^\u0000-ÿ–—‘’“”•€]/g, '');

export const C = {
  marca: [255, 80, 0], marca2: [255, 122, 61], suave: [255, 241, 234], texto: [31, 27, 24], gris: [111, 102, 96],
  linea: [233, 228, 223], ok: [19, 138, 77], mal: [198, 40, 40], aviso: [176, 106, 0], A: [217, 45, 32], B: [29, 95, 209], Cc: [47, 42, 38],
};

/** Hallazgos en lenguaje simple para la primera página. */
function hallazgos(R, w, wPrev) {
  const o = R.op || {}; const p = R.opPrev; const out = [];
  const dv = delta(o.viajes, p?.viajes);
  if (o.n) out.push(`Los ${n0(o.n)} conductores asignados hicieron ${n0(o.viajes)} viajes${dv != null ? ` (${dv >= 0 ? '+' : ''}${(dv * 100).toFixed(0)}% vs ${semanaLabel(wPrev)})` : ''}, ${n1(o.vpc)} viajes por conductor.`);
  if (o.n) out.push(`${n0(o.activos)} de ${n0(o.n)} (${pct(o.activos / o.n)}) hicieron al menos un viaje en la semana; ${R.segs.A} quedaron sin viajes (segmento A).`);
  out.push(`Segmentos de contacto: A ${R.segs.A} · B ${R.segs.B} · C ${R.segs.C}${wPrev ? ` (antes: ${R.segsPrev.A} · ${R.segsPrev.B} · ${R.segsPrev.C})` : ''}.`);
  const k = (R.kpis || []).filter((x) => x.target != null && x.target !== '' && !/total/i.test(x.indicador));
  const total = (R.kpis || []).find((x) => /total/i.test(x.indicador));
  if (total) {
    const bajo = k.filter((x) => (x.cumplimiento ?? 1) < 1).sort((a, b) => (a.cumplimiento ?? 1) - (b.cumplimiento ?? 1))[0];
    out.push(`Cumplimiento semanal DiDi: ${pct(total.peso ?? total.cumplimiento, 1)}.${bajo ? ` Indicador más bajo: "${limpio(bajo.indicador)}" al ${pct(bajo.cumplimiento)} de la meta.` : ''}`);
  }
  const cont = Object.values(R.contactos);
  if (cont.length) {
    const tot = new Set(cont.flatMap((x) => [...x.choferes])).size;
    const top = cont.sort((a, b) => b.choferes.size - a.choferes.size)[0];
    out.push(R.rec ? `${limpio(R.recNombre)} contactó a ${n0(tot)} choferes distintos en la semana.` : `El equipo contactó a ${n0(tot)} choferes distintos; quien más contactó fue ${limpio(top.nombre)} (${top.choferes.size}).`);
  } else out.push('No se registraron contactos en el portal durante la semana.');
  if (R.activados.length) {
    const por = {}; R.activados.forEach((a) => { const k2 = a.rec ? usuarioNombre(a.rec) : 'Sin reclutador'; por[k2] = (por[k2] || 0) + 1; });
    out.push(`${R.activados.length === 1 ? '1 recluta hizo' : `${R.activados.length} reclutas hicieron`} su primer viaje (activados para pago): ${Object.entries(por).map(([k2, v]) => `${limpio(k2)} ${v}`).join(', ')}.`);
  } else out.push('Ningún recluta hizo su primer viaje en la semana.');
  return out;
}

export async function reportePdf(R, w, wPrev, ini, fin) {
  await cargarLibs();
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 14; let y = 0;
  const logo = await logoDataUrl();
  const fc = (d) => d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
  const setC = (c) => doc.setTextColor(...c);

  // ---------- encabezado
  doc.setFillColor(...C.marca); doc.rect(0, 0, W, 30, 'F');
  if (logo) doc.addImage(logo, 'JPEG', M, 7, 16, 16);
  setC([255, 255, 255]); doc.setFont('helvetica', 'bold'); doc.setFontSize(17);
  doc.text('Reporte ejecutivo semanal', M + 21, 14);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  doc.text(limpio(`${marca().empresa} · Aliado Autorizado de DiDi · ${R.rec ? `Reporte de ${R.recNombre}` : 'Todo el equipo'}`), M + 21, 20.5);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
  doc.text(limpio(semanaLabelInfo(w, S.data.semanas_info)), W - M, 14, { align: 'right' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
  doc.text(`${fc(ini)} – ${fc(new Date(fin - 1))}`, W - M, 20.5, { align: 'right' });
  y = 40;

  const titulo2 = (t) => { setC(C.texto); doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5); doc.text(t, M, y); doc.setDrawColor(...C.marca); doc.setLineWidth(0.6); doc.line(M, y + 1.8, M + 14, y + 1.8); y += 7; };
  const salto = (alto) => { if (y + alto > 280) { doc.addPage(); y = 18; } };

  // ---------- resumen ejecutivo
  titulo2('Resumen ejecutivo');
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10); setC(C.texto);
  for (const h of hallazgos(R, w, wPrev)) {
    const lines = doc.splitTextToSize(limpio(h), W - 2 * M - 6);
    salto(lines.length * 4.8 + 1.5);
    doc.setFillColor(...C.marca); doc.circle(M + 1.3, y - 1.2, 0.9, 'F');
    doc.text(lines, M + 5, y); y += lines.length * 4.8 + 1.5;
  }
  y += 3;

  // ---------- tarjetas de indicadores
  titulo2(limpio(`Asignaciones · ${R.rec ? `asignados a ${R.recNombre}: ` : ''}${n0(R.op?.n)} conductores`));
  const o = R.op || {}; const p = R.opPrev || {};
  const total = (R.kpis || []).find((x) => /total/i.test(x.indicador));
  const tarjetas = [
    ['Viajes totales', n0(o.viajes), delta(o.viajes, p.viajes)],
    ['Con al menos 1 viaje', `${n0(o.activos)} (${pct(o.n ? o.activos / o.n : 0)})`, delta(o.activos, p.activos)],
    ['Viajes por conductor', n1(o.vpc), delta(o.vpc, p.vpc)],
    ['Horas conectado (prom.)', n1(o.hpc), delta(o.hpc, p.hpc)],
    esAdmin() ? ['Ingreso por viajes', money(o.ingreso), delta(o.ingreso, p.ingreso)] : ['Contactados en la semana', n0(new Set(Object.values(R.contactos).flatMap((x) => [...x.choferes])).size), null],
    ['Cumplimiento DiDi', total ? pct(total.peso ?? total.cumplimiento, 1) : '-', null],
  ];
  const tw = (W - 2 * M - 2 * 4) / 3, th = 21;
  tarjetas.forEach(([lbl, val, d], i) => {
    const x = M + (i % 3) * (tw + 4), yy = y + Math.floor(i / 3) * (th + 4);
    doc.setFillColor(...C.suave); doc.roundedRect(x, yy, tw, th, 2.5, 2.5, 'F');
    setC(C.gris); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text(lbl, x + 4, yy + 6);
    setC(C.texto); doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text(limpio(val), x + 4, yy + 13.5);
    if (d != null) { setC(d >= 0 ? C.ok : C.mal); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.text(deltaTxt(d), x + 4, yy + 18.3); }
  });
  y += 2 * (th + 4) + 4;

  // ---------- gráficas: viajes por conductor (tendencia) y segmentos A/B/C
  const serie = R.serie || [];
  if (serie.length) {
    salto(62);
    const gw = (W - 2 * M - 8) / 2, gh = 46, gy = y + 8;
    setC(C.texto); doc.setFont('helvetica', 'bold'); doc.setFontSize(10);
    doc.text('Viajes por conductor por semana', M, y + 3);
    doc.text('Segmentos de contacto por semana', M + gw + 8, y + 3);
    // barras simples
    const maxV = Math.max(1, ...serie.map((s) => s.vpc || 0));
    const bw = Math.min(18, (gw - 10) / serie.length - 6);
    doc.setDrawColor(...C.linea); doc.setLineWidth(0.3); doc.line(M, gy + gh, M + gw, gy + gh);
    serie.forEach((s, i) => {
      const h = Math.max(1, ((s.vpc || 0) / maxV) * (gh - 10)); const x = M + 6 + i * ((gw - 10) / serie.length);
      doc.setFillColor(...(s.w === w ? C.marca : C.marca2)); doc.rect(x, gy + gh - h, bw, h, 'F');
      setC(C.texto); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.text(n1(s.vpc), x + bw / 2, gy + gh - h - 1.5, { align: 'center' });
      setC(C.gris); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.text(semanaLabel(s.w), x + bw / 2, gy + gh + 4.5, { align: 'center' });
    });
    // barras apiladas A/B/C
    const x0 = M + gw + 8; const maxT = Math.max(1, ...serie.map((s) => s.segs.A + s.segs.B + s.segs.C));
    doc.line(x0, gy + gh, x0 + gw, gy + gh);
    serie.forEach((s, i) => {
      const x = x0 + 6 + i * ((gw - 10) / serie.length); let base = gy + gh;
      [['A', C.A], ['B', C.B], ['C', C.Cc]].forEach(([k, col]) => {
        const h = (s.segs[k] / maxT) * (gh - 10); if (h <= 0) return;
        doc.setFillColor(...col); doc.rect(x, base - h, bw, h, 'F');
        if (h > 4) { setC([255, 255, 255]); doc.setFontSize(7.5); doc.setFont('helvetica', 'bold'); doc.text(String(s.segs[k]), x + bw / 2, base - h / 2 + 1.2, { align: 'center' }); }
        base -= h;
      });
      setC(C.gris); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.text(semanaLabel(s.w), x + bw / 2, gy + gh + 4.5, { align: 'center' });
    });
    // leyenda
    [['A sin viajes', C.A], ['B horas a la baja', C.B], ['C alto potencial', C.Cc]].forEach(([t, col], i) => {
      const lx = x0 + i * 30; doc.setFillColor(...col); doc.rect(lx, gy + gh + 7.5, 2.6, 2.6, 'F'); setC(C.gris); doc.setFontSize(7.5); doc.text(t, lx + 3.6, gy + gh + 9.7);
    });
    y = gy + gh + 16;
  }

  // ---------- radar de desempeño del equipo
  const COL = [[255, 80, 0], [29, 95, 209], [19, 138, 77], [142, 68, 173], [192, 57, 43], [22, 160, 133]];
  if (R.radar) {
    salto(95); titulo2('Desempeño del equipo (100% = el mejor en cada eje)');
    const cx = W / 2, cy = y + 40, r0 = 32, n = R.radar.ejes.length;
    const pto = (i, v) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + Math.cos(a) * r0 * v, cy + Math.sin(a) * r0 * v]; };
    const poligono = (pts, estilo) => doc.lines(pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]), pts[0][0], pts[0][1], [1, 1], estilo, true);
    doc.setDrawColor(...C.linea); doc.setLineWidth(0.25);
    [0.25, 0.5, 0.75, 1].forEach((k) => poligono(R.radar.ejes.map((_, i) => pto(i, k)), 'S'));
    R.radar.ejes.forEach((e, i) => {
      const [x, yy] = pto(i, 1); doc.line(cx, cy, x, yy);
      const [lx, ly] = pto(i, 1.22); setC(C.gris); doc.setFontSize(7.8); doc.setFont('helvetica', 'normal');
      doc.text(limpio(e), lx, ly + 1, { align: Math.abs(lx - cx) < 3 ? 'center' : lx > cx ? 'left' : 'right' });
    });
    R.radar.filas.forEach((fila, k) => {
      const col = COL[k % COL.length]; const pts = fila.valores.map((v, i) => pto(i, Math.max(0.03, v)));
      doc.setGState(new doc.GState({ opacity: 0.18 })); doc.setFillColor(...col); poligono(pts, 'F');
      doc.setGState(new doc.GState({ opacity: 1 })); doc.setDrawColor(...col); doc.setLineWidth(0.6); poligono(pts, 'S');
    });
    let lx = M; const ly = cy + r0 + 12;
    R.radar.filas.forEach((fila, k) => { doc.setFillColor(...COL[k % COL.length]); doc.rect(lx, ly - 2.4, 3, 3, 'F'); setC(C.texto); doc.setFontSize(8.5); doc.text(limpio(fila.nombre), lx + 4.5, ly); lx += doc.getTextWidth(limpio(fila.nombre)) + 12; });
    y = ly + 8;
  }

  // ---------- tablas
  const tabla = (head, body, opts = {}) => {
    doc.autoTable({
      startY: y, head: [head], body, margin: { left: M, right: M }, theme: 'grid',
      styles: { font: 'helvetica', fontSize: 8.8, cellPadding: 1.8, textColor: C.texto, lineColor: C.linea, lineWidth: 0.2 },
      headStyles: { fillColor: C.marca, textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [250, 248, 246] }, ...opts,
    });
    y = doc.lastAutoTable.finalY + 8;
  };
  if (R.radar) {
    tabla(['Persona', ...R.radar.ejes], R.radar.filas.map((f) => [limpio(f.nombre), ...f.crudos.map((v, i) => (i === 2 ? pct(v) : n0(v)))]),
      { styles: { fontSize: 7.8, cellPadding: 1.5 }, columnStyles: Object.fromEntries(R.radar.ejes.map((_, i) => [i + 1, { halign: 'right' }])) });
  }

  const conMeta = (R.kpis || []).filter((k) => (k.target != null && k.target !== '') || /total/i.test(k.indicador));
  const otros = (R.kpis || []).filter((k) => !conMeta.includes(k));
  if (conMeta.length) {
    salto(30); titulo2('Indicadores DiDi');
    tabla(['Indicador', 'Actual', 'Meta', 'Cumplimiento'], conMeta.map((k) => {
      const esPct = (k.target ?? 2) <= 1 && (k.actual ?? 2) <= 1;
      const f = (v) => (v == null || v === '' ? '-' : esPct ? pct(v, 1) : n1(v));
      return [limpio(k.indicador), f(k.actual), f(k.target), k.cumplimiento != null && k.cumplimiento !== '' ? pct(k.cumplimiento) : (/total/i.test(k.indicador) ? pct(k.peso, 1) : '-')];
    }), { columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } } });
  }
  if (otros.length) {
    salto(25);
    tabla(['Otros datos de DiDi (recompensas)', 'Valor'], otros.map((k) => [limpio(k.indicador), n1(k.actual)]), { columnStyles: { 1: { halign: 'right' } } });
  }

  if (R.caidas?.length) {
    salto(30); titulo2('Mayor caída de viajes (contactar primero)');
    tabla(['Conductor', 'Viajes antes', 'Viajes ahora', 'Caída', 'Segmento', 'Asignado a'],
      R.caidas.map((c) => [limpio(titulo(c.nombre || '')), n0(c.antes), n0(c.ahora), `-${n0(c.caida)}`, c.seg || '-', limpio(c.asignado ? usuarioNombre(c.asignado) : 'Sin asignar')]),
      { columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right', textColor: C.mal }, 4: { halign: 'center' } } });
  }
  if (R.aumentos?.length) {
    salto(30); titulo2('Mayor aumento de viajes (a quién le va mejor)');
    tabla(['Conductor', 'Viajes antes', 'Viajes ahora', 'Aumento', '¿Lo contactamos?', 'Asignado a'],
      R.aumentos.map((c) => [limpio(titulo(c.nombre || '')), n0(c.antes), n0(c.ahora), `+${n0(c.aumento)}`, c.contactado ? 'Sí' : 'No', limpio(c.asignado ? usuarioNombre(c.asignado) : 'Sin asignar')]),
      { columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right', textColor: C.ok }, 4: { halign: 'center' } } });
    const cont = R.aumentos.filter((c) => c.contactado).length;
    setC(C.gris); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
    doc.text(`${cont} de ${R.aumentos.length} habían recibido seguimiento del equipo (WhatsApp, llamada o visita).`, M, y - 4); y += 2;
  }

  const cont = Object.entries(R.contactos);
  salto(30); titulo2('Seguimiento del equipo en la semana');
  if (cont.length) {
    tabla(['Persona', 'WhatsApp', 'Llamadas', 'Visitas', 'Choferes contactados', 'Resp. SÍ / NO'],
      cont.sort((a, b) => b[1].choferes.size - a[1].choferes.size).map(([, x]) => [limpio(x.nombre), x.whatsapp, x.llamada, x.visita, x.choferes.size, `${x.si} / ${x.no}`]),
      { columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'center' } } });
  } else { setC(C.gris); doc.setFontSize(9.5); doc.text('Sin contactos registrados en el portal esta semana.', M, y); y += 8; }
  if (R.porAsignado.length) {
    salto(25);
    tabla(['Avance sobre sus asignados', 'Asignados', 'Contactados en la semana', '% avance'],
      R.porAsignado.map((r) => [limpio(r.nombre), r.asignados, r.contactados, pct(r.asignados ? r.contactados / r.asignados : 0)]),
      { columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } } });
  }

  salto(30); titulo2('Reclutamiento');
  if (R.porReclutador.length) {
    tabla(['Reclutador', 'Esperando estatus', 'Conduciendo', `Activados ${semanaLabel(w)}`],
      R.porReclutador.map((r) => [limpio(r.nombre), r.esperando, r.conduciendo, r.activados]),
      { columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } } });
  }
  salto(25);
  setC(C.texto); doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5); doc.text(`Activados en ${semanaLabel(w)} (primer viaje, base para el pago): ${R.activados.length}`, M, y); y += 4;
  if (R.activados.length) {
    tabla(['Nombre', 'ID DiDi', 'Fecha del primer viaje', 'Reclutado por'],
      R.activados.map((a) => [limpio(titulo(a.nombre || '')), /^(CURP|TEL)-/.test(a.id) ? '-' : a.id, a.primer || '-', limpio(a.rec ? usuarioNombre(a.rec) : 'Sin reclutador')]));
  } else y += 4;

  // ---------- pie de página
  const paginas = doc.getNumberOfPages();
  const gen = new Date().toLocaleString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setDrawColor(...C.linea); doc.setLineWidth(0.3); doc.line(M, 287, W - M, 287);
    setC(C.gris); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5);
    doc.text(limpio(`Generado el ${gen} por ${S.yo.nombre} · Portal ${marca().portal} · Uso interno, contiene datos personales`), M, 291.5);
    doc.text(`Página ${i} de ${paginas}`, W - M, 291.5, { align: 'right' });
  }
  doc.save(`Reporte_ejecutivo_${w}${R.rec ? `_${R.recNombre.replace(/\s+/g, '_')}` : ''}_${marca().archivo}.pdf`);
}
