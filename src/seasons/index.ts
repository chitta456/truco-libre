import type { Season } from '../pass';
import { T0 } from './t0-beta';

/**
 * Todas las temporadas, en orden. NUNCA borrar una pasada: sus artículos siguen siendo de los que los ganaron (la
 * tienda y el servidor los buscan acá). Para agregar una: PASES.md.
 */
export const SEASONS: readonly Season[] = [T0];
