import type { SenaId } from '../engine';

/** Cómo se muestran las señas: solo el gesto (qué quiere decir cada una hay que saberlo). */
export const SENA_ICON: Record<SenaId, string> = {
  cejas: '🤨',
  guiño: '😉',
  'boca-izq': '😏',
  'boca-der': '😏',
  labio: '😬',
  beso: '😘',
  cabeza: '🙃',
  cachetes: '😤',
  'boca-abierta': '😮',
  'ojos-cerrados': '😑',
};

/** Para el botón: lo que hacés. */
export const SENA_LABEL: Record<SenaId, string> = {
  cejas: 'Levantar las cejas',
  guiño: 'Guiñar un ojo',
  'boca-izq': 'Torcer la boca a la izquierda',
  'boca-der': 'Torcer la boca a la derecha',
  labio: 'Morderse el labio',
  beso: 'Tirar un beso',
  cabeza: 'Inclinar la cabeza',
  cachetes: 'Inflar los cachetes',
  'boca-abierta': 'Abrir la boca',
  'ojos-cerrados': 'Cerrar los ojos',
};

/** Corto, para el globo y la ficha del compañero. */
export const SENA_SHORT: Record<SenaId, string> = {
  cejas: 'cejas',
  guiño: 'guiño',
  'boca-izq': 'boca ←',
  'boca-der': 'boca →',
  labio: 'labio',
  beso: 'beso',
  cabeza: 'cabeza',
  cachetes: 'cachetes',
  'boca-abierta': 'boca abierta',
  'ojos-cerrados': 'ojos cerrados',
};
