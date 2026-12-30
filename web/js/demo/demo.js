// Servidor simulado del modo demo: mismas rutas que la API, con datos ficticios en memoria del navegador.
// Se carga solo cuando una cuenta DEV abre el demo. Aquí no se hace ninguna petición al servidor.
import { sembrar } from './datos.js';
import { UMBRALES } from './plantillas.js';
import { cargarXLSX } from '../util.js';

const T = sembrar(() => '');
T.Usuarios.forEach((u) => delete u.password);
let yo = T.Usuarios[0]; let version = 1; let umbrales = { ...UMBRALES }; let anexo = null; let n = 0;
export function verComo(usuario) { yo = T.Usuarios.find((u) => u.usuario === usuario && u.rol !== 'dev') || T.Usuarios[0]; }

const conf = (k) => T.Config.find((c) => c.clave === k);
const ahora = () => new Date().toISOString();
const dig = (v) => String(v || '').replace(/\D/g, '').slice(-10);
const falla = (m) => { throw new Error(m); };
const admin = () => yo.rol === 'admin' || falla('Solo un administrador puede hacer esto');
const DINERO = ['ingreso', 'iph', 'ipoh', 'subsidy'];
const ve = (c) => yo.rol === 'admin' || c.asignado_a === yo.usuario || !c.fuentes.has('asignados') || !!c.reclutado_por;
const salida = (x) => JSON.parse(JSON.stringify(x, (k, v) => (v instanceof Set ? [...v] : v)));
const chofer = (id) => T.Choferes.find((c) => c.id === id && ve(c)) || falla('Chofer no encontrado');
function evento(tipo, resultado, c, mas = {}) {
  const f = ahora(); version++;
  const e = { id: c?.id || '_SISTEMA', ts: `${f}#z${String(n++).padStart(6, '0')}`, fecha: f, gpk: 'F', usuario: yo.usuario, usuario_nombre: yo.nombre, tipo, resultado, nota: '', plantilla: '', extra: c ? { nombre: c.nombre } : undefined, ...mas };
  T.Seguimiento.push(e); return e;
}

