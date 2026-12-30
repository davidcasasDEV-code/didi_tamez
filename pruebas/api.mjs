// Pruebas del servidor con datos ficticios y AWS simulado:  node pruebas/api.mjs
import { register } from 'node:module'; import crypto from 'node:crypto'; import assert from 'node:assert/strict';
const stub = new URL('../demo/aws-stub.mjs', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s,c,n){return s.startsWith('@aws-sdk/')?{url:${JSON.stringify(stub)},shortCircuit:true}:n(s,c)}`));
process.env.PREFIJO = 'Prueba'; process.env.ALIADO = 'Aliado - Prueba'; process.env.PORTAL_URL = 'https://prueba.test'; process.env.BUCKET = 'x'; process.env.AWS_LAMBDA_FUNCTION_NAME = 'Prueba_API';
const { sembrar } = await import('../web/js/demo/datos.js');
const hash = (pw) => { const s = 'aa'.repeat(16); return `${s}:${crypto.scryptSync(pw, s, 64).toString('hex')}`; };
const T = globalThis.__TABLAS__ = sembrar(hash);
const { handler } = await import('../backend/index.mjs');
const { crearSuscripcion, sumarMeses, hoyLocal } = await import('../backend/suscripcion.mjs');
const { calcular } = await import('../web/js/ganancias_calc.js');
const pide = async (method, path, body, token) => { const [p, q] = path.split('?'); const r = await handler({ rawPath: '/api' + p, headers: token ? { authorization: `Bearer ${token}` } : {}, body: body && JSON.stringify(body), queryStringParameters: Object.fromEntries(new URLSearchParams(q)), requestContext: { http: { method } } }); return { s: r.statusCode, b: JSON.parse(r.body || '{}'), t: r.body }; };
const entra = async (u) => { const r = await pide('POST', '/login', { usuario: u, password: 'demo1234' }); assert.equal(r.s, 200, `login ${u}: ${r.t}`); return r.b.token; };
let n = 0; const prueba = async (nombre, fn) => { await fn(); n++; console.log('  ok', nombre); };

const rec = T.Usuarios.find((u) => u.rol === 'reclutador' && u.activo !== false).usuario; const adm = T.Usuarios.find((u) => u.rol === 'admin').usuario; const dev = T.Usuarios.find((u) => u.rol === 'dev').usuario;
const A = await entra(adm), R = await entra(rec), D = await entra(dev);
const DINERO = /"(ingreso|iph|ipoh|subsidy|ganancia|pct)"/;
const semanas = () => [...new Set(T.Semanas.map((s) => s.semana))].sort();
const w = semanas().at(-1);

await prueba('reclutador: bootstrap sin un solo campo de dinero ni la cuenta DEV', async () => {
  T.Semanas.push({ semana: w, id: '_GENERAL', kpis: [{ indicador: 'Total Ganancias', actual: 987654 }, { indicador: 'Bono por conductor adquirido', actual: 55 }, { indicador: 'Total cumplimiento semanal', actual: 0.9 }] });
  const r = await pide('GET', '/bootstrap', null, R); assert.equal(r.s, 200); assert(!DINERO.test(r.t)); assert(!/987654|Bono/.test(r.t)); assert(/cumplimiento/.test(r.t)); assert(!r.b.suscripcion); assert(r.b.usuarios.every((u) => u.rol !== 'dev'));
  const a = await pide('GET', '/bootstrap', null, A); assert(/"ingreso"/.test(a.t)); assert(/987654/.test(a.t)); assert(a.b.suscripcion.plan); assert(a.b.usuarios.every((u) => u.rol !== 'dev')); assert(!/pass|hash/i.test(JSON.stringify(a.b.usuarios)));
  T.Semanas.splice(T.Semanas.findIndex((s) => s.id === '_GENERAL' && s.kpis?.[0]?.actual === 987654), 1);
});
await prueba('otras respuestas al reclutador tampoco traen dinero', async () => { for (const p of ['/actividad?limit=200', '/version']) assert(!DINERO.test((await pide('GET', p, null, R)).t)); });
await prueba('403 donde corresponde', async () => {
  for (const [m, p, b, t] of [['GET', '/ganancias', null, R], ['PUT', '/ganancias/pct', { pct: 9, desde: w }, R], ['DELETE', `/ganancias/pct/${w}`, null, R], ['GET', '/suscripcion', null, R], ['POST', '/suscripcion/suspender', {}, A], ['POST', '/suscripcion/renovar', {}, A],
    ['GET', '/ganancias', null, D], ['GET', '/choferes/1/seguimiento', null, D]]) assert.equal((await pide(m, p, b, t)).s, 403, `${m} ${p}`);
  for (const p of ['/import/lote', '/import/finalizar', '/importar', '/importar/finalizar']) { const s = (await pide('POST', p, { tipo: 'asignados', semana: w, rows: [] }, R)).s; assert([403, 404].includes(s), p + s); }
  assert.equal((await pide('GET', '/ganancias')).s, 401); assert.equal((await pide('POST', '/setup', { usuario: 'x', password: 'xxxxxxxx' })).s, 401);
});
await prueba('ganancia contra suma aparte, con cambio de % y filtros', async () => {
  const g = (await pide('GET', '/ganancias', null, A)).b; const ws = g.semanas; assert(ws.length >= 12);
  await pide('PUT', '/ganancias/pct', { pct: 4, desde: ws[0] }, A); await pide('PUT', '/ganancias/pct', { pct: 7.5, desde: ws[8] }, A);
  T.Config.find((c) => c.clave === 'ganancia_pct').valor.splice(0, 99, { desde: ws[0], pct: 4 }, { desde: ws[8], pct: 7.5 });
  const D2 = (await pide('GET', '/ganancias', null, A)).b; const P = new Map(T.Choferes.map((c) => [c.id, { ch: c }]));
  const U = { b_viajes_max: 70, b_caida_tsh_pct: 15, c_viajes_min: 70 };
  const r = calcular(D2, P, U, { desde: ws[6], hasta: ws[10] });
  let ing = 0, gan = 0; for (const x of T.Finanzas) if (x.semana >= ws[6] && x.semana <= ws[10]) { ing += x.ingreso; gan += x.ingreso * (x.semana >= ws[8] ? 0.075 : 0.04); }
  assert(Math.abs(r.total.ingreso - ing) < 0.01); assert(Math.abs(r.total.ganancia - gan) < 0.01); assert(Math.abs(r.choferes.reduce((a, c) => a + c.ganancia, 0) - gan) < 0.01); assert(Math.abs(r.equipo.reduce((a, c) => a + c.ingreso, 0) - ing) < 0.01);
  const f = calcular(D2, P, U, { desde: ws[6], hasta: ws[10], rec }); const mio = T.Finanzas.filter((x) => { const c = P.get(x.id)?.ch; return x.semana >= ws[6] && x.semana <= ws[10] && (c?.asignado_a || c?.reclutado_por) === rec; }).reduce((a, x) => a + x.ingreso, 0);
  assert(Math.abs(f.total.ingreso - mio) < 0.01); assert.equal((await pide('PUT', '/ganancias/pct', { pct: 0, desde: w }, A)).s, 400); assert.equal((await pide('PUT', '/ganancias/pct', { pct: 5, desde: 'x' }, A)).s, 400);
});
await prueba('la actividad dice que cambió el %, nunca el valor', async () => { const evs = T.Seguimiento.filter((e) => e.tipo === 'ajuste'); assert(evs.length); assert(!/7\.5|\b4\b ?%/.test(JSON.stringify(evs))); });
await prueba('bloqueo: alta, avance, permisos y reactivación', async () => {
  const mio = T.Choferes.find((c) => c.asignado_a === rec && !c.bloqueo); const ajeno = T.Choferes.find((c) => c.asignado_a && c.asignado_a !== rec && c.reclutado_por !== rec && !c.bloqueo);
  assert.equal((await pide('PUT', `/choferes/${mio.id}/bloqueo`, {}, R)).s, 400); assert.equal((await pide('PUT', `/choferes/${mio.id}/bloqueo`, { motivo: 'mal_uso', fecha: '2999-01-01' }, R)).s, 400);
  let r = await pide('PUT', `/choferes/${mio.id}/bloqueo`, { motivo: 'robo_identidad', folio: 'F1', nota: 'hola' }, R); assert.equal(r.s, 200, r.t); assert(r.b.bloqueo.activo); assert.equal(r.b.bloqueo.responsable, rec);
  assert.equal((await pide('PUT', `/choferes/${mio.id}/bloqueo`, { responsable: adm }, R)).s, 403); assert.equal((await pide('PUT', `/choferes/${mio.id}/bloqueo`, { responsable: dev }, A)).s, 400);
  r = await pide('PUT', `/choferes/${mio.id}/bloqueo`, { estado: 'reactivado' }, R); assert(!r.b.bloqueo.activo); assert(r.b.bloqueo.cerrado_en); assert.equal(r.b.bloqueo.folio, 'F1');
  const x = await pide('PUT', `/choferes/${ajeno.id}/bloqueo`, { motivo: 'otro' }, R); assert([403, 404].includes(x.s), `ajeno ${x.s}`);
  const h = await pide('GET', `/choferes/${mio.id}/seguimiento`, null, R); assert(h.b.filter((e) => e.tipo === 'bloqueo').length >= 2);
});
await prueba('eliminar chofer conserva el total sin su nombre', async () => {
  const c = T.Choferes.find((x) => T.Finanzas.some((f) => f.id === x.id)); const tot = () => T.Finanzas.reduce((a, x) => a + x.ingreso, 0); const antes = tot(); const nn = T.Finanzas.length;
  assert.equal((await pide('DELETE', `/choferes/${c.id}`, null, A)).s, 200); assert.equal(tot(), antes); assert.equal(T.Finanzas.length, nn); assert(!T.Finanzas.some((f) => f.id === c.id));
});
await prueba('cuenta DEV invisible e intocable para el administrador', async () => {
  assert.equal((await pide('PATCH', `/usuarios/${dev}`, { activo: false }, A)).s, 404); assert.equal((await pide('PATCH', `/usuarios/${rec}`, { rol: 'dev' }, A)).s, 400);
  assert.equal((await pide('POST', '/usuarios', { usuario: 'otrodev', nombre: 'X', password: 'demo1234', rol: 'dev' }, A)).s, 400);
  const r = await pide('POST', '/usuarios', { usuario: dev, nombre: 'X', password: 'demo1234', rol: 'reclutador' }, A); assert(r.s >= 400); assert(!/dev\b/i.test(r.b.error.replace(dev, ''))); assert.equal(T.Usuarios.find((u) => u.usuario === dev).rol, 'dev');
  await pide('POST', '/suscripcion/reactivar', {}, D); const ev = await pide('GET', '/actividad?limit=200', null, A); assert(!ev.b.some?.((e) => e.usuario === dev));
  assert(!(await pide('GET', `/actividad?limit=200`, null, R)).t.includes(`"usuario":"${dev}"`));
});
await prueba('DEV: Sistema sin datos de choferes ni cantidades', async () => {
  const r = await pide('GET', '/sistema', null, D); assert.equal(r.s, 200, r.t); assert(r.b.uso.dia.solicitudes); assert(r.b.equipo.length); assert(!DINERO.test(r.t));
  for (const c of T.Choferes.slice(0, 60)) assert(!r.t.includes(c.nombre)); const act = await pide('GET', '/actividad', null, D); for (const c of T.Choferes.slice(0, 60)) assert(!act.t.includes(c.nombre));
  assert.equal((await pide('GET', '/sistema', null, A)).s, 404);
});
await prueba('suspensión: sesiones abiertas y entrada quedan fuera; ITIA no; los datos siguen', async () => {
  const c0 = T.Choferes.length; assert.equal((await pide('POST', '/suscripcion/suspender', {}, D)).s, 200);
  for (const t of [A, R]) for (const p of ['/version', '/bootstrap']) { const r = await pide('GET', p, null, t); assert.equal(r.s, 403); assert.equal(r.b.codigo, 'suspendido'); }
  const l = await pide('POST', '/login', { usuario: adm, password: 'demo1234' }); assert.equal(l.b.codigo, 'suspendido'); assert(!l.b.token); assert.equal((await pide('POST', '/login', { usuario: adm, password: 'mala' })).s, 401);
  await entra(dev); assert.equal((await pide('GET', '/sistema', null, D)).b.suscripcion.estado, 'suspendida');
  assert.equal((await pide('POST', '/suscripcion/reactivar', {}, D)).s, 200); assert.equal((await pide('GET', '/version', null, A)).s, 200); assert.equal(T.Choferes.length, c0);
});
await prueba('renovación: fechas mensual, anual y fin de mes; reactiva', async () => {
  assert.equal(sumarMeses('2026-01-31', 1), '2026-02-28'); assert.equal(sumarMeses('2026-02-28', 1, 31), '2026-03-31'); assert.equal(sumarMeses('2026-12-30', 12), '2027-12-30'); assert.equal(sumarMeses('2024-02-29', 12), '2025-02-28');
  await pide('POST', '/suscripcion/suspender', {}, D); const c = T.Config.find((x) => x.clave === 'suscripcion'); c.valor.proximo_cobro = '2026-12-15'; c.valor.dia_corte = 15;
  const r = await pide('POST', '/suscripcion/renovar', { plan: 'mensual', pago: '2026-12-20' }, D); assert.equal(r.b.proximo_cobro, '2027-01-15'); assert.equal(r.b.estado, 'activa');
  assert.equal((await pide('POST', '/suscripcion/renovar', { plan: 'diario' }, D)).s, 400); assert.equal((await pide('POST', '/suscripcion/renovar', { plan: 'anual', pago: '2026-12-20', proximo_cobro: '2026-12-01' }, D)).s, 400);
  const a = await pide('GET', '/suscripcion', null, A); assert(!/nota/.test(a.t)); assert(a.b.renovaciones.length);
});
await prueba('avisos: 7, 3, 1, 0 y vencido, una sola vez cada uno', async () => {
  let conf = { suscripcion: { estado: 'activa', plan: 'mensual', proximo_cobro: '2027-02-10', historial: [] } }; const env = [];
  const s = crearSuscripcion({ HttpError: Error, nowIso: () => '', getConfig: async (k) => conf[k], putConfig: async (k, v) => { conf[k] = v; }, bumpVersion: async () => {}, registrarEvento: async () => {}, usuariosPorRol: async (r) => [{ usuario: r }], push: () => ({ enviarATodos: async (d, { usuario }) => { env.push([usuario, d.titulo]); return { ok: 1 }; } }) });
  const dias = []; for (let d = new Date('2027-01-30T00:00:00Z'); d < new Date('2027-02-16'); d.setUTCDate(d.getUTCDate() + 1)) { const f = d.toISOString().slice(0, 10); const r = await s.avisar(f); if (r.aviso !== null) dias.push([f.slice(5), r.aviso]); assert.equal((await s.avisar(f)).aviso, null); }
  assert.deepEqual(dias, [['02-03', 7], ['02-07', 3], ['02-09', 1], ['02-10', 0], ['02-11', -1]]); assert.equal(env.filter((x) => x[0] === 'admin').length, 5); assert.equal(env.filter((x) => x[0] === 'dev').length, 4);
  conf.suscripcion = { estado: 'activa', historial: [] }; assert.equal((await s.avisar()).aviso, null);
});
await prueba('activación: un solo uso y rol fijo', async () => {
  const x = await handler({ tarea: 'crear_activacion', rol: 'admin' }); const token = x.liga.split('t=')[1]; assert(!JSON.stringify(T.Config).includes(token));
  assert.equal((await pide('POST', '/activar/ver', { token })).b.rol, 'admin'); assert.equal((await pide('POST', '/activar/ver', { token: 'malo' })).s, 410);
  const r = await pide('POST', '/activar', { token, nombre: 'Nueva', usuario: 'nueva.admin', password: 'demo12345', rol: 'dev' }); assert.equal(r.s, 200, r.t); assert.equal(r.b.usuario.rol, 'admin'); assert.equal((await pide('GET', '/version', null, r.b.token)).s, 200);
  assert.equal((await pide('POST', '/activar', { token, nombre: 'Otra', usuario: 'otra.admin', password: 'demo12345' })).s, 410); assert.equal((await pide('POST', '/tarea', { tarea: 'crear_activacion', rol: 'admin' })).s, 401);
  const y = await handler({ requestContext: { http: { method: 'POST' } }, rawPath: '/api/x', headers: {}, tarea: 'crear_activacion', rol: 'dev' }); assert.equal(y.statusCode, 401);
});
await prueba('importar guarda en Finanzas; reimportar no duplica', async () => {
  const c = T.Choferes.slice(0, 5); const rows = (k) => c.map((x) => ({ id: x.id, nombre: x.nombre, metricas: { viajes: 10, tsh: 5, ingreso: 100 * k } })); const sem = semanas().at(-1); const antes = T.Finanzas.filter((f) => f.semana === sem).length;
  const ruta = '/import/lote'; let r = await pide('POST', ruta, { tipo: 'asignados', semana: sem, rows: rows(1) }, A); if (r.s === 404) { console.log('    (ruta de importación distinta)', r.t); throw new Error('ruta'); }
  assert.equal(r.s, 200, r.t); await pide('POST', ruta, { tipo: 'asignados', semana: sem, rows: rows(2) }, A); const fs = T.Finanzas.filter((f) => f.semana === sem && c.some((x) => x.id === f.id)); assert.equal(fs.length, 5); assert(fs.every((f) => f.ingreso === 200)); assert(T.Finanzas.filter((f) => f.semana === sem).length <= antes + 5);
  const s1 = await handler({ tarea: 'sembrar_finanzas' }); assert.equal((await handler({ tarea: 'sembrar_finanzas' })).copiados, 0, JSON.stringify(s1));
});
await prueba('revisión diaria y errores del navegador', async () => {
  const r = await handler({ tarea: 'revision_diaria' }); assert.equal(typeof r.ok, 'boolean');
  await pide('POST', '/error-cliente', { error: 'TypeError', donde: 'js/app.js:12', vista: 'inicio', version: '3.0.0', extra: 'Juan Pérez 8112345678' }, R); const e = T.Config.find((c) => c.clave === 'errores_web').valor[0]; assert.deepEqual(Object.keys(e).sort(), ['donde', 'error', 'fecha', 'version', 'vista']);
});
await prueba('DEV: bootstrap sin datos del negocio', async () => { const r = await pide('GET', '/bootstrap', null, D); console.log('    recibe:', Object.keys(r.b).join(', ')); assert(!DINERO.test(r.t)); for (const c of T.Choferes) assert(!r.t.includes(c.nombre)); });
console.log(`${n} pruebas correctas`); process.exit(0);
