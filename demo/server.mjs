// Demo local con datos ficticios: node demo/server.mjs → http://localhost:5174 (usuario demo o dev, contraseña demo1234)
// Corre el backend real con AWS simulado en memoria. Nada de aquí se publica ni toca producción.
import { register } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const AQUI = path.dirname(fileURLToPath(import.meta.url)); const WEB = path.join(AQUI, '..', 'web');
const stub = new URL('./aws-stub.mjs', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s,c,n){return s.startsWith('@aws-sdk/')?{url:${JSON.stringify(stub)},shortCircuit:true}:n(s,c)}`));
const { sembrar } = await import('../web/js/demo/datos.js');
const hash = (pw) => { const s = crypto.randomBytes(16).toString('hex'); return `${s}:${crypto.scryptSync(pw, s, 64).toString('hex')}`; };
globalThis.__TABLAS__ = sembrar(hash);
const { handler } = await import('../backend/index.mjs');
const TIPO = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
// Marca neutra: el nombre del aliado real no aparece en el demo
const neutro = (s) => s.replace(/Choferes Tamez/g, 'Choferes Demo').replace(/Autos ?Tamez/g, 'Tu Empresa').replace(/Av Ruiz Cortines #5287, en Guadalupe Nuevo Leon/g, 'tu ciudad').replace(/__V__/g, 'demo');
const leer = (req) => new Promise((ok) => { let b = ''; req.on('data', (d) => (b += d)).on('end', () => ok(b)); });
http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'); const cuerpo = await leer(req);
  if (u.pathname.startsWith('/api/')) {
    const r = await handler({ rawPath: u.pathname, headers: req.headers, body: cuerpo || undefined, queryStringParameters: Object.fromEntries(u.searchParams), requestContext: { http: { method: req.method } } });
    res.writeHead(r.statusCode, r.headers); return res.end(neutro(r.body));
  }
  if (u.pathname === '/version.json') return res.end('{"v":"demo"}');
  const f = path.join(WEB, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
  if (!f.startsWith(WEB) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  const ext = path.extname(f); const b = fs.readFileSync(f);
  res.writeHead(200, { 'content-type': TIPO[ext] || 'application/octet-stream', 'cache-control': 'no-store' });
  res.end(/js|html|json/.test(ext) ? neutro(b.toString('utf8')) : b);
}).listen(process.env.PORT || 5174, '127.0.0.1', () => console.log('Demo en http://localhost:' + (process.env.PORT || 5174)));
