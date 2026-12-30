// Datos 100% ficticios para demostraciones, capturas y video. Ningún nombre, teléfono o CURP es real.
import { PLANTILLAS } from './plantillas.js';
let sem = 7; const rnd = () => ((sem = (sem * 16807) % 2147483647) / 2147483647);
const ent = (a, b) => Math.floor(a + rnd() * (b - a + 1)); const de = (xs) => xs[ent(0, xs.length - 1)];
const NOM = ['Andrés', 'Beatriz', 'Carlos', 'Daniela', 'Ernesto', 'Fernanda', 'Gabriel', 'Hilda', 'Iván', 'Julia', 'Kevin', 'Lorena', 'Marcos', 'Norma', 'Óscar', 'Patricia', 'Ramiro', 'Sofía', 'Tomás', 'Úrsula', 'Víctor', 'Ximena', 'Yahir', 'Zulema'];
const APE = ['Arroyo', 'Bosque', 'Campos', 'Del Río', 'Estrella', 'Fuentes', 'Granados', 'Huerta', 'Islas', 'Jardín', 'Laguna', 'Montes', 'Naranjo', 'Olmos', 'Prado', 'Robles', 'Sierra', 'Torres', 'Valle', 'Zamora'];
const EQUIPO = ['laura', 'miguel', 'sandra', 'pablo'];
const iso = (d) => d.toISOString(); const dia = (d) => iso(d).slice(0, 10);

