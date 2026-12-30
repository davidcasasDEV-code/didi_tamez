// Notificaciones push (Web Push) sin dependencias: firma VAPID (ES256) y cifrado aes128gcm (RFC 8291 / 8188).
// - La llave VAPID se genera la primera vez y se guarda en SSM (SecureString).
// - Cada dispositivo que activa los avisos guarda su suscripción en Config con clave "push#<hash>".
// - deploy.sh invoca la Lambda con { tarea: 'push_version' } al publicar una versión: llega a todos los suscritos.
import crypto from 'node:crypto';
import { SSMClient, GetParameterCommand, PutParameterCommand } from '@aws-sdk/client-ssm';

const RUTA_SSM = `/${process.env.PREFIJO}/push/vapid`;
const b64u = (b) => Buffer.from(b).toString('base64url');
const desdeB64u = (s) => Buffer.from(String(s), 'base64url');

// ---------------------------------------------------------------- cifrado (exportado para pruebas)
const hmac = (llave, datos) => crypto.createHmac('sha256', llave).update(datos).digest();

/** Cifra `payload` para una suscripción { keys: { p256dh, auth } }. Devuelve el cuerpo listo para enviar. */
export function cifrar(payload, keys, { salt = crypto.randomBytes(16), ecdh } = {}) {
  const uaPub = desdeB64u(keys.p256dh); const auth = desdeB64u(keys.auth);
  if (uaPub.length !== 65 || auth.length !== 16) throw new Error('Suscripción inválida');
  const as = ecdh || crypto.createECDH('prime256v1'); if (!ecdh) as.generateKeys();
  const asPub = as.getPublicKey();
  const secreto = as.computeSecret(uaPub);
  const prkKey = hmac(auth, secreto);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const cifrado = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const cab = Buffer.alloc(21); salt.copy(cab, 0); cab.writeUInt32BE(4096, 16); cab.writeUInt8(65, 20);
  return Buffer.concat([cab, asPub, cifrado]);
}

/** JWT VAPID firmado con la llave privada (JWK P-256). */
export function jwtVapid(endpoint, jwk, sub) {
  const aud = new URL(endpoint).origin;
  const cab = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const cuerpo = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub }));
  const llave = crypto.createPrivateKey({ key: jwk, format: 'jwk' });
  const firma = crypto.sign('sha256', Buffer.from(`${cab}.${cuerpo}`), { key: llave, dsaEncoding: 'ieee-p1363' });
  return `${cab}.${cuerpo}.${b64u(firma)}`;
}
export const llavePublica = (jwk) => b64u(Buffer.concat([Buffer.from([4]), desdeB64u(jwk.x), desdeB64u(jwk.y)]));

// ---------------------------------------------------------------- módulo para la Lambda
export function crearPush(ctx) {
  const { db, T, cmd, HttpError, nowIso, scanAll, portalUrl } = ctx;
  const { PutCommand, DeleteCommand } = cmd;
  const ssm = new SSMClient({});
  let jwkCache = null;

  async function vapid() {
    if (jwkCache) return jwkCache;
    try {
      const r = await ssm.send(new GetParameterCommand({ Name: RUTA_SSM, WithDecryption: true }));
      jwkCache = JSON.parse(r.Parameter.Value); return jwkCache;
    } catch (e) { if (e.name !== 'ParameterNotFound') throw e; }
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = privateKey.export({ format: 'jwk' });
    // Overwrite:false → si dos Lambdas la crean a la vez, gana la primera y la otra la vuelve a leer
    try { await ssm.send(new PutParameterCommand({ Name: RUTA_SSM, Value: JSON.stringify(jwk), Type: 'SecureString', Overwrite: false })); jwkCache = jwk; }
    catch (e) { if (e.name !== 'ParameterAlreadyExists') throw e; return vapid(); }
    return jwkCache;
  }

  const claveDe = (endpoint) => 'push#' + crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 32);
  const validarSub = (s) => {
    try {
      const u = new URL(s?.endpoint);
      if (u.protocol !== 'https:' || !s.keys?.p256dh || !s.keys?.auth) throw 0;
    } catch { throw new HttpError(400, 'Suscripción inválida'); }
  };

  /** Envía un aviso a una suscripción. Devuelve 'ok', 'baja' (ya no existe) o 'error'. */
  async function enviarA(sub, datos) {
    const jwk = await vapid();
    const cuerpo = cifrar(JSON.stringify(datos), sub.keys);
    const r = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: `vapid t=${jwtVapid(sub.endpoint, jwk, portalUrl || 'https://example.com')}, k=${llavePublica(jwk)}`,
        'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(3 * 24 * 3600), Urgency: 'normal',
      },
      body: cuerpo,
    });
    if (r.status === 404 || r.status === 410) return 'baja';
    if (!r.ok) { console.error('push', r.status, new URL(sub.endpoint).host, (await r.text()).slice(0, 200)); return 'error'; }
    return 'ok';
  }

  async function suscripciones() {
    return scanAll(T.config, { FilterExpression: 'begins_with(clave, :p)', ExpressionAttributeValues: { ':p': 'push#' } });
  }

  /** Envía a todos (o a un usuario). Limpia las suscripciones que el navegador ya dio de baja. */
  async function enviarATodos(datos, { usuario } = {}) {
    const subs = (await suscripciones()).filter((s) => !usuario || s.valor?.usuario === usuario);
    const res = { ok: 0, bajas: 0, errores: 0 };
    await Promise.all(subs.map(async (s) => {
      let r; try { r = await enviarA(s.valor, datos); } catch (e) { console.error('push', e.message); r = 'error'; }
      if (r === 'ok') res.ok++; else if (r === 'baja') { res.bajas++; await db.send(new DeleteCommand({ TableName: T.config, Key: { clave: s.clave } })); } else res.errores++;
    }));
    return res;
  }

  async function ruta(method, path, body, user) {
    if (method === 'GET' && path === '/push/clave') return { clave: llavePublica(await vapid()) };
    if (method === 'POST' && path === '/push/suscribir') {
      const s = body.suscripcion; validarSub(s);
      await db.send(new PutCommand({ TableName: T.config, Item: { clave: claveDe(s.endpoint), valor: {
        usuario: user.usuario, endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth },
        dispositivo: String(body.dispositivo || '').slice(0, 120), creado: nowIso() } } }));
      return { ok: true };
    }
    if (method === 'POST' && path === '/push/baja') {
      if (body.endpoint) await db.send(new DeleteCommand({ TableName: T.config, Key: { clave: claveDe(String(body.endpoint)) } }));
      return { ok: true };
    }
    if (method === 'POST' && path === '/push/prueba') {
      return enviarATodos({ titulo: 'Avisos activados', cuerpo: 'Así te avisaremos cuando haya una versión nueva del portal.', url: './#/contacto' }, { usuario: user.usuario });
    }
    return undefined;
  }

  return { ruta, enviarATodos, clave: async () => llavePublica(await vapid()), total: async () => (await suscripciones()).length };
}
