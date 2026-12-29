// Plantillas neutras para el modo demo (sin nombre ni dirección de ningún aliado).
export const UMBRALES = {"b_viajes_max":70,"b_caida_tsh_pct":15,"c_viajes_min":70};
export const PLANTILLAS = [
  {
    "id": "bienvenida",
    "orden": 1,
    "categoria": "bienvenida",
    "nombre": "Bienvenida · Primer contacto (Anexo D)",
    "texto": "Hola, {nombre}. ¡Mucho gusto! Soy {mi_nombre} y te contacto de parte de Tu Empresa, Aliado Autorizado de DiDi.\n\nSomos un Aliado Autorizado de DiDi en tu ciudad. Colaboramos con DiDi para brindar atención y soporte local a los conductores de la plataforma.\n\nHasta el momento, hemos apoyado a muchos conductores, principalmente en temas de activación, orientación sobre el uso de la aplicación y recomendaciones para mejorar su productividad y generar mayores ganancias en la plataforma.\n\nA partir de ahora, seré uno de tus puntos de contacto locales. Si tienes alguna duda o no te funciona la app o cambiaste de celular y no puedes ingresar, puedes comunicarte conmigo NO TIENE COSTO. ¡Estamos para ayudarte!\n\nTe comparto nuestro Aviso de Privacidad (Anexo D):\n{liga_anexo_d}\n\n*Si NO deseas que sea parte de tu soporte Gratuito FAVOR DE AVISAR*\n\nSi estás interesado en el soporte gratuito escribe SI y si no estás interesado NO por favor"
  },
  {
    "id": "seg_a",
    "orden": 2,
    "categoria": "A",
    "nombre": "A · Sin viajes (lunes)",
    "texto": "Hola, {nombre}. Soy {mi_nombre} de Tu Empresa, Aliado Autorizado de DiDi.\n\n{comparativa} ¿Todo bien? Nos gustaría saber el motivo para poder apoyarte:\n1) Tengo otro trabajo\n2) No me entran viajes\n3) Las tarifas\n4) Los beneficios\n5) Otro\n\nRespóndeme con el número y con gusto te ayudo. 🙌"
  },
  {
    "id": "seg_b",
    "orden": 3,
    "categoria": "B",
    "nombre": "B · Horas a la baja (martes)",
    "texto": "Hola, {nombre}. Soy {mi_nombre} de Tu Empresa, Aliado Autorizado de DiDi.\n\n{comparativa} Estuviste {horas} h conectado. Te comparto algunas recomendaciones para aprovechar mejor tu tiempo y ganar más:\n• Conéctate en horas pico (mañana 6–9 am y tarde 6–9 pm).\n• Revisa el Mapa de Demanda para ubicar las zonas con más solicitudes.\n• Usa \"Rumbo al destino\" cuando vayas a casa para tomar viajes en tu camino.\n• Configura tu Zona Preferida.\n\n¿Te gustaría que te ayude a configurarlo? Quedo al pendiente."
  },
  {
    "id": "seg_c",
    "orden": 4,
    "categoria": "C",
    "nombre": "C · Alto potencial (miércoles)",
    "texto": "¡Hola, {nombre}! Soy {mi_nombre} de Tu Empresa, Aliado Autorizado de DiDi.\n\n¡Vas muy bien! {comparativa} 🚗💨 Estás muy cerca de subir de nivel en DiDi Élite, que te da beneficios en gasolina, seguro y telefonía.\n\nCon unas horas más esta semana puedes lograrlo. ¿Te gustaría que revisemos juntos cuánto te falta? También te invitamos a nuestra oficina, para mostrarte \"Pon tu precio\", el Centro de viajes y el Mapa de Demanda."
  },
  {
    "id": "seguimiento",
    "orden": 5,
    "categoria": "seguimiento",
    "nombre": "Seguimiento (jueves)",
    "texto": "Hola, {nombre}, soy otra vez yo, {mi_nombre}, de Tu Empresa.\n\nNada más para saber cómo vas esta semana. {comparativa} ¿Te sirvieron las recomendaciones? Si tienes cualquier duda con la app, aquí estoy para apoyarte."
  },
  {
    "id": "documentos",
    "orden": 6,
    "categoria": "documentos",
    "nombre": "Documentos pendientes",
    "texto": "Hola, {nombre}. Soy {mi_nombre} de Tu Empresa, Aliado Autorizado de DiDi.\n\nVimos que tu registro en DiDi está casi listo, solo falta:\n{docs_pendientes}\n\nPuedes subirlos directamente desde la app de DiDi Conductor. Si necesitas ayuda, con gusto te apoyo por aquí o visítanos"
  },
  {
    "id": "recuperacion",
    "orden": 7,
    "categoria": "recuperacion",
    "nombre": "Recuperación · Te extrañamos",
    "texto": "Hola, {nombre}. Soy {mi_nombre} de Tu Empresa, Aliado Autorizado de DiDi.\n\n¡Te extrañamos en DiDi! Actualmente tienes disponible la promoción: {promocion}.\n\nSi quieres volver a conectarte y necesitas ayuda (app, documentos o cambio de celular), escríbeme y te apoyo sin costo."
  },
  {
    "id": "salida",
    "orden": 8,
    "categoria": "salida",
    "nombre": "Salida · Liga de opt-out",
    "texto": "Hola, {nombre}. Entendemos, gracias por avisarnos.\n\nSi ya no deseas recibir este acompañamiento de Tu Empresa, puedes darte de baja en esta liga:\n{liga_salida}\n\n¡Mucho éxito y aquí seguimos si algún día nos necesitas!"
  }
];
