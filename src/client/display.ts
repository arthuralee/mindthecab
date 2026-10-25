import type { SimulationSnapshot } from '../core/contracts';

/** Chainage stays signed after passing the marker; simulation stopError is a sampled result. */
export function stoppingValues(positionMeters: number, targetPositionMeters: number) {
  const remaining = targetPositionMeters - positionMeters;
  const rounded = Math.abs(remaining) <= 10 ? remaining.toFixed(1) : remaining.toFixed(0);
  const distance = Number(rounded) === 0 ? (Math.abs(remaining) <= 10 ? '0.0' : '0') : rounded;
  return {
    remaining,
    distance,
    near: Math.abs(remaining) <= 10,
    markerPercent: 50 - Math.max(-10, Math.min(10, remaining)) * 5,
    direction: Math.abs(remaining) < .05 ? 'ON TARGET' : remaining > 0 ? 'SHORT OF STOP' : 'OVERRUN',
  };
}

export const stoppingPanel = `<section class="stopping-panel" aria-label="Stopping distance and alignment"><label>DISTANCE TO STOP</label><strong><span id="distance">—</span><small> m</small></strong><b id="error">SHORT OF STOP</b><div id="stop-guide" hidden><div class="stop-scale" aria-hidden="true"><span class="stop-target"></span><span id="stop-marker"></span></div><div class="stop-scale-labels"><span>SHORT +10</span><span>0</span><span>−10 OVERRUN</span></div></div></section>`;

export function updateStoppingPanel(positionMeters: number, targetPositionMeters: number) {
  const values = stoppingValues(positionMeters, targetPositionMeters);
  document.getElementById('distance')!.textContent = values.distance;
  document.getElementById('error')!.textContent = values.direction;
  const guide = document.getElementById('stop-guide')!;
  guide.hidden = !values.near;
  document.getElementById('stop-marker')!.style.left = `${values.markerPercent}%`;
}

export function instrumentValues(s: SimulationSnapshot, destinationPositionMeters: number) {
  const stop = stoppingValues(s.positionMeters, destinationPositionMeters);
  return { speed: (s.speedMps * 3.6).toFixed(1), power: `P${s.powerNotch}`, brake: `B${s.brakeNotch}`, doors: s.doorsOpen ? 'OPEN' : 'CLOSED', distance: stop.distance, error: stop.direction };
}
