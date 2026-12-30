// Alta con liga de activación (un solo uso): cada quien elige su usuario y contraseña.
import { api, marca, setToken } from '../api.js';
import { esc } from '../util.js';
export async function renderActivar(root, token, entrar) {
  const marco = (x) => { root.innerHTML = `<div class="login-wrap"><div class="login-card"><img class="logo" src="assets/didi-mark.jpg" alt=""><h1>${esc(marca().portal)}</h1>${x}<div class="powered">Una plataforma de <img class="itia-n" src="assets/itia-negro.png" alt="ITIA"><img class="itia-b" src="assets/itia-blanco.png" alt="ITIA"></div></div></div>`; };
  marco('<p class="muted">Revisando tu liga…</p>');
  let a; try { a = await api('/activar/ver', { method: 'POST', body: { token } }); } catch (e) { marco(`<p>${esc(e.message)}</p><a class="btn" href="./">Ir a la entrada</a>`); root.querySelector('a').onclick = () => { history.replaceState(null, '', './'); location.reload(); return false; }; return; }
  marco(`<p class="muted" style="margin:4px 0 0">Crea tu acceso ${a.rol === 'dev' ? 'de ITIA (cuenta técnica)' : 'de administrador'}</p>
    <form id="fa"><label class="field">Tu nombre<input class="input" name="nombre" required autocomplete="name" value="${esc(a.nombre || '')}"></label>
      <label class="field">Usuario para entrar<input class="input" name="usuario" required autocomplete="username" autocapitalize="none" pattern="[a-zA-Z0-9._\\-]{3,30}" title="De 3 a 30 letras, números, punto o guion"></label>
      <label class="field">Contraseña (mínimo 8 caracteres)<input class="input" type="password" name="password" minlength="8" required autocomplete="new-password"></label>
      <label class="field">Repite la contraseña<input class="input" type="password" name="otra" minlength="8" required autocomplete="new-password"></label>
      <div class="err" id="aerr"></div><button class="btn primary" style="justify-content:center;padding:11px">Crear mi acceso</button></form>`);
  root.querySelector('#fa').onsubmit = async (e) => {
    e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const err = root.querySelector('#aerr'); const b = e.target.querySelector('button');
    if (f.password !== f.otra) { err.textContent = 'Las contraseñas no coinciden'; return; }
    b.disabled = true; err.textContent = '';
    try { const r = await api('/activar', { method: 'POST', body: { token, nombre: f.nombre, usuario: f.usuario, password: f.password } }); setToken(r.token); history.replaceState(null, '', './'); entrar(); }
    catch (x) { err.textContent = x.message; b.disabled = false; }
  };
}