function semanaIso(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7)).padStart(2, '0')}`;
}

export function sembrar(hash) {
  const ahora = new Date(); const T = { Usuarios: [], Choferes: [], Semanas: [], Seguimiento: [], Plantillas: [], Config: [], Mensajes: [], Finanzas: [] };
  const lunes = new Date(ahora); lunes.setHours(0, 0, 0, 0); lunes.setDate(lunes.getDate() - ((lunes.getDay() || 7) - 1));
  const W = [1, 2, 3].map((k) => { const d = new Date(lunes); d.setDate(d.getDate() - 7 * k + 3); return semanaIso(d); });
  const us = [['demo', 'Roberto Aliado', 'admin'], ['laura', 'Laura Equipo', 'reclutador'], ['miguel', 'Miguel Equipo', 'reclutador'], ['sandra', 'Sandra Equipo', 'reclutador'], ['pablo', 'Pablo Equipo', 'reclutador'], ['dev', 'ITIA', 'dev']];
  us.forEach(([usuario, nombre, rol], i) => T.Usuarios.push({ usuario, nombre, rol, activo: true, telefono: '', password: hash('demo1234'), ultimo_acceso: iso(new Date(ahora - i * 47 * 6e4)) }));
  const nombre = (() => { const usados = new Set(); return () => { let n; do n = `${de(NOM)} ${de(APE)} ${de(APE)}`; while (usados.has(n)); usados.add(n); return n; }; })();
  const cel = (i) => `810000${String(1000 + i)}`;
  let n = 0;
  const evento = (c, usuario, tipo, fecha, resultado, plantilla = '') => T.Seguimiento.push({ id: c.id, ts: `${iso(fecha)}#${String(n++).padStart(6, '0')}`, fecha: iso(fecha), gpk: 'F', usuario, usuario_nombre: us.find((u) => u[0] === usuario)[1], tipo, resultado, nota: '', plantilla, extra: { nombre: c.nombre } });
  const semanaPasada = (k) => new Date(lunes.getTime() - 7 * 864e5 * k + ent(0, 4) * 864e5 + ent(9, 18) * 36e5 + ent(0, 59) * 6e4);
  const estaSemana = () => { const ini = lunes.getTime() + 9 * 36e5; const tope = ahora.getTime() - 5 * 6e4; return new Date(tope <= ini ? tope : ini + rnd() * (tope - ini)); };

  for (let i = 0; i < 240; i++) {
    const c = { id: `58000${String(10000 + i)}`, nombre: nombre(), curp: `DEMO${String(i).padStart(6, '0')}DEMO00`, celular: cel(i), ciudad: 'Monterrey', orden_lista: i + 1, fuentes: new Set(['asignados']),
      asignado_a: i < 220 ? EQUIPO[Math.floor(i / 55)] : undefined, estatus_contacto: 'pendiente', contactos: 0, creado_en: iso(semanaPasada(3)), semanas_desde_dft: ent(2, 60), fecha_primer_viaje: '2026-05-10', fecha_ultimo_viaje: dia(new Date(lunes - ent(1, 5) * 864e5)) };
    const base = rnd() < 0.12 ? 0 : ent(18, 118); let v2 = base; const tend = rnd();
    let v1 = Math.max(0, Math.round(v2 * (0.85 + rnd() * 0.35))); let v0 = tend < 0.11 ? (v1 < 60 ? 0 : Math.round(v1 * 0.55)) : Math.max(0, Math.round(v1 * (0.75 + rnd() * 0.6)));
    if (tend > 0.95) v0 += ent(18, 40);
    [v0, v1, v2].forEach((v, k) => T.Semanas.push({ semana: W[k], id: c.id, fuente: 'asignados', viajes: v, tsh: +(v * (0.42 + rnd() * 0.12)).toFixed(1), ingreso: Math.round(v * ent(62, 84)), importado_en: iso(lunes) }));
    if (c.asignado_a) {
      for (const k of [2, 1]) if (rnd() < [0.9, 0.74, 0.82, 0.55][EQUIPO.indexOf(c.asignado_a)]) evento(c, c.asignado_a, rnd() < 0.8 ? 'whatsapp' : 'llamada', semanaPasada(k), 'Contactado', 'Seguimiento');
      const seg = v0 === 0 ? 'A' : v0 < 70 ? 'B' : 'C';
      if (rnd() < [0.78, 0.6, 0.66, 0.42][EQUIPO.indexOf(c.asignado_a)]) {
        const f = estaSemana(); const tipo = rnd() < 0.8 ? 'whatsapp' : 'llamada'; const est = de(['contactado', 'contactado', 'respondio', 'respondio', 'se_queda', 'sin_respuesta', 'visita_agendada']);
        evento(c, c.asignado_a, tipo, f, tipo === 'llamada' ? 'Contestó' : 'Mensaje enviado', tipo === 'whatsapp' ? { A: 'A · Sin viajes', B: 'B · Horas a la baja', C: 'C · Alto potencial' }[seg] : '');
        Object.assign(c, { estatus_contacto: est, contactos: ent(1, 4), ultimo_contacto: { fecha: iso(f), por: c.asignado_a, tipo }, bienvenida_enviada: iso(semanaPasada(2)) });
      }
    }
    T.Choferes.push(c);
  }
  const DOC = ['Aprobado', 'Aprobado', 'Aprobado', 'Sin subir', 'Rechazado'];
  for (let i = 0; i < 96; i++) {
    const maneja = i < 38; const didi = i >= 84; const quien = didi ? undefined : EQUIPO[[0, 1, 2, 0, 3, 2, 1, 0, 2, 1][i % 10]]; const act = maneja ? W[Math.min(2, Math.floor(i / 13))] : undefined;
    const c = { id: `59000${String(10000 + i)}`, nombre: nombre(), curp: `DEMO${String(500 + i).padStart(6, '0')}DEMO00`, celular: cel(500 + i), ciudad: 'Monterrey', estatus_contacto: 'pendiente', contactos: 0, fuentes: new Set([maneja ? 'productividad' : 'conversion']),
      reclutado_por: quien, reclutado_en: iso(semanaPasada(ent(1, 3))), estatus_didi: maneja ? 'Primer viaje' : i % 5 === 0 ? 'Listo para conducir' : 'En proceso', creado_en: iso(semanaPasada(3)),
      docs: maneja || i % 5 === 0 ? { ine: 'Aprobado', licencia: 'Aprobado', tarjeta: 'Aprobado', foto: 'Aprobado' } : { ine: de(DOC), licencia: de(DOC), tarjeta: de(DOC), foto: 'Aprobado' } };
    if (maneja) { Object.assign(c, { conduciendo_manual: true, activado_semana: act, fecha_primer_viaje: dia(new Date(lunes - (W.indexOf(act) * 7 + ent(2, 6)) * 864e5)) }); T.Semanas.push({ semana: W[0], id: c.id, fuente: 'productividad', viajes: ent(5, 64), tsh: ent(4, 34), ingreso: ent(500, 4600) }); }
    if (quien) c[`lista_${quien}`] = [maneja ? 'conduciendo' : i % 7 === 0 ? 'aprobados sin carro' : 'esperando status'];
    T.Choferes.push(c);
  }
  [[0, 0], [1, -0.05], [2, -0.09]].forEach(([k, d]) => T.Semanas.push({ semana: W[k], id: '_GENERAL', kpis: [
    { indicador: 'Conductores contactados', actual: 0.88 + d, target: 0.9, cumplimiento: (0.88 + d) / 0.9, peso: 0.3 }, { indicador: 'Nuevos conductores activados', actual: 13 + k, target: 15, cumplimiento: (13 - k) / 15, peso: 0.3 },
    { indicador: 'Retención de conductores', actual: 0.83 + d, target: 0.85, cumplimiento: (0.83 + d) / 0.85, peso: 0.25 }, { indicador: 'Recuperación', actual: 6, target: 10, cumplimiento: 0.6, peso: 0.15 },
    { indicador: 'Total', actual: null, target: null, cumplimiento: 0.89 + d, peso: 0.89 + d }] }));
  // Ganancias: 12 semanas de historial (las 3 últimas salen de las métricas de arriba)
  T.Semanas.filter((s) => s.id !== '_GENERAL').forEach((s) => T.Finanzas.push({ semana: s.semana, id: s.id, fuente: s.fuente, viajes: s.viajes, tsh: s.tsh, ingreso: s.ingreso }));
  const base3 = T.Finanzas.filter((s) => s.semana === W[2]);
  for (let k = 4; k <= 12; k++) { const d = new Date(lunes); d.setDate(d.getDate() - 7 * k + 3); const w = semanaIso(d); const f = 1 - (k - 3) * 0.035 + Math.sin(k * 1.7) * 0.06; base3.forEach((s) => { const v = Math.round(s.viajes * f * (0.8 + rnd() * 0.4)); T.Finanzas.push({ ...s, semana: w, viajes: v, tsh: +(v * 0.47).toFixed(1), ingreso: Math.round(v * ent(62, 84)) }); }); }
  // Cuentas bloqueadas por DiDi, en distintas etapas
  [[8, 'en_soporte', 'mal_uso', 9, 'DEMO-1042', 'Soporte pidió una identificación; ya se envió.'], [61, 'apelacion', 'robo_identidad', 16, 'DEMO-0987', 'Se mandó la denuncia. Esperando resolución.'], [130, 'por_reportar', 'documentos', 2, '', 'La licencia aparece vencida.'], [175, 'reactivado', 'mal_uso', 24, 'DEMO-0911', 'DiDi restableció la cuenta.']].forEach(([i, estado, motivo, dias, folio, nota]) => {
    const c = T.Choferes[i]; const f = new Date(ahora - dias * 864e5); const act = new Date(ahora - Math.min(dias, dias === 16 ? 7 : 1) * 864e5);
    c.bloqueo = { estado, motivo, fecha: dia(f), responsable: c.asignado_a, activo: estado !== 'reactivado', folio, ultima_nota: nota, registrado_en: iso(f), actualizado_en: iso(act), actualizado_por: c.asignado_a, cerrado_en: estado === 'reactivado' ? iso(act) : null };
    evento(c, c.asignado_a, 'bloqueo', f, 'Cuenta bloqueada'); T.Seguimiento[T.Seguimiento.length - 1].nota = nota;
  });
  const ren = (n) => dia(new Date(ahora.getTime() + n * 864e5));
  T.Config.push({ clave: 'ganancia_pct', valor: [{ desde: T.Finanzas.map((s) => s.semana).sort()[0], pct: 4, por: 'Roberto Aliado' }, { desde: W[1], pct: 5, por: 'Roberto Aliado' }] },
    { clave: 'suscripcion', valor: { estado: 'activa', plan: 'mensual', ultima_renovacion: ren(-26), proximo_cobro: ren(5), historial: [] } });
  T.Plantillas.push(...PLANTILLAS.map((p) => ({ ...p, actualizado_en: iso(lunes) })));
  T.Config.push({ clave: 'version', valor: 1 }, { clave: 'semanas_info', valor: {} }, { clave: 'importaciones', valor: [0, 1, 2].map((k) => ({ fecha: iso(new Date(lunes.getTime() + 34e6 - k * 7 * 864e5)), usuario: 'Laura Equipo', semana: W[k], archivo: 'Lista de conductores asignados.xlsx', tipo: 'asignados', resumen: { nuevos: k === 2 ? 240 : 0, actualizados: k === 2 ? 0 : 240 }, depuradas: [] })) });
  return T;
}
