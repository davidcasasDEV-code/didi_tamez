// Suscripción del aliado con ITIA: plan, renovaciones, suspensión y avisos de cobro.
// Solo el rol DEV la modifica; el administrador la consulta. El sistema avisa, pero nunca suspende por su cuenta.
const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const PLANES = { mensual: 1, anual: 12 };
// Días antes del cobro en que se avisa (-1 = ya venció)
const UMBRALES = [7, 3, 1, 0, -1];

/** Fecha de hoy en Monterrey (UTC-6 todo el año). */
export const hoyLocal = (d = new Date()) => new Date(d.getTime() - 6 * 36e5).toISOString().slice(0, 10);
export const diasEntre = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
/** Suma meses respetando el día de corte (31 ene + 1 mes = 28 feb; + 1 mes = 31 mar). */
export function sumarMeses(fecha, meses, dia = Number(fecha.slice(8))) {
  const [y, m] = fecha.split('-').map(Number);
  const ultimo = new Date(Date.UTC(y, m - 1 + meses + 1, 0));
  return new Date(Date.UTC(ultimo.getUTCFullYear(), ultimo.getUTCMonth(), Math.min(dia, ultimo.getUTCDate()))).toISOString().slice(0, 10);
}
const validaFecha = (f) => FECHA.test(f || '') && !Number.isNaN(Date.parse(f)) && new Date(f + 'T00:00:00Z').toISOString().slice(0, 10) === f;
const bonita = (f) => new Date(f + 'T12:00:00Z').toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export function crearSuscripcion(ctx) {
  const { HttpError, nowIso, getConfig, putConfig, bumpVersion, registrarEvento, push, usuariosPorRol } = ctx;
  const leer = async () => (await getConfig('suscripcion')) || { estado: 'activa', plan: null, ultima_renovacion: null, proximo_cobro: null, historial: [] };
  const suspendida = async () => (await leer()).estado === 'suspendida';

  /** Lo que ve el administrador: sin notas internas. */
  async function resumen(rol = 'admin') {
    const s = await leer();
    const dias = s.proximo_cobro ? diasEntre(hoyLocal(), s.proximo_cobro) : null;
    const base = { estado: s.estado, plan: s.plan, ultima_renovacion: s.ultima_renovacion, proximo_cobro: s.proximo_cobro, dias };
    if (rol === 'dev') return { ...base, historial: s.historial || [], suspendida_en: s.suspendida_en || null };
    return { ...base, renovaciones: (s.historial || []).filter((h) => h.tipo === 'renovacion').slice(0, 12).map((h) => ({ fecha: h.pago, plan: h.plan, hasta: h.hasta })) };
  }
  async function guardar(user, cambios, evento) {
    const s = await leer();
    const nuevo = { ...s, ...cambios, historial: [{ fecha: nowIso(), por: user.nombre, ...evento }, ...(s.historial || [])].slice(0, 100) };
    await putConfig('suscripcion', nuevo);
    await registrarEvento({ usuario: user, tipo: 'suscripcion', resultado: 'Actualizó la suscripción' });
    await bumpVersion(); // los portales abiertos se enteran en su siguiente sincronización
    return resumen('dev');
  }

  async function renovar(user, b) {
    const s = await leer(); const plan = String(b.plan || s.plan || '');
    if (!PLANES[plan]) throw new HttpError(400, 'Elige el plan: mensual o anual');
    const pago = String(b.pago || hoyLocal());
    if (!validaFecha(pago)) throw new HttpError(400, 'La fecha de pago no es válida');
    // Si no se indica, el siguiente cobro sigue el corte que ya tenía; si es la primera vez, cuenta desde el pago.
    let proximo = String(b.proximo_cobro || (s.proximo_cobro ? sumarMeses(s.proximo_cobro, PLANES[plan], s.dia_corte) : ''));
    if (!b.proximo_cobro && proximo <= pago) proximo = sumarMeses(pago, PLANES[plan]);
    if (!validaFecha(proximo) || proximo <= pago) throw new HttpError(400, 'El próximo cobro debe ser posterior a la fecha de pago');
    return guardar(user, { plan, ultima_renovacion: pago, proximo_cobro: proximo, dia_corte: Number(proximo.slice(8)), estado: 'activa', suspendida_en: null, avisado: null },
      { tipo: 'renovacion', plan, pago, hasta: proximo, nota: String(b.nota || '').slice(0, 300) });
  }

  async function ruta(method, path, body, user) {
    if (method === 'GET' && path === '/suscripcion') {
      if (!['admin', 'dev'].includes(user.rol)) throw new HttpError(403, 'Solo un administrador puede ver la suscripción');
      return resumen(user.rol);
    }
    if (!path.startsWith('/suscripcion/')) return undefined;
    if (user.rol !== 'dev') throw new HttpError(403, 'La suscripción la administra ITIA');
    if (method === 'POST' && path === '/suscripcion/renovar') return renovar(user, body);
    if (method === 'POST' && path === '/suscripcion/suspender') return guardar(user, { estado: 'suspendida', suspendida_en: nowIso() }, { tipo: 'suspension', nota: String(body.nota || '').slice(0, 300) });
    if (method === 'POST' && path === '/suscripcion/reactivar') return guardar(user, { estado: 'activa', suspendida_en: null }, { tipo: 'reactivacion', nota: String(body.nota || '').slice(0, 300) });
    return undefined;
  }

  /** Revisión diaria: manda cada aviso una sola vez por fecha de cobro (si un día no corrió, lo alcanza al siguiente). */
  async function avisar(hoy = hoyLocal()) {
    const s = await leer();
    if (!s.proximo_cobro || s.estado === 'suspendida') return { aviso: null };
    const dias = diasEntre(hoy, s.proximo_cobro);
    const umbral = UMBRALES.filter((u) => dias <= u).pop(); // el más cercano al vencimiento
    if (umbral === undefined) return { aviso: null, dias };
    const clave = `${s.proximo_cobro}#${umbral}`;
    if (s.avisado === clave) return { aviso: null, dias };
    const plan = s.plan === 'anual' ? 'anual' : 'mensual';
    const cuando = dias > 1 ? `en ${dias} días` : dias === 1 ? 'mañana' : dias === 0 ? 'hoy' : null;
    const [admins, devs] = await Promise.all([usuariosPorRol('admin'), usuariosPorRol('dev')]);
    const res = { admin: 0, dev: 0 };
    const enviar = async (us, datos) => { let n = 0; for (const u of us) n += (await push().enviarATodos(datos, { usuario: u.usuario })).ok; return n; };
    res.admin = await enviar(admins, {
      titulo: cuando ? `Tu plan ${plan} se renueva ${cuando}` : 'Tu suscripción venció',
      cuerpo: cuando ? `Próximo cobro: ${bonita(s.proximo_cobro)}. Contacta a ITIA si tienes dudas.` : `Venció el ${bonita(s.proximo_cobro)}. Comunícate con ITIA para renovarla.`,
      url: './#/admin', tag: 'suscripcion',
    });
    if (umbral <= 3) res.dev = await enviar(devs, {
      titulo: `${process.env.ALIADO || 'Aliado'}: ${cuando ? `cobro ${cuando}` : 'suscripción vencida'}`,
      cuerpo: `Plan ${plan}, ${bonita(s.proximo_cobro)}. Registra la renovación en Sistema cuando se confirme el pago.`, url: './#/sistema', tag: 'suscripcion',
    });
    await putConfig('suscripcion', { ...(await leer()), avisado: clave });
    return { aviso: umbral, dias, enviados: res };
  }
  return { ruta, resumen, suspendida, avisar };
}