function bootstrap() {
  const choferes = T.Choferes.filter(ve); const ids = new Set(choferes.map((c) => c.id)); const metricas = {}; const general = {};
  for (const { semana, id, kpis, importado_en, ...m } of T.Semanas) { if (id === '_GENERAL') general[semana] = kpis; else if (ids.has(id)) (metricas[id] ||= {})[semana] = yo.rol === 'admin' ? m : Object.fromEntries(Object.entries(m).filter(([k]) => !DINERO.includes(k))); }
  return { yo, usuarios: T.Usuarios.filter((u) => u.rol !== 'dev'), choferes, semanas: [...new Set(T.Semanas.map((s) => s.semana))].sort().reverse(), metricas, general,
    plantillas: T.Plantillas.sort((a, b) => (a.orden ?? 99) - (b.orden ?? 99)), umbrales, importaciones: conf('importaciones').valor, ajustes: { anexo_d: anexo, liga_salida: 'https://ejemplo.com/salir' }, semanas_info: {}, version, ...(yo.rol === 'admin' ? { suscripcion: { ...conf('suscripcion').valor, dias: 5, renovaciones: [] } } : {}) };
}
function actividad(q) {
  const ids = new Set(T.Choferes.filter(ve).map((c) => c.id));
  const xs = T.Seguimiento.filter((e) => yo.rol === 'admin' || (e.id.startsWith('_') ? e.usuario === yo.usuario || e.tipo === 'import' : ids.has(e.id))).sort((a, b) => (a.ts < b.ts ? -1 : 1));
  const desde = q.get('desde'); return desde ? xs.filter((e) => e.fecha >= desde) : xs.reverse().slice(0, Number(q.get('limit')) || 60);
}
function seguimiento(c, b) {
  const e = evento(b.tipo, b.resultado || '', c, { nota: b.nota || '', plantilla: b.plantilla || '' });
  c.ultimo_contacto = { fecha: e.fecha, por: yo.usuario, tipo: b.tipo, resultado: e.resultado }; c.contactos = (c.contactos || 0) + 1;
  if (b.bienvenida) c.bienvenida_enviada ||= e.fecha;
  if (b.estatus_contacto) c.estatus_contacto = b.estatus_contacto; else if (['whatsapp', 'llamada', 'visita'].includes(b.tipo) && c.estatus_contacto === 'pendiente') c.estatus_contacto = 'contactado';
  return { evento: e, chofer: c };
}
function editar(c, b) {
  if (b.reclutado_por !== undefined) admin();
  if (b.nombre !== undefined && !b.nombre.trim()) falla('El nombre no puede quedar vacío');
  if (b.celular) b = { ...b, celular: dig(b.celular).length === 10 ? '52' + dig(b.celular) : falla('El celular debe tener 10 dígitos') };
  if (b.conduciendo_manual !== undefined) for (const k of Object.keys(c)) if (k.startsWith('lista_')) c[k] = [b.conduciendo_manual ? 'conduciendo' : 'esperando status'];
  Object.assign(c, b); if (b.reclutado_por) c.reclutado_en ||= ahora();
  if (b.estatus_contacto) evento('estatus', `Estatus → ${b.estatus_contacto}`, c); else evento('nota', `Editó datos: ${Object.keys(b).join(', ')}`, c);
  return c;
}
function recluta(b) {
  const cel = dig(b.celular); const curp = String(b.curp || '').trim().toUpperCase(); const nombre = String(b.nombre || '').trim();
  if (!nombre) falla('El nombre es obligatorio'); if (cel.length !== 10 && !curp) falla('Captura el celular (10 dígitos) o la CURP');
  if (T.Choferes.some((c) => (curp && c.curp === curp) || (cel.length === 10 && dig(c.celular) === cel))) falla('Esta persona ya está registrada');
  const c = { id: curp ? `CURP-${curp}` : `TEL-52${cel}`, nombre, curp: curp || undefined, celular: cel ? '52' + cel : undefined, estatus_didi: 'Registrado por el equipo', fuentes: new Set(['reclutamiento']),
    reclutado_por: yo.rol === 'admin' ? b.reclutado_por || yo.usuario : yo.usuario, reclutado_en: ahora(), notas: b.notas || undefined, estatus_contacto: 'pendiente', contactos: 0, creado_en: ahora() };
  T.Choferes.push(c); evento('nota', 'Nuevo recluta registrado', c); return { id: c.id, yaExistia: false };
}
const NOM_ESTADO = { por_reportar: 'Por reportar', en_soporte: 'En soporte DiDi', apelacion: 'En apelación', reactivado: 'Reactivado', baja: 'Baja definitiva' };
function bloqueo(c, b) {
  if (!b.motivo && !c.bloqueo) falla('Elige el motivo del bloqueo'); const a = c.bloqueo; const estado = b.estado || a?.estado || 'por_reportar'; const cerrado = ['reactivado', 'baja'].includes(estado);
  c.bloqueo = { responsable: c.asignado_a || c.reclutado_por || yo.usuario, registrado_en: ahora(), folio: '', ...a, ...b, estado, activo: estado !== 'reactivado', ultima_nota: b.nota || a?.ultima_nota || '', actualizado_en: ahora(), cerrado_en: cerrado ? a?.cerrado_en || ahora() : null };
  evento('bloqueo', !a ? 'Cuenta bloqueada' : a.estado !== estado ? `Bloqueo → ${NOM_ESTADO[estado]}` : 'Avance del bloqueo', c, { nota: b.nota || '' }); return c;
}
function ganancias(k, partes, b) {
  admin(); const cfg = conf('ganancia_pct');
  if (k === 'GET /ganancias') return { semanas: [...new Set(T.Finanzas.map((s) => s.semana))].sort(), pct: cfg.valor, columnas: ['semana', 'id', 'fuente', 'viajes', 'tsh', 'ingreso'], filas: T.Finanzas.map((s) => [s.semana, s.id, s.fuente, s.viajes, s.tsh, s.ingreso]) };
  if (k === 'PUT /ganancias/pct') { if (!(b.pct > 0 && b.pct <= 100)) falla('El porcentaje debe ser mayor a 0 y máximo 100'); cfg.valor = [...cfg.valor.filter((x) => x.desde !== b.desde), { ...b, por: yo.nombre }].sort((x, y) => x.desde.localeCompare(y.desde)); }
  else cfg.valor = cfg.valor.filter((x) => x.desde !== partes[2]);
  evento('ajuste', 'Actualizó el porcentaje de ganancia'); return { ok: true };
}
function lote({ tipo, semana, rows }) {
  admin();
  let nuevos = 0, actualizados = 0;
  const metrica = (id, m) => { T.Semanas = T.Semanas.filter((s) => !(s.semana === semana && s.id === id)); T.Semanas.push({ semana, id, ...m }); if (id !== '_GENERAL') { T.Finanzas = T.Finanzas.filter((s) => !(s.semana === semana && s.id === id)); T.Finanzas.push({ semana, id, fuente: m.fuente || '', viajes: m.viajes || 0, tsh: m.tsh || 0, ingreso: m.ingreso || 0 }); } };
  if (tipo === 'general') { metrica('_GENERAL', { kpis: rows }); return { nuevos, actualizados, metricas: 0 }; }
  for (const { metricas, ...r } of rows) {
    let c = T.Choferes.find((x) => x.id === r.id);
    if (c) actualizados++; else { nuevos++; c = { id: r.id, fuentes: new Set(), estatus_contacto: 'pendiente', contactos: 0, creado_en: ahora() }; T.Choferes.push(c); }
    for (const [k, v] of Object.entries(r)) if (v !== undefined && v !== '' && v !== null) c[k] = v;
    c.fuentes.add(tipo); if (metricas) metrica(r.id, { fuente: tipo, ...metricas });
  }
  return { nuevos, actualizados, metricas: rows.length };
}
function finalizar(b) {
  const todas = [...new Set(T.Semanas.map((s) => s.semana))].sort().reverse(); const semanas = todas.slice(0, 3); const antes = T.Semanas.length;
  T.Semanas = T.Semanas.filter((s) => semanas.includes(s.semana));
  conf('importaciones').valor.unshift({ fecha: ahora(), usuario: yo.nombre, semana: b.semana, archivo: b.archivo, tipo: b.tipo, resumen: b.resumen, depuradas: todas.slice(3) });
  evento('import', `Importó ${b.archivo} (${b.semana})`); return { semanas, depuradas: todas.slice(3), registrosBorrados: antes - T.Semanas.length };
}
function usuario(b, id) {
  admin();
  if (id) { const u = T.Usuarios.find((x) => x.usuario === id); const { password, ...r } = b; if (u === yo && (r.activo === false || (r.rol && r.rol !== 'admin'))) falla('No puedes quitarte a ti mismo el acceso de administrador'); Object.assign(u, r); version++; return u; }
  if (T.Usuarios.some((x) => x.usuario === b.usuario)) falla('Ese usuario ya existe');
  const u = { usuario: String(b.usuario).toLowerCase(), nombre: b.nombre, rol: b.rol, telefono: b.telefono || '', activo: true }; T.Usuarios.push(u); version++; return u;
}

