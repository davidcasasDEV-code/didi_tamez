// DynamoDB, S3 y SSM simulados en memoria: el demo corre el backend real sin tocar AWS.
const TABLAS = globalThis.__TABLAS__ ||= {};
const LLAVES = { Usuarios: ['usuario'], Choferes: ['id'], Semanas: ['semana', 'id'], Seguimiento: ['id', 'ts'], Plantillas: ['id'], Config: ['clave'], Mensajes: ['id', 'ts'], Finanzas: ['semana', 'id'] };
const corto = (t) => t.split('_').pop();
const tabla = (t) => (TABLAS[corto(t)] ||= []);
const igual = (t, a, b) => LLAVES[corto(t)].every((k) => a[k] === b[k]);
const buscar = (t, key) => tabla(t).find((x) => igual(t, x, key));
const poner = (t, item) => { const xs = tabla(t); const i = xs.findIndex((x) => igual(t, x, item)); if (i >= 0) xs[i] = item; else xs.push(item); };
const quitar = (t, key) => { const xs = tabla(t); const i = xs.findIndex((x) => igual(t, x, key)); if (i >= 0) xs.splice(i, 1); };
const cls = (n) => ({ [n]: class { constructor(input) { this.n = n; this.input = input; } } })[n];
export const GetCommand = cls('Get'), PutCommand = cls('Put'), UpdateCommand = cls('Update'), DeleteCommand = cls('Delete'), ScanCommand = cls('Scan'),
  QueryCommand = cls('Query'), BatchWriteCommand = cls('BatchWrite'), DescribeContinuousBackupsCommand = cls('Backups'), PutObjectCommand = cls('PutObject'),
  GetMetricDataCommand = cls('Metricas'), GetParameterCommand = cls('GetParameter'), PutParameterCommand = cls('PutParameter');

function actualizar(p) {
  let it = buscar(p.TableName, p.Key);
  if (!it) { if (/attribute_exists/.test(p.ConditionExpression || '')) throw Object.assign(new Error(), { name: 'ConditionalCheckFailedException' }); it = { ...p.Key }; tabla(p.TableName).push(it); }
  const nom = (k) => p.ExpressionAttributeNames?.[k.trim()] || k.trim(); const val = (k) => p.ExpressionAttributeValues?.[k.trim()];
  const [set, add] = p.UpdateExpression.split(/\bADD\b/);
  for (const m of set.replace(/^\s*SET\s/, '').matchAll(/([#\w.]+)\s*=\s*(?:if_not_exists\([^,]+,\s*(:\w+)\)|(:\w+)|([#\w.]+))(?:\s*\+\s*(:\w+))?/g)) {
    const ruta = m[1].split('.').map(nom); const k = ruta.pop(); const o = ruta.reduce((a, r) => (a[r] ||= {}), it);
    let v = m[2] ? o[k] ?? val(m[2]) : m[3] ? val(m[3]) : o[nom(m[4])]; if (m[5]) v = (v || 0) + val(m[5]); o[k] = v;
  }
  if (add) for (const m of add.matchAll(/([#\w]+)\s+(:\w+)/g)) { const k = nom(m[1]); const v = val(m[2]); it[k] = v instanceof Set ? new Set([...(it[k] || []), ...v]) : (it[k] || 0) + v; }
  return { Attributes: it };
}
class Cliente {
  async send({ n, input: p }) {
    if (n === 'Get') return { Item: buscar(p.TableName, p.Key) };
    if (n === 'Put') { if (p.ConditionExpression && buscar(p.TableName, p.Item)) throw Object.assign(new Error(), { name: 'ConditionalCheckFailedException' }); poner(p.TableName, p.Item); return {}; }
    if (n === 'Update') return actualizar(p);
    if (n === 'Delete') { if (/attribute_exists/.test(p.ConditionExpression || '') && !buscar(p.TableName, p.Key)) throw Object.assign(new Error(), { name: 'ConditionalCheckFailedException' }); quitar(p.TableName, p.Key); return {}; }
    if (n === 'BatchWrite') { for (const [t, rs] of Object.entries(p.RequestItems)) for (const r of rs) r.PutRequest ? poner(t, r.PutRequest.Item) : quitar(t, r.DeleteRequest.Key); return {}; }
    if (n === 'Scan') { let xs = tabla(p.TableName); if (/begins_with\(clave/.test(p.FilterExpression || '')) xs = xs.filter((x) => x.clave.startsWith('push#')); else if (/begins_with/.test(p.FilterExpression || '')) xs = xs.filter((x) => /^(CURP|TEL)-/.test(x.id)); if (p.FilterExpression === 'id = :i') xs = xs.filter((x) => x.id === p.ExpressionAttributeValues[':i']); xs = xs.slice(0, p.Limit); return { Items: [...xs], Count: xs.length }; }
    if (n === 'Query') {
      const v = p.ExpressionAttributeValues; let xs = tabla(p.TableName);
      xs = v[':f'] ? xs.filter((x) => x.gpk === 'F' && (!v[':d'] || x.ts >= v[':d'])) : xs.filter((x) => x.id === (v[':id'] ?? v[':i']));
      xs = [...xs].sort((a, b) => (a.ts < b.ts ? -1 : 1)); if (p.ScanIndexForward === false) xs.reverse();
      return { Items: xs.slice(0, p.ExclusiveStartKey ? 0 : v[':d'] ? undefined : 400) };
    }
    if (n === 'Backups') return { ContinuousBackupsDescription: { PointInTimeRecoveryDescription: { PointInTimeRecoveryStatus: 'ENABLED' } } };
    if (n === 'Metricas') { const v = { solicitudes: 412, fallas: 0, promedio: 84, p95: 410, limitadas: 0 }; return { MetricDataResults: p.MetricDataQueries.map((q) => ({ Id: q.Id, Values: [v[q.Id]] })) }; }
    if (n === 'GetParameter') throw Object.assign(new Error(), { name: 'ParameterNotFound' });
    return {};
  }
}
export const DynamoDBClient = Cliente, S3Client = Cliente, SSMClient = Cliente, CloudWatchClient = Cliente;
export const DynamoDBDocumentClient = { from: () => new Cliente() };
