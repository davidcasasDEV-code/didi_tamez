// Suscripción del aliado con ITIA: lo que ve el administrador, la pantalla de suspensión y el panel del rol DEV.
import { S, esAdmin } from '../app.js';
import { api, marca } from '../api.js';
import { esc, icon, fmtFecha, toast, modal, confirmar } from '../util.js';
import { contactosHtml } from './contacto.js';

const PLAN = { mensual: 'Mensual', anual: 'Anual' };
const fecha = (f) => (f ? fmtFecha(f + 'T12:00:00') : 'Sin registrar');
const falta = (d) => (d == null ? '' : d < -1 ? `Venció hace ${-d} días` : d === -1 ? 'Venció ayer' : d === 0 ? 'Vence hoy' : d === 1 ? 'Vence mañana' : `Faltan ${d} días`);
const clase = (s) => (s.estado === 'suspendida' || s.dias < 0 ? 'b-bad' : s.dias != null && s.dias <= 7 ? 'b-warn' : s.dias == null ? '' : 'b-ok');

/** Aviso en Inicio desde 7 días antes del cobro (solo administrador). */
export function avisoSuscripcion() {
  const s = esAdmin() && S.data.suscripcion; if (!s || s.dias == null || s.dias > 7) return '';
  return `<div class="card ${s.dias < 0 ? 'aviso-bad' : 'aviso-warn'} row"><div style="flex:1;min-width:220px"><b>${s.dias < 0 ? 'Tu suscripción venció' : `Tu plan ${(PLAN[s.plan] || '').toLowerCase()} se renueva ${s.dias === 0 ? 'hoy' : s.dias === 1 ? 'mañana' : `en ${s.dias} días`}`}</b><div class="small">${s.dias < 0 ? `Venció el ${fecha(s.proximo_cobro)}. Comunícate con ITIA para renovarla.` : `Próximo cobro: ${fecha(s.proximo_cobro)}.`}</div></div><a class="btn sm" href="#/contacto">Contactar a ITIA</a></div>`;
}
export function tarjetaSuscripcion(s) {
  if (!s) return '';
  const d = (l, v) => `<div><div class="small muted">${l}</div><b>${v}</b></div>`;
  return `<div class="card" style="margin-bottom:14px"><div class="card-h"><h2 style="flex:1">Mi suscripción</h2>${s.proximo_cobro ? `<span class="badge ${clase(s)}">${falta(s.dias)}</span>` : ''}</div>
    ${s.plan ? `<div class="sus-datos">${d('Plan', PLAN[s.plan])}${d('Última renovación', fecha(s.ultima_renovacion))}${d('Próximo cobro', fecha(s.proximo_cobro))}</div>
      <p class="small muted" style="margin:10px 0 0">Te avisamos aquí 7 días antes. Para que también llegue a tu celular, activa los avisos en Contacto.</p>` : '<p class="muted small" style="margin:0">ITIA aún no registra tu plan. Si tienes dudas, escríbenos desde Contacto.</p>'}</div>`;
}

export function pantallaSuspendido(root, { conSesion, reintentar, salir }) {
  root.innerHTML = `<div class="login-wrap"><div class="login-card sus-card"><img class="logo" src="assets/didi-mark.jpg" alt=""><h1>${esc(marca().portal)}</h1>
    <h2 style="margin-top:14px">En espera de la renovación</h2><p class="muted">El sistema está en pausa hasta que se renueve la suscripción. Tu información está guardada y completa. Comunícate con ITIA para seguir usándolo.</p>
    ${contactosHtml()}<div class="row" style="justify-content:center;margin-top:14px">${conSesion ? '<button class="btn primary" id="sre">Ya se renovó, volver a intentar</button>' : ''}<button class="btn" id="ssa">${conSesion ? 'Cerrar sesión' : 'Volver'}</button></div>
    <div class="powered">Una plataforma de <img class="itia-n" src="assets/itia-negro.png" alt="ITIA"><img class="itia-b" src="assets/itia-blanco.png" alt="ITIA"></div></div></div>`;
  root.querySelector('#sre')?.addEventListener('click', reintentar); root.querySelector('#ssa').onclick = salir;
}

