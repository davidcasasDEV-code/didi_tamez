// Contacto: quiénes somos (ITIA) y datos de los socios. También se abre desde la pantalla de entrada.
import { esc, icon, avatar, modal, copiar, toast } from '../util.js';
import { botonInstalar, conectarInstalar, verNovedades, versionActual } from '../pwa.js';
import { getToken, marca, enDemo } from '../api.js';
import { CLIENTE } from '../cliente.js';

// Contactos de ITIA y liga de este portal: vienen de cliente/cliente.json. El QR (assets/qr-portal.png) apunta a la misma liga.
const SOCIOS = CLIENTE.contactos;
const URL_PORTAL = CLIENTE.url;
const fmtTel = (t) => `${t.slice(0, 2)} ${t.slice(2, 6)} ${t.slice(6)}`;

const QUE_HACEMOS = [
  ['car', 'Seguimiento semanal', 'Asignaciones por segmento A, B y C con la lista que envía DiDi cada semana.'],
  ['users', 'Control de reclutamiento', 'Quién reclutó a quién, documentos pendientes y activación con el primer viaje.'],
  ['note', 'Reportes para el dueño', 'Resumen semanal y reporte ejecutivo en PDF, listos para decidir.'],
];

export const contactosHtml = () => `<div class="socios">${SOCIOS.map((s) => `
    <div class="card socio">
      <div class="row">${avatar(s.nombre, s.tel)}<div style="min-width:0"><b>${esc(s.nombre)}</b><div class="small muted">Socio · ITIA</div></div></div>
      <div class="socio-tel">${icon('phone')} ${esc(fmtTel(s.tel))}</div>
      <div class="row">
        <a class="btn" href="tel:+52${esc(s.tel)}">${icon('phone')} Llamar</a>
        <a class="btn wa" href="https://wa.me/52${esc(s.tel)}" target="_blank" rel="noopener">${icon('wa')} WhatsApp</a>
      </div>
    </div>`).join('')}
  </div>`;
export function contactoHtml() {
  return `
  <div class="card itia-hero">
    <div class="itia-logo"><img class="itia-n" src="assets/itia-negro.png" alt="ITIA"><img class="itia-b" src="assets/itia-blanco.png" alt="ITIA"></div>
    <div class="itia-nombre">International Technology IA</div>
    <h2 style="margin-top:14px">Quiénes somos</h2>
    <p>ITIA es una empresa de tecnología que da servicio a los <b>Aliados Autorizados de DiDi</b> para el
      seguimiento y control de sus choferes. Desarrollamos y operamos este portal para que cada aliado sepa,
      en todo momento, a quién contactar, cómo va su equipo y qué resultados da cada semana.</p>
    <div class="que-hacemos">${QUE_HACEMOS.map(([ic, t, d]) => `
      <div class="qh"><div class="qh-ic">${icon(ic)}</div><div><b>${esc(t)}</b><div class="small muted">${esc(d)}</div></div></div>`).join('')}
    </div>
  </div>
  <h2 class="sec-h">Contáctanos</h2>
  ${contactosHtml()}
  <p class="small muted" style="margin:0 0 14px">Para operar el portal y dar soporte, ITIA mantiene una cuenta técnica que no muestra choferes ni cifras.</p>
  <div class="card qr-card ${enDemo() ? 'hidden' : ''}">
    <img class="qr-img" src="assets/qr-portal.png" alt="Código QR del portal" width="180" height="180">
    <div class="qr-txt">
      <h2>Comparte el portal</h2>
      <p class="muted">Escanéalo con la cámara del celular: abre el portal y desde ahí se instala la app.
        En Android, toca «Instalar app»; en iPhone, ábrelo en Safari y agrégalo a inicio.</p>
      <div class="qr-url">${esc(URL_PORTAL)}</div>
      <div class="row" style="flex-wrap:wrap">
        <a class="btn sm" href="assets/qr-portal.png" download="QR - ${esc(marca().portal)}.png">${icon('down')} Descargar QR</a>
        <button class="btn sm" id="bcopiar" type="button">${icon('copy')} Copiar liga</button>
      </div>
    </div>
  </div>
  <div class="card row ver-card">
    <div class="ver-txt"><b>Portal ${esc(marca().portal)}</b><div class="small muted">Versión ${esc(versionActual() ? 'v' + versionActual() : '')} · un servicio de ITIA</div></div>
    <button class="btn sm" id="bnov" type="button">${icon('spark')} Novedades</button>
    ${botonInstalar('btn sm primary', 'binstalar3')}
    ${getToken() ? '<span data-avisos="btn sm"></span>' : ''}
  </div>`;
}

function conectar(root) {
  root.querySelector('#bcopiar')?.addEventListener('click', async () => { if (await copiar(URL_PORTAL)) toast('Liga copiada'); });
  root.querySelector('#bnov')?.addEventListener('click', verNovedades);
  conectarInstalar(root);
  document.dispatchEvent(new Event('avisos-cambio'));
}

export function renderContacto(el) {
  el.innerHTML = `<div class="topbar"><div><h1>Contacto</h1><div class="muted">Quiénes somos y cómo comunicarte con nosotros</div></div></div>
    <div class="contacto">${contactoHtml()}</div>`;
  conectar(el);
}

/** Versión en ventana, para la pantalla de entrada (sin sesión). */
export function abrirContacto() {
  const m = modal(`<div class="contacto">${contactoHtml()}</div><div class="actions"><button class="btn" data-close>Cerrar</button></div>`, { wide: true });
  conectar(m.el);
}
