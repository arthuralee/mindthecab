/** Bounded, ordinary-control level-track trials for any normalized train.json. */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { accelerationAt, type ImportedTrain } from '../../src/import/train';
import { createService } from '../../src/core/service';
import type { ImportedStop } from '../../src/content/imported';

export function benchmarkTrain(train: ImportedTrain, targetKmh = 80, maximumSeconds = 600) {
  if (![targetKmh, maximumSeconds].every(n => Number.isFinite(n) && n > 0) || maximumSeconds > 3600)
    throw Error('Use a positive target speed and a duration of at most 3600 seconds');
  const route = { schemaVersion: 1 as const, id: 'level-trial', name: 'Level track trial',
    segments: [{ id: 'flat', lengthMeters: 1_000_000, curvaturePerMeter: 0, gradient: 0 }],
    stations: [], speedLimitMps: targetKmh / 3.6 };
  const origin: ImportedStop = { id: 'start', name: 'Start', positionMeters: 0, arrivalSeconds: 0,
    departureSeconds: 0, dwellSeconds: 0, doorSide: 'left', sourceLine: 0 };
  const stops = [origin, { ...origin, id: 'end', name: 'End', positionMeters: 1_000_000,
    arrivalSeconds: 100_000, departureSeconds: 100_000 }];
  const limit = Math.ceil(maximumSeconds * 60);
  const finite = (sim: ReturnType<typeof createService>) => {
    if (![sim.state.speedMps, sim.state.positionMeters, sim.state.accelerationMps2].every(Number.isFinite))
      throw Error('Nonfinite train trial');
  };
  const released = () => {
    const sim = createService(route, train, { startPositionMeters: 0, stops });
    sim.dispatch({ type: 'toggleDoors' });
    sim.dispatch({ type: 'setBrake', notch: 0 });
    for (let tick = 0; tick < limit; tick++) {
      sim.step(); finite(sim);
      if (!sim.state.doorsOpen && sim.state.brakeCylinderPressurePa <= 1) return sim;
    }
    throw Error('Train did not release doors/brakes within trial duration');
  };
  const acceleration = Array.from({ length: train.definition.maxPowerNotch }, (_, i) => {
    const sim = released(), notch = i + 1, start = sim.state.timeSeconds;
    sim.dispatch({ type: 'setPower', notch });
    const milestones: { kmh: number; seconds: number; distanceMeters: number }[] = [];
    const speeds = [...new Set([20, 40, 60, targetKmh].filter(n => n <= targetKmh))].sort((a, b) => a - b);
    let peak = 0;
    for (let tick = 0; tick < limit && sim.state.speedMps < targetKmh / 3.6; tick++) {
      sim.step(); finite(sim); peak = Math.max(peak, sim.state.accelerationMps2);
      for (const kmh of speeds) if (sim.state.speedMps >= kmh / 3.6 && !milestones.some(m => m.kmh === kmh))
        milestones.push({ kmh, seconds: sim.state.timeSeconds - start, distanceMeters: sim.state.positionMeters });
    }
    return { notch, reachedTarget: sim.state.speedMps >= targetKmh / 3.6, peakAccelerationMps2: peak, milestones };
  });
  // Each brake trial reaches entry speed through the same normal commands.
  const braking = Array.from({ length: train.definition.maxBrakeNotch + 1 }, (_, i) => {
    const sim = released(), brake = i === train.definition.maxBrakeNotch ? 'emergency' as const : i + 1;
    sim.dispatch({ type: 'setPower', notch: train.definition.maxPowerNotch });
    for (let tick = 0; tick < limit && sim.state.speedMps < targetKmh / 3.6; tick++) { sim.step(); finite(sim); }
    if (sim.state.speedMps < targetKmh / 3.6) return { brake, reachedEntrySpeed: false, stopped: false };
    sim.dispatch({ type: 'setPower', notch: 0 });
    for (let tick = 0; tick < 60; tick++) { sim.step(); finite(sim); }
    const start = { ...sim.state };
    if (brake === 'emergency') sim.dispatch({ type: 'emergency', active: true });
    else sim.dispatch({ type: 'setBrake', notch: brake });
    let peak = 0;
    for (let tick = 0; tick < limit && sim.state.speedMps > 0; tick++) {
      sim.step(); finite(sim); peak = Math.max(peak, -sim.state.accelerationMps2);
    }
    return { brake, reachedEntrySpeed: true, stopped: sim.state.speedMps === 0,
      entrySpeedKmh: start.speedMps * 3.6, seconds: sim.state.timeSeconds - start.timeSeconds,
      distanceMeters: sim.state.positionMeters - start.positionMeters, peakDecelerationMps2: peak };
  });
  return { trainId: train.definition.id, targetKmh, maximumSeconds,
    conditions: 'Level track; ordinary commands, source handle delays/jerk retained. Brake command after one second coasting. Bounded failures are reported, never treated as successful trials.',
    accelerationTable: [0, 20, 40, 60, 80, 90, 130].map(speedKmh => ({ speedKmh,
      notchesMps2: train.accelerationCurves.map(c => accelerationAt(c, speedKmh / 3.6)) })),
    acceleration, braking };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [file, target = '80', output] = process.argv.slice(2);
  if (!file || file === '--help') {
    console.log('Usage: node --import tsx tools/content/benchmark-train.ts <train.json> [target-kmh] [new-report.json]');
    if (!file) process.exitCode = 1;
  } else {
    const bytes = readFileSync(file), report = { input: path.resolve(file),
      sha256: createHash('sha256').update(bytes).digest('hex'), ...benchmarkTrain(JSON.parse(bytes.toString()), Number(target)) };
    const result = JSON.stringify(report, null, 2) + '\n';
    if (output) writeFileSync(output, result, { flag: 'wx' });
    console.log(result);
  }
}
