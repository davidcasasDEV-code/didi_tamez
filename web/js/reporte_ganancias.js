// Reporte de ganancias en PDF (solo administrador). Se genera en el navegador, igual que el reporte ejecutivo.
import { marca } from './api.js';
import { S, usuarioNombre } from './app.js';
import { semanaLabel } from './logic.js';
import { titulo } from './util.js';
import { cargarLibs, logoDataUrl, n0, money, pct, limpio, C } from './reporte_pdf.js';

export async function reporteGanancias(R, { filtro = '', parcial = () => false } = {}) {
  await cargarLibs(); const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210; const M = 14; let y = 0; const logo = await logoDataUrl(); const hay = R.total.ganancia != null; const k = hay ? 'ganancia' : 'ingreso';
  const color = (c) => doc.setTextColor(...c); const fuente = (n, b) => { doc.setFont('helvetica', b ? 'bold' : 'normal'); doc.setFontSize(n); };
  const sem = (w) => `${semanaLabel(w)} de ${w.slice(0, 4)}`; const u = R.ult; const a = R.ant; const dif = (x, z) => (x != null && z ? (x - z) / z : null);
  const signo = (d) => `${d > 0 ? '+' : ''}${(d * 100).toFixed(1)}%`; const quien = (x) => limpio(x ? usuarioNombre(x) : 'Sin asignar');
  doc.setFillColor(...C.marca); doc.rect(0, 0, W, 30, 'F'); if (logo) doc.addImage(logo, 'JPEG', M, 7, 16, 16);
  color([255, 255, 255]); fuente(17, true); doc.text('Reporte de ganancias', M + 21, 14); fuente(10); doc.text(limpio(`${marca().empresa} · Aliado Autorizado de DiDi${filtro ? ` · ${filtro}` : ''}`), M + 21, 20.5);
  fuente(11, true); doc.text(`${sem(R.desde)} a ${sem(R.hasta)}`, W - M, 14, { align: 'right' }); fuente(9.5); doc.text('Confidencial', W - M, 20.5, { align: 'right' }); y = 40;
  const h2 = (t) => { color(C.texto); fuente(12.5, true); doc.text(t, M, y); doc.setDrawColor(...C.marca); doc.setLineWidth(0.6); doc.line(M, y + 1.8, M + 14, y + 1.8); y += 7; };
  const salto = (alto) => { if (y + alto > 280) { doc.addPage(); y = 18; } };

  h2('En resumen'); fuente(10);
  const top = R.choferes.slice(0, 10); const d1 = dif(u[k], a?.[k]);
  const frases = [
    hay ? `En ${sem(R.hasta)} la ganancia fue de ${money(u.ganancia)} (${u.pct ?? 0}% de ${money(u.ingreso)} de ingreso por viajes)${d1 != null ? `, ${signo(d1)} contra ${semanaLabel(R.previa)}` : ''}.`
      : `En ${sem(R.hasta)} el ingreso por viajes fue de ${money(u.ingreso)}${d1 != null ? `, ${signo(d1)} contra ${semanaLabel(R.previa)}` : ''}. Falta definir el porcentaje de ganancia.`,
    `En ${R.serie.length} semana(s) ${hay ? `la ganancia acumulada es de ${money(R.total.ganancia)} sobre ${money(R.total.ingreso)} de ingreso` : `el ingreso acumulado es de ${money(R.total.ingreso)}`}.`,
    R.total.ingreso ? `Los ${top.length} choferes que más aportan generan ${pct(top.reduce((x, c) => x + c.ingreso, 0) / R.total.ingreso)} del ingreso.` : '',
    hay && R.total.sinPct.length ? `Sin porcentaje definido en ${R.total.sinPct.map(semanaLabel).join(', ')}: esas semanas no suman a la ganancia.` : '',
    parcial(R.hasta) ? `${semanaLabel(R.hasta)} sigue en curso; sus montos pueden subir.` : '',
  ].filter(Boolean);
  for (const t of frases) { const ls = doc.splitTextToSize(limpio(t), W - 2 * M - 6); doc.setFillColor(...C.marca); doc.circle(M + 1.3, y - 1.2, 0.9, 'F'); doc.text(ls, M + 5, y); y += ls.length * 4.8 + 1.5; }
  y += 4;
  const tj = [[hay ? `Ganancia ${semanaLabel(R.hasta)}` : 'Ingreso del periodo', money(hay ? u.ganancia : R.total.ingreso), hay ? d1 : null], [`Ingreso ${semanaLabel(R.hasta)}`, money(u.ingreso), dif(u.ingreso, a?.ingreso)], [hay ? 'Ganancia por chofer activo' : 'Ingreso por chofer activo', money(u.activos ? u[k] / u.activos : null), null]];
  const tw = (W - 2 * M - 8) / 3; tj.forEach(([l, v, d], i) => { const x = M + i * (tw + 4); doc.setFillColor(...C.suave); doc.roundedRect(x, y, tw, 21, 2.5, 2.5, 'F'); color(C.gris); fuente(8.5); doc.text(l, x + 4, y + 6); color(C.texto); fuente(15, true); doc.text(v, x + 4, y + 13.5); if (d != null) { color(d >= 0 ? C.ok : C.mal); fuente(8); doc.text(`${signo(d)} vs ${semanaLabel(R.previa)}`, x + 4, y + 18.3); } });
  y += 30;

  // Gráfica: se rotulan la última semana y la más alta; la tabla de abajo trae todas
  h2(`${hay ? 'Ganancia' : 'Ingreso por viajes'} por semana`);
  const s = R.serie; const gh = 42; const max = Math.max(1, ...s.map((x) => x[k] || 0)); const paso = (W - 2 * M) / s.length; const bw = Math.min(9, paso * 0.6); const pico = s.findIndex((x) => (x[k] || 0) === max); const cada = Math.ceil(13 / paso);
  s.forEach((x, i) => {
    const h = ((x[k] || 0) / max) * (gh - 8); const px = M + i * paso + (paso - bw) / 2; doc.setFillColor(...(parcial(x.w) ? [255, 190, 160] : C.marca)); if (h > 0) doc.rect(px, y + gh - h, bw, h, 'F');
    if (h > 0 && (i === s.length - 1 || (i === pico && (s.length - 1 - pico) * paso > 20))) { color(C.texto); fuente(8.5, true); doc.text(money(x[k]), Math.min(px + bw / 2, W - M - 9), y + gh - h - 1.8, { align: 'center' }); }
    if ((s.length - 1 - i) % cada === 0) { color(C.gris); fuente(8); doc.text(semanaLabel(x.w), px + bw / 2, y + gh + 4.5, { align: 'center' }); }
  });
  doc.setDrawColor(...C.linea); doc.setLineWidth(0.3); doc.line(M, y + gh, W - M, y + gh); y += gh + 13;

  const der = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, { halign: 'right' }]));
  const tabla = (head, body, columnStyles) => { doc.autoTable({ startY: y, head: [head], body, margin: { left: M, right: M, bottom: 16 }, theme: 'grid', columnStyles, didParseCell: (d) => { if (d.section === 'head' && columnStyles[d.column.index]) d.cell.styles.halign = 'right'; }, styles: { font: 'helvetica', fontSize: 8.8, cellPadding: 1.8, textColor: C.texto, lineColor: C.linea, lineWidth: 0.2 }, headStyles: { fillColor: C.marca, textColor: [255, 255, 255], fontStyle: 'bold' }, alternateRowStyles: { fillColor: [250, 248, 246] } }); y = doc.lastAutoTable.finalY + 10; };
  const g = (...x) => (hay ? x : []);
  salto(30); h2('Detalle por semana');
  tabla(['Semana', 'Con viajes', 'Viajes', 'Ingreso', ...g('%', 'Ganancia')], [...s].reverse().map((x) => [sem(x.w) + (parcial(x.w) ? ' (en curso)' : ''), n0(x.activos), n0(x.viajes), money(x.ingreso), ...g(x.pct == null ? '-' : `${x.pct}%`, money(x.ganancia))]), der(5));
  salto(30); h2('Choferes que más aportan');
  tabla(['Chofer', 'Viajes', 'Ingreso', ...g('Ganancia'), 'Responsable'], top.map((c) => [limpio(titulo(c.nombre)), n0(c.viajes), money(c.ingreso), ...g(money(c.ganancia)), quien(c.responsable)]), der(hay ? 3 : 2));
  for (const [t, xs, sg] of [['Mayores caídas de ingreso', R.bajan, '-'], ['Mayores subidas de ingreso', R.suben, '+']]) if (xs.length) { salto(30); h2(`${t} (${semanaLabel(R.previa)} a ${semanaLabel(R.hasta)})`); tabla(['Chofer', 'Antes', 'Ahora', 'Cambio', 'Responsable'], xs.map((c) => [limpio(titulo(c.nombre)), money(c.antes), money(c.ahora), `${sg}${money(Math.abs(c.dif))}`, quien(c.responsable)]), der(3)); }
  salto(30); h2('Por responsable');
  tabla(['Persona', 'Choferes', 'Viajes', 'Ingreso', ...g('Ganancia'), 'Parte'], R.equipo.map((e) => [quien(e.u), n0(e.choferes), n0(e.viajes), money(e.ingreso), ...g(money(e.ganancia)), pct(R.total.ingreso ? e.ingreso / R.total.ingreso : 0)]), der(5));

  const n = doc.getNumberOfPages(); const gen = new Date().toLocaleString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setDrawColor(...C.linea); doc.setLineWidth(0.3); doc.line(M, 287, W - M, 287); color(C.gris); fuente(7.5); doc.text(limpio(`Generado el ${gen} por ${S.yo.nombre} · Portal ${marca().portal} · Confidencial, solo administradores`), M, 291.5); doc.text(`Página ${i} de ${n}`, W - M, 291.5, { align: 'right' }); }
  doc.save(`Reporte_ganancias_${R.desde}_a_${R.hasta}_${marca().archivo}.pdf`);
}
