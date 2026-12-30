// Valores iniciales. Las plantillas y umbrales se editan después desde el portal (Administración).

export const DEFAULT_UMBRALES = {
  b_viajes_max: 70,       // B: viajes > 0 y menos de este número…
  b_caida_tsh_pct: 15,    // …o horas conectado (TSH) ≥ este % menor que la semana previa
  c_viajes_min: 70,       // C: más de este número de viajes (DiDi usa >70; el slide 5.1 decía >100)
};

// Propias de cada aliado (carpeta cliente/); setup.sh las incluye en el paquete de la Lambda.
export { PLANTILLAS as DEFAULT_PLANTILLAS } from '../cliente/plantillas.mjs';
