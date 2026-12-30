// Ganancias del aliado: SOLO administradores. Los montos por chofer y semana viven en la tabla Finanzas,
// que no se depura a las 3 semanas. Ganancia = ingreso por viajes × % vigente en esa semana.
import crypto from 'node:crypto';

export const CAMPOS_DINERO = ['ingreso', 'iph', 'ipoh', 'subsidy'];
const KPI_DINERO = /ganancia|recompensa|bono|ingreso|pago|multiplicador|subsid|gmv|mxn|\$/i;
/** Métricas semanales de un chofer sin ningún monto. */
export const sinDinero = (m) => Object.fromEntries(Object.entries(m).filter(([k]) => !CAMPOS_DINERO.includes(k)));
export const kpisSinDinero = (kpis) => (Array.isArray(kpis) ? kpis.filter((k) => !KPI_DINERO.test(String(k.indicador || ''))) : kpis);

const SEMANA = /^\d{4}-W\d{2}$/;
const SEMANAS_EN_PANTALLA = 53;

export function crearFinanzas(ctx) {
  const { db, T, cmd, HttpError, nowIso, getConfig, putConfig, bumpVersion, registrarEvento, scanAll, batchWrite, soloAdmin } = ctx;
  const { PutCommand, DeleteCommand } = cmd;
  const num = (v) => (Number.isFinite(+v) ? +v : 0);
  const fila = (semana, id, m) => ({ semana, id, fuente: m.fuente || '', viajes: num(m.viajes), tsh: num(m.tsh), ingreso: num(m.ingreso), importado_en: m.importado_en || nowIso() });

  /** Guarda los montos de un lote importado (reimportar la semana reemplaza, no duplica). */
  const guardar = (semana, items) => batchWrite(T.finanzas, items.map((m) => ({ PutRequest: { Item: fila(semana, m.id, m) } })));

  /** Primera carga: copia a Finanzas las semanas que ya estaban en la base. */
  async function sembrar() {
    const items = (await scanAll(T.semanas)).filter((s) => s.id !== '_GENERAL');
    const ya = new Set((await scanAll(T.finanzas, { ProjectionExpression: 'semana, id' })).map((x) => `${x.semana}|${x.id}`));
    const faltan = items.filter((s) => !ya.has(`${s.semana}|${s.id}`));
    await batchWrite(T.finanzas, faltan.map((s) => ({ PutRequest: { Item: fila(s.semana, s.id, s) } })));
    return { copiados: faltan.length, semanas: [...new Set(items.map((s) => s.semana))].sort() };
  }

  /** Al eliminar a un chofer sus montos se conservan sin identificarlo, para no alterar los totales ya reportados. */
  async function anonimizar(id) {
    const suyas = await scanAll(T.finanzas, { FilterExpression: 'id = :i', ExpressionAttributeValues: { ':i': id } });
    if (!suyas.length) return;
    const nuevo = `ELIMINADO-${crypto.randomBytes(6).toString('hex')}`;
    for (const s of suyas) {
      await db.send(new PutCommand({ TableName: T.finanzas, Item: { ...s, id: nuevo } }));
      await db.send(new DeleteCommand({ TableName: T.finanzas, Key: { semana: s.semana, id } }));
    }
  }
  /** Un recluta provisional que DiDi ya manda con su ID: sus montos pasan al ID nuevo. */
  async function mover(id, nuevo) {
    const suyas = await scanAll(T.finanzas, { FilterExpression: 'id = :i', ExpressionAttributeValues: { ':i': id } });
    for (const s of suyas) {
      await db.send(new PutCommand({ TableName: T.finanzas, Item: { ...s, id: nuevo } }));
      await db.send(new DeleteCommand({ TableName: T.finanzas, Key: { semana: s.semana, id } }));
    }
  }

  async function consultar() {
    const [todas, pct] = await Promise.all([scanAll(T.finanzas), getConfig('ganancia_pct')]);
    const semanas = [...new Set(todas.map((x) => x.semana))].sort().slice(-SEMANAS_EN_PANTALLA);
    const ver = new Set(semanas);
    // Formato compacto (renglones sin nombres de columna) para que un año completo viaje ligero
    return {
      semanas, pct: pct || [], columnas: ['semana', 'id', 'fuente', 'viajes', 'tsh', 'ingreso'],
      filas: todas.filter((x) => ver.has(x.semana)).map((x) => [x.semana, x.id, x.fuente, x.viajes, x.tsh, x.ingreso]),
    };
  }

  async function guardarPct(user, b) {
    const pct = Number(b.pct); const desde = String(b.desde || '');
    if (!(pct > 0 && pct <= 100)) throw new HttpError(400, 'El porcentaje debe ser mayor a 0 y máximo 100');
    if (!SEMANA.test(desde)) throw new HttpError(400, 'Elige desde qué semana aplica');
    const lista = ((await getConfig('ganancia_pct')) || []).filter((x) => x.desde !== desde);
    lista.push({ desde, pct: Math.round(pct * 100) / 100, por: user.nombre, fecha: nowIso() });
    await putConfig('ganancia_pct', lista.sort((a, c) => a.desde.localeCompare(c.desde)));
    // El historial de actividad dice que cambió, nunca el valor
    await registrarEvento({ usuario: user, tipo: 'ajuste', resultado: `Actualizó el porcentaje de ganancia (aplica desde la semana ${Number(desde.slice(6))})` });
    await bumpVersion();
    return { ok: true };
  }
  async function quitarPct(user, desde) {
    await putConfig('ganancia_pct', ((await getConfig('ganancia_pct')) || []).filter((x) => x.desde !== desde));
    await registrarEvento({ usuario: user, tipo: 'ajuste', resultado: 'Quitó un porcentaje de ganancia' });
    await bumpVersion();
    return { ok: true };
  }

  async function ruta(method, path, body, user) {
    soloAdmin(user);
    if (method === 'GET' && path === '/ganancias') return consultar();
    if (method === 'PUT' && path === '/ganancias/pct') return guardarPct(user, body);
    const m = path.match(/^\/ganancias\/pct\/(\d{4}-W\d{2})$/);
    if (method === 'DELETE' && m) return quitarPct(user, m[1]);
    return undefined;
  }
  return { ruta, guardar, sembrar, anonimizar, mover };
}
