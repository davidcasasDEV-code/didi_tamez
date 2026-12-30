// Monitoreo para ITIA: uso del servidor (CloudWatch), errores de los navegadores y alertas al celular del DEV.
// Nada de aquí incluye datos de choferes: solo conteos, tiempos y nombres técnicos.
import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';

export function crearMonitoreo(ctx) {
  const { nowIso, getConfig, putConfig, push, usuariosPorRol } = ctx;
  const cw = new CloudWatchClient({});

  /** Solicitudes, fallas y tiempos de respuesta de las últimas 24 h y 7 días. */
  async function uso() {
    const FunctionName = process.env.AWS_LAMBDA_FUNCTION_NAME; if (!FunctionName) return null;
    const fin = new Date(); const Dimensions = [{ Name: 'FunctionName', Value: FunctionName }];
    const periodo = async (horas) => {
      const q = (Id, MetricName, Stat) => ({ Id, MetricStat: { Metric: { Namespace: 'AWS/Lambda', MetricName, Dimensions }, Period: horas * 3600, Stat } });
      const r = await cw.send(new GetMetricDataCommand({ StartTime: new Date(fin - horas * 36e5), EndTime: fin, MetricDataQueries: [
        q('solicitudes', 'UrlRequestCount', 'Sum'), q('fallas', 'Url5xxCount', 'Sum'), q('promedio', 'UrlRequestLatency', 'Average'), q('p95', 'UrlRequestLatency', 'p95'), q('limitadas', 'Throttles', 'Sum'),
      ] }));
      const v = Object.fromEntries(r.MetricDataResults.map((x) => [x.Id, x.Values || []]));
      const suma = (k) => (v[k] || []).reduce((a, b) => a + b, 0); const max = (k) => (v[k]?.length ? Math.round(Math.max(...v[k])) : null);
      return { solicitudes: suma('solicitudes'), fallas: suma('fallas'), limitadas: suma('limitadas'), promedio: max('promedio'), p95: max('p95') };
    };
    try { const [dia, semana] = await Promise.all([periodo(24), periodo(168)]); return { dia, semana }; }
    catch (e) { console.error('monitoreo', e.name); return { error: e.name }; }
  }

  /** Error de JavaScript en un navegador: tipo, archivo y pantalla. El mensaje no se guarda (podría traer datos). */
  async function errorNavegador(b) {
    const txt = (v, re, n) => String(v || '').replace(re, '').slice(0, n);
    const e = { fecha: nowIso(), error: txt(b.error, /[^A-Za-z]/g, 40) || 'Error', donde: txt(b.donde, /[^\w./:-]/g, 60), vista: txt(b.vista, /[^a-z]/g, 20), version: txt(b.version, /[^\d.]/g, 12) };
    const lista = (await getConfig('errores_web')) || [];
    await putConfig('errores_web', [e, ...lista].slice(0, 30));
    return { ok: true };
  }

  /** Aviso al celular del DEV cuando algo falla; máximo uno por hora. */
  async function alertar(texto) {
    const ultima = await getConfig('ultima_alerta');
    if (ultima && Date.now() - new Date(ultima) < 36e5) return;
    await putConfig('ultima_alerta', nowIso());
    for (const u of await usuariosPorRol('dev')) {
      await push().enviarATodos({ titulo: `${process.env.ALIADO || 'Portal'}: revisar el sistema`, cuerpo: String(texto).slice(0, 180), url: './#/sistema', tag: 'alerta' }, { usuario: u.usuario });
    }
  }
  return { uso, errorNavegador, alertar };
}
