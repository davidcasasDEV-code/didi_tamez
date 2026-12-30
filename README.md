# DIDI_Choferes_Tamez · Portal de seguimiento de conductores

Portal web para **Autos Tamez (Aliado Autorizado de DiDi)**: importa los Excel semanales de DiDi, calcula los
segmentos de contacto **A / B / C**, reparte choferes entre el equipo de reclutamiento y genera mensajes de
WhatsApp listos para enviar. Todo el equipo ve en (casi) tiempo real lo que hace cada quien.

**Portal:** https://d30n1fqc5gkqe7.cloudfront.net

## Un sistema, una instalación por aliado

Cada aliado de ITIA tiene su propio repositorio, liga, base de datos, servidor y archivos; nada se comparte. El sistema es el mismo:
lo único propio de cada repositorio es `cliente/` (nombre, prefijo de AWS, contactos, plantillas iniciales, QR) e `infra/outputs.env`.
Todo recurso en AWS lleva la etiqueta `Aliado = Aliado - <nombre>`.

* `bash infra/homologar.sh ../didi-torres-coeh` copia el sistema al otro aliado sin tocar lo suyo. Después: revisar, commit y deploy allá.
* `setup.sh` y `deploy.sh` se detienen si los recursos no son del aliado de `cliente/cliente.json`.
* `bash infra/activacion.sh admin "Nombre"` (o `dev`) genera una liga de un solo uso, 7 días, para que cada quien cree su acceso.

## Arquitectura (AWS, cuenta 164285338518, us-east-1)

```
Navegador ──https──► CloudFront (E830B0G98J1C1)
                       ├─ /*      → S3 didi-choferes-tamez-portal-164285338518 (privado, acceso solo por OAC)
                       └─ /api/*  → Lambda DIDI_Choferes_Tamez_API (Function URL, Node 22 ARM, sin dependencias)
                                      └─ DynamoDB (bajo demanda)
                                           DIDI_Choferes_Tamez_Usuarios     usuario
                                           DIDI_Choferes_Tamez_Choferes     id (ID DiDi o CURP-<curp> si aún no tiene ID)
                                           DIDI_Choferes_Tamez_Semanas      semana + id  (métricas; solo 3 semanas)
                                           DIDI_Choferes_Tamez_Seguimiento  id + ts, GSI Feed (actividad del equipo)
                                           DIDI_Choferes_Tamez_Plantillas   id
                                           DIDI_Choferes_Tamez_Config       clave (jwt_secret, umbrales, version, importaciones, ganancia_pct, suscripcion)
                                           DIDI_Choferes_Tamez_Finanzas     semana + id  (ingresos; no se depura)
EventBridge DIDI_Choferes_Tamez_Revision_Diaria (9:00 Monterrey) → Lambda: revisión del sistema y avisos de suscripción
```

* **Sin servidores encendidos**: todo es pago por uso → con este volumen queda dentro de la capa gratuita (≈ $0–1 USD/mes).
* **Tiempo real**: cada navegador consulta `/api/version` cada 20 s (1 lectura); solo si cambió algo descarga los datos.
* **Seguridad**: contraseñas con scrypt, sesión JWT de 12 h, bucket privado, rol IAM con acceso solo a las tablas del proyecto,
  PITR (respaldo continuo 35 días) en todas las tablas.
* Todos los recursos llevan las etiquetas `Proyecto=DIDI_Choferes_Tamez` y `Aliado=Aliado - Tamez`.

## Reglas de negocio

| Segmento | Criterio (editable en Administración) | Plan |
|---|---|---|
| **A · Sin viajes** | viajes = 0 en su última semana | Lun mensaje · Mar llamada · Jue seguimiento |
| **B · Horas a la baja** | viajes > 0 y (viajes < 70 **o** TSH ≥ 15 % menor que la semana previa) | Mar recomendación · Jue seguimiento |
| **C · Alto potencial** | viajes > 70 (como en el Excel de DiDi) | Mié impulsar |

Un solo segmento por conductor (A > B > C). Solo aplica a choferes en operación (lista de asignados o productividad) y no bloqueados.
**Depuración:** al importar se conservan las 3 semanas más recientes; cualquier semana más antigua se borra de `Semanas`
(los choferes, sus asignaciones e historial de contactos se conservan).

## Modo demo (interno)

Con rol DEV, *Sistema → Abrir demo* muestra el portal completo con datos ficticios, como dueño o reclutadora. Corre todo en el
navegador (`web/js/demo/`): `api()` no llama al servidor mientras está activo. Los cambios se pierden al recargar. No se anuncia en novedades.

## Secciones

* **Asignaciones**: SOLO la lista semanal de conductores asignados que manda DiDi (los 300). Selección por renglón del
  Excel ("del 1 al 150") para repartir, bienvenida + Anexo D marcada una sola vez, y exportación **Formato DiDi (semana)**
  con *Contactado o no?* y Lunes–Viernes llenos desde el historial.
