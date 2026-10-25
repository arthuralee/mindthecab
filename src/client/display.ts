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

export const stoppingPanel = `<section class="stopping-panel" aria-labelledby="station"><h2 id="station"></h2><strong><span id="distance">—</span><small> m</small></strong><div id="stop-guide" aria-hidden="true" hidden><div class="stop-scale"><span class="stop-target"></span><span id="stop-marker"></span></div></div></section>`;

export function updateStoppingPanel(positionMeters: number, targetPositionMeters: number, stationName: string) {
  const values = stoppingValues(positionMeters, targetPositionMeters);
  document.getElementById('station')!.textContent = stationName;
  const distance = document.getElementById('distance')!;
  distance.textContent = values.distance;
  distance.parentElement!.setAttribute('aria-label', `${Math.abs(Number(values.distance))} meters ${values.remaining < -.05 ? 'past the stop' : 'to the stop'}`);
  document.getElementById('stop-guide')!.hidden = !values.near;
  document.getElementById('stop-marker')!.style.top = `${values.markerPercent}%`;
}

export function instrumentValues(s: SimulationSnapshot, destinationPositionMeters: number) {
  const stop = stoppingValues(s.positionMeters, destinationPositionMeters);
  return { speed: (s.speedMps * 3.6).toFixed(1), power: `P${s.powerNotch}`, brake: `B${s.brakeNotch}`, doors: s.doorsOpen ? 'OPEN' : 'CLOSED', distance: stop.distance };
}
