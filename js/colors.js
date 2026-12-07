// Distance -> colour. Uses the global `d3`.
import { HEAT_COLORS, HEAT_MAX_KM, HEAT_CURVE } from './config.js';

const ramp = d3.interpolateRgbBasis(HEAT_COLORS);

/** Yellow when far away, dark red when close (0 km = neighbour). */
export const heatColor = km => ramp(1 - Math.pow(Math.min(km, HEAT_MAX_KM) / HEAT_MAX_KM, HEAT_CURVE));