// ---------------------------------------------------------------- panel DEV
const TIPO = { renovacion: 'Renovación', suspension: 'Suspensión', reactivacion: 'Reactivación' };
export function panelSuscripcion(s) {
  const sus = s.estado === 'suspendida';
  return `<div class="card" style="margin-bottom:14px"><div class="card-h" style="flex-wrap:wrap"><h2 style="flex:1">Suscripción</h2><span class="badge ${sus ? 'b-bad' : 'b-ok'}">${sus ? 'Acceso suspendido' : 'Acceso activo'}</span>${s.proximo_cobro ? `<span class="badge ${clase(s)}">${falta(s.dias)}</span>` : ''}</div>
    <div class="sus-datos"><div><div class="small muted">Plan</div><b>${PLAN[s.plan] || 'Sin registrar'}</b></div><div><div class="small muted">Última renovación</div><b>${fecha(s.ultima_renovacion)}</b></div><div><div class="small muted">Próximo cobro</div><b>${fecha(s.proximo_cobro)}</b></div></div>
    <div class="row" style="margin-top:14px"><button class="btn primary" id="sren">Registrar renovación</button>${sus ? '<button class="btn" id="sact">Reactivar acceso</button>' : '<button class="btn danger" id="ssus">Suspender acceso</button>'}</div>
    ${s.historial.length ? `<h3 style="margin:16px 0 8px">Historial</h3><div class="grid small">${s.historial.slice(0, 12).map((h) => `<div class="row"><b style="min-width:92px">${TIPO[h.tipo] || esc(h.tipo)}</b><span style="flex:1">${h.tipo === 'renovacion' ? `${PLAN[h.plan]} · pagó ${fecha(h.pago)} · cubre hasta ${fecha(h.hasta)}` : ''}${h.nota ? ` ${esc(h.nota)}` : ''}</span><span class="muted">${fmtFecha(h.fecha, true)}</span></div>`).join('')}</div>` : ''}</div>`;
}
export function conectarSuscripcion(el, s, aliado, actualizar) {
  const mandar = async (ruta, body, msg) => { try { await api(`/suscripcion/${ruta}`, { method: 'POST', body }); toast(msg); await actualizar(); return true; } catch (e) { toast(e.message, { tipo: 'err' }); return false; } };
  el.querySelector('#ssus')?.addEventListener('click', async () => { if (await confirmar(`Todos los usuarios de ${aliado || 'este aliado'} quedarán fuera del portal, incluidos los administradores. Sus datos no se borran.`, { ok: 'Suspender acceso', peligro: true })) mandar('suspender', {}, 'Acceso suspendido'); });
  el.querySelector('#sact')?.addEventListener('click', async () => { if (await confirmar(`${aliado || 'El aliado'} vuelve a tener acceso sin registrar un pago. Las fechas no cambian.`, { ok: 'Reactivar' })) mandar('reactivar', {}, 'Acceso reactivado'); });
  el.querySelector('#sren').onclick = () => {
    const hoy = new Date(Date.now() - 6 * 36e5).toISOString().slice(0, 10);
    const m = modal(`<h2>Registrar renovación</h2><form id="fs" class="grid"><div class="grid g2">
      <label class="field">Plan<select class="input" name="plan"><option value="mensual">Mensual</option><option value="anual" ${s.plan === 'anual' ? 'selected' : ''}>Anual</option></select></label>
      <label class="field">Fecha de pago<input class="input" type="date" name="pago" required value="${hoy}"></label></div>
      <label class="field">Próximo cobro<input class="input" type="date" name="proximo_cobro" required></label>
      <label class="field">Nota interna (opcional)<input class="input" name="nota" maxlength="300" placeholder="Ej. transferencia, folio del recibo"></label>
      ${s.estado === 'suspendida' ? '<div class="small">Al guardar se reactiva el acceso.</div>' : ''}
      <div class="actions"><button type="button" class="btn" data-close>Cancelar</button><button class="btn primary">Guardar renovación</button></div></form>`);
    const f = m.el.querySelector('#fs').elements;
    // Sugerencia: sigue el día de corte; si es la primera vez (o ya pasó), cuenta desde el pago. Se puede corregir a mano.
    const mas = (b, n) => { const [y, me, d] = b.split('-').map(Number); const fin = new Date(Date.UTC(y, me + n, 0)); return new Date(Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth(), Math.min(d, fin.getUTCDate()))).toISOString().slice(0, 10); };
    const sug = () => { if (!f.pago.value) return; const n = f.plan.value === 'anual' ? 12 : 1; let p = mas(s.proximo_cobro || f.pago.value, n); if (p <= f.pago.value) p = mas(f.pago.value, n); f.proximo_cobro.value = p; };
    f.plan.onchange = sug; f.pago.onchange = sug; sug();
    m.el.querySelector('#fs').onsubmit = async (e) => { e.preventDefault(); if (await mandar('renovar', Object.fromEntries(new FormData(e.target)), 'Renovación registrada')) m.close(); };
  };
}
