import type { ImportedTrain } from './train';
export interface TrainFormation {
  lengthMeters: number;
  physicalCarCount: number;
  units: { lengthMeters: number; centerFromFrontMeters: number; axles: [number, number] }[];
  couplerDistancesMeters: number[];
}
/** Extensions override geometry, not the masses declared for the source physics units. */
export function applyExtensionsFormation(train: ImportedTrain, text: string, physicalCarCount: number): ImportedTrain {
  const sections = new Map<string, Record<string, string>>();
  let current: Record<string, string> | undefined;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split(';')[0].trim();
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) { current = {}; sections.set(header[1].toLowerCase(), current); }
    else if (current && line.includes('=')) { const at = line.indexOf('='); current[line.slice(0, at).trim().toLowerCase()] = line.slice(at + 1).trim(); }
  }
  const count = train.car.motorCars + train.car.trailerCars;
  const distances: number[] = [];
  const units: TrainFormation['units'] = [];
  let front = 0;
  for (let index = 0; index < count; index++) {
    const source = sections.get(`car${index}`);
    const length = Number(source?.length ?? train.car.lengthMeters);
    const axles = (source?.axles ?? `${-train.car.axleOffsetMeters},${train.car.axleOffsetMeters}`).split(',').map(Number);
    if (!(length > 0) || axles.length !== 2 || !axles.every(Number.isFinite)) throw new Error(`Extensions: invalid car${index} geometry`);
    units.push({ lengthMeters: length, centerFromFrontMeters: front + length / 2, axles: [axles[0], axles[1]] });
    front += length;
    if (index < count - 1) {
      const limits = (sections.get(`coupler${index}`)?.distances ?? `${train.car.couplerGapMeters},${train.car.couplerGapMeters}`).split(',').map(Number);
      if (limits.length !== 2 || !limits.every(Number.isFinite) || limits[1] < limits[0]) throw new Error(`Extensions: invalid coupler${index}`);
      const distance = (limits[0] + limits[1]) / 2;
      distances.push(distance); front += distance;
    }
  }
  if (!(front > 0) || !Number.isInteger(physicalCarCount) || physicalCarCount <= 0) throw new Error('Extensions: invalid formation extent');
  return { ...train, formation: { lengthMeters: front, physicalCarCount, units, couplerDistancesMeters: distances }, diagnostics: [...train.diagnostics,
    `Source formation has ${physicalCarCount} physical cars represented by ${count} declared physics units; source mass ${train.definition.massKg}kg retained. Extensions length/couplers give ${front.toFixed(2)}m front-to-rear extent.`,
  ] };
}