function ruta(path, method, b) {
  const u = new URL(path, 'http://demo'); const p = u.pathname; const partes = p.split('/').slice(1).map(decodeURIComponent); const k = `${method} ${p}`;
  if (k === 'GET /version') return { version };
  if (k === 'GET /bootstrap') return bootstrap();
  if (k === 'GET /actividad') return actividad(u.searchParams);
  if (k === 'POST /choferes/asignar') {
    admin(); const ids = new Set(b.ids); const xs = T.Choferes.filter((c) => ids.has(c.id)); xs.forEach((c) => (c.asignado_a = b.usuario || undefined));
    evento('asignacion', b.usuario ? `Asignó ${xs.length} chofer(es) a ${T.Usuarios.find((x) => x.usuario === b.usuario).nombre}` : `Liberó ${xs.length} chofer(es)`); return { asignados: xs.length, omitidos: 0 };
  }
  if (partes[0] === 'choferes' && partes[2] === 'seguimiento') { const c = chofer(partes[1]); return method === 'POST' ? seguimiento(c, b) : T.Seguimiento.filter((e) => e.id === c.id).sort((x, y) => (x.ts < y.ts ? 1 : -1)); }
  if (partes[0] === 'choferes' && partes[2] === 'bloqueo') return bloqueo(chofer(partes[1]), b);
  if (partes[0] === 'ganancias') return ganancias(k, partes, b);
  if (partes[0] === 'choferes' && method === 'PATCH') return editar(chofer(partes[1]), b);
  if (partes[0] === 'choferes' && method === 'DELETE') { const c = chofer(partes[1]); T.Choferes = T.Choferes.filter((x) => x !== c); T.Semanas = T.Semanas.filter((s) => s.id !== c.id); evento('nota', `Eliminó a ${c.nombre}`); return { ok: true }; }
  if (k === 'POST /reclutas') return recluta(b);
  if (k === 'POST /import/lote') return lote(b);
  if (k === 'POST /import/finalizar') return finalizar(b);
  if (partes[0] === 'usuarios') return usuario(b, partes[1]);
  if (partes[0] === 'plantillas') {
    admin(); const id = partes[1] || 'p_' + n++; T.Plantillas = T.Plantillas.filter((x) => x.id !== id); version++;
    if (method === 'DELETE') return { ok: true }; const t = { ...b, id, orden: Number(b.orden ?? 50), actualizado_en: ahora() }; T.Plantillas.push(t); return t;
  }
  if (k === 'PUT /umbrales') { admin(); for (const x in umbrales) if (b[x] !== undefined) umbrales[x] = Number(b[x]); version++; return { ok: true }; }
  if (k === 'POST /anexo') { admin(); version++; return (anexo = { url: '#/admin', nombre: b.nombre, fecha: ahora(), por: yo.nombre }); }
  return falla('No disponible en el demo');
}
export async function responder(path, method = 'GET', body) { return salida(ruta(path, method, body)); }

/** Excel ficticio con el formato de DiDi, para enseñar la importación. */
export async function excelEjemplo() {
  const X = await cargarXLSX(); const w = T.Semanas.map((s) => s.semana).sort().pop();
  const rows = T.Choferes.filter((c) => c.fuentes.has('asignados')).sort((a, b) => a.orden_lista - b.orden_lista).map((c) => {
    const m = T.Semanas.find((s) => s.semana === w && s.id === c.id) || {};
    return { id_conductor: c.id, nombre: c.nombre, curp: c.curp, celular: c.celular, primer_ciudad: c.ciudad, semana_evaluacion: +w.split('W')[1], fecha_ultimo_viaje: c.fecha_ultimo_viaje, viajes_totales_semana: m.viajes, tiempo_conexion_horas_semana: m.tsh, ingreso_por_viajes: m.ingreso };
  });
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.json_to_sheet(rows), 'Asignados');
  return new File([X.write(wb, { type: 'array', bookType: 'xlsx' })], 'Lista de conductores asignados (ejemplo).xlsx');
}
