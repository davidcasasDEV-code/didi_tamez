// Pone los datos del aliado (cliente/cliente.json) en la copia del portal que se va a publicar.
//   node infra/marca.mjs <carpeta del portal> <liga>
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const CLIENTE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'cliente');
export const leerCliente = () => JSON.parse(fs.readFileSync(path.join(CLIENTE_DIR, 'cliente.json'), 'utf8'));
const html = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const reemplazar = (texto, c) => texto.replaceAll('__PORTAL__', html(c.portal)).replaceAll('__EMPRESA__', html(c.empresa)).replaceAll('__DOMICILIO__', c.domicilio ? ` · ${html(c.domicilio)}.` : '');
/** Módulo web/js/cliente.js: solo lo que el navegador necesita. */
export const moduloCliente = (c, url) => `// Generado al publicar desde cliente/cliente.json: no se edita a mano.\nexport const CLIENTE = ${JSON.stringify({ portal: c.portal, empresa: c.empresa, archivo: c.archivo, contactos: c.contactos, url }, null, 2)};\n`;
const num = (v) => v.split('.').reduce((a, x) => a * 1000 + Number(x), 0);

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , out, url] = process.argv; const c = leerCliente();
  for (const f of ['index.html', 'manifest.json', 'sw.js', 'privacidad.html']) fs.writeFileSync(path.join(out, f), reemplazar(fs.readFileSync(path.join(out, f), 'utf8'), c));
  fs.writeFileSync(path.join(out, 'js', 'cliente.js'), moduloCliente(c, url.replace(/\/?$/, '/')));
  fs.copyFileSync(path.join(CLIENTE_DIR, 'qr-portal.png'), path.join(out, 'assets', 'qr-portal.png'));
  // Cada aliado ve las novedades desde la versión con la que empezó
  const nov = path.join(out, 'novedades.json'); const lista = JSON.parse(fs.readFileSync(nov, 'utf8')).filter((n) => num(n.version) >= num(c.novedades_desde));
  fs.writeFileSync(nov, JSON.stringify(lista, null, 2));
  const falta = ['index.html', 'manifest.json', 'sw.js', 'privacidad.html'].filter((f) => /__[A-Z]+__/.test(fs.readFileSync(path.join(out, f), 'utf8')));
  if (falta.length) { console.error('Quedaron datos sin llenar en', falta.join(', ')); process.exit(1); }
}