* **Reclutamiento**: la base de reclutas del equipo en tres partes: *Esperando estatus*, *Conduciendo* (primer viaje / activo / comeback / marcado en su Excel) y *En DiDi sin reclutador*. Fuentes: Conversión, Productividad, Recuperación del Dashboard DiDi + Excel propio del equipo (hojas "esperando status"/"conduciendo", importable; empata por CURP/celular, idempotente) con quién los reclutó, documentos,
  y **activados por reclutador** (para pago). Activado = primer viaje; la semana es la de la fecha de primer viaje de DiDi.
  Las altas manuales usan id `CURP-…`/`TEL-…` y se **fusionan** solas cuando DiDi manda a esa persona con su ID
  (empate por CURP o celular; se heredan reclutador, notas, asignación e historial). Solo el admin cambia "reclutado por".
* **Permisos**: el reclutador solo ve en Asignaciones (y en Inicio/Actividad) los choferes que tiene asignados; el servidor ni siquiera le envía los demás y bloquea ver o registrar contactos de choferes ajenos. La base de Reclutamiento la ve todo el equipo. Solo el administrador asigna/reparte.
* **Ganancias (solo administrador)**: ganancia = ingreso por viajes × % vigente en cada semana (`ganancia_pct`). El servidor quita ingreso, IPH, IPOH, subsidio y los KPI con montos a quien no sea administrador; `/ganancias` responde 403. Al eliminar un chofer sus montos quedan sin nombre.
* **Bloqueados**: `choferes.bloqueo` (estado, motivo, fecha, folio, responsable). Mientras está activo el chofer sale de A/B/C. Cada reclutador ve los suyos.
* **Suscripción**: la administra el DEV en *Sistema* (renovar, suspender, reactivar). Suspendida, el servidor responde 403 `suspendido` a todos menos al DEV; no se borra nada. Avisa a 7, 3, 1, 0 días y al vencer; nunca suspende sola.
* **Rol DEV (ITIA)**: cuenta técnica sin datos del negocio. Ve *Sistema* (servicios, uso, fallas, errores de navegador, usuarios dados de alta, suscripción), *Actividad* y *Contacto*. El servidor solo le permite `RUTAS_DEV`. No aparece para el equipo ni se crea o edita desde el portal; se da de alta con `infra/activacion.sh dev`. Nota: quien tenga las llaves de AWS puede técnicamente leer las tablas; el rol limita el portal, no la cuenta de AWS.
* **Importar**: los Excel de DiDi, solo el administrador (traen ingresos). Cada reclutador importa su Excel de reclutas a su nombre y no toca reclutas de otros.
* **Editar / Eliminar**: desde el detalle. Editar (nombre, celular, CURP, ciudad, auto) lo puede hacer quien ve al chofer; eliminar: el admin cualquiera, el reclutador solo sus reclutas. Si DiDi vuelve a mandar a la persona, reaparece.
* **WhatsApp Business API (oficial)**: módulo backend/whatsapp.mjs. Envío de plantillas aprobadas por Meta (uno o en lote, con límite diario por persona), mensajes libres dentro de la ventana de 24 h, webhook /api/whatsapp/webhook (firma X-Hub-Signature-256) que guarda respuestas en la tabla Mensajes y marca SÍ/NO. Bandeja en el portal (Mensajes). Token y App Secret en SSM (/DIDI_Choferes_Tamez/whatsapp/*, SecureString); el resto en Config "whatsapp". Alta en Meta: docs/Alta WhatsApp Business API - paso a paso.md. Aviso de privacidad para la app de Meta: /privacidad.html.
* **Anexo D**: se sube en Administración (S3 `docs/`, URL con versión) y entra en la bienvenida con `{liga_anexo_d}`.

## Excel soportados (se detectan solos)

* `【AutoTamez】La lista de conductores asignados.xlsx` → semana = `semana_evaluacion`; columnas Lunes–Viernes se guardan como nota.
* `Dashboard V2.0 _ [Autos Tamez] _ W[NN].xlsx` → hojas General (KPIs), Conversión (documentos), Productividad, Recuperación; semana = `W[NN]`.

## Operación

```bash
# Infraestructura (idempotente) + código de la Lambda
AWS_PROFILE=didi-tamez bash infra/setup.sh
# Publicar el portal (y la Lambda con "api")
AWS_PROFILE=didi-tamez bash infra/deploy.sh [api]
```

Las salidas (bucket, distribución, URL) quedan en `infra/outputs.env`. El primer administrador entra con una liga de
`infra/activacion.sh`; los demás se dan de alta desde **Administración**. Pruebas del servidor: `node pruebas/api.mjs`.

## Estructura

```
cliente/   lo propio de este aliado: cliente.json, plantillas.mjs, qr-portal.png
backend/   index.mjs (API), finanzas, suscripcion, monitoreo, push, whatsapp, defaults (umbrales)
web/       index.html, css/, js/ (app, api, logic, importer, util, views/*)
infra/     setup.sh (crea todo en AWS), deploy.sh (publica), marca.mjs, activacion.sh, homologar.sh
pruebas/   api.mjs (permisos, ganancias, suspensión, avisos; datos ficticios)
```

## Demo con datos ficticios

`node demo/server.mjs` levanta el portal completo en http://localhost:5174 con el backend real y AWS simulado en memoria
(usuarios `demo` = dueño del aliado, `laura` = reclutadora, `dev` = ITIA; contraseña `demo1234`). Sirve para enseñar el
sistema, sacar capturas o grabar video sin exponer datos reales. No se publica.
