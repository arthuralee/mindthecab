import type { ImportedTrain } from '../import/train';
export interface StraightAirBrakeState {
  brakeCylinderPressurePa: number;
  mainReservoirPressurePa: number;
  brakePipePressurePa: number;
  equalizingReservoirPressurePa: number;
  auxiliaryReservoirPressurePa: number;
  straightAirPipePressurePa: number;
}
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const rate = (ratio: number, factor: number) => 1.5 * factor * (1.01 - (1 - clamp(ratio, 0, 1)) ** 2);

/** Aggregate driver-unit transfer from OpenBVE ElectromagneticStraightAirBrake.
 * Per-unit pipe propagation and randomized reservoir starts remain approximations. */
export function straightAirBrakeStep(train: ImportedTrain, previous: StraightAirBrakeState, targetPressurePa: number, brakeRatio: number, emergency: boolean, dt: number): StraightAirBrakeState {
  const state = { ...previous };
  const normal = train.brake.brakePipeNormalPressurePa!;
  const equalizingNormal = normal * 1.005;
  const auxiliaryMaximum = normal * .975;
  const coefficient = clamp(200000 / train.brake.emergencyPressurePa - 1, .1, 1);
  if (!(normal > 0) || !(dt > 0)) throw new Error('Straight-air brake requires a positive pipe pressure and timestep');
  if (emergency) state.equalizingReservoirPressurePa -= Math.min(state.equalizingReservoirPressurePa, rate(state.equalizingReservoirPressurePa / equalizingNormal, 250000 * dt));
  {
    const difference = equalizingNormal - state.equalizingReservoirPressurePa;
    const flow = Math.max(0, Math.min(difference, state.mainReservoirPressurePa - state.equalizingReservoirPressurePa, rate(difference / equalizingNormal, 200000 * dt)));
    state.equalizingReservoirPressurePa += .5 * flow;
    state.mainReservoirPressurePa -= .5 * flow * .01 * dt;
  }
  if (state.brakePipePressurePa > state.equalizingReservoirPressurePa + 5000) {
    const difference = state.brakePipePressurePa - state.equalizingReservoirPressurePa;
    state.brakePipePressurePa -= Math.min(difference, (.5 + 1.5 * difference / equalizingNormal) * (emergency ? 5000000 : 1500000) * dt);
  } else if (state.brakePipePressurePa + 5000 < state.equalizingReservoirPressurePa) {
    const difference = state.equalizingReservoirPressurePa - state.brakePipePressurePa;
    let flow = Math.min(difference, normal - state.brakePipePressurePa, (.5 + 1.5 * difference / equalizingNormal) * 10000000 * dt);
    const coefficient = .075 / (train.car.motorCars + train.car.trailerCars);
    let supply = flow * coefficient;
    if (supply > state.mainReservoirPressurePa) { flow *= state.mainReservoirPressurePa / supply; supply = state.mainReservoirPressurePa; }
    state.brakePipePressurePa += .5 * flow;
    state.mainReservoirPressurePa -= .5 * supply;
  }
  if (state.brakePipePressurePa > state.auxiliaryReservoirPressurePa + 5000) {
    let flow = Math.min(state.brakePipePressurePa, state.brakePipePressurePa - state.auxiliaryReservoirPressurePa, auxiliaryMaximum - state.auxiliaryReservoirPressurePa, rate((state.brakePipePressurePa - state.auxiliaryReservoirPressurePa) / auxiliaryMaximum, 400000 * dt));
    let supply = flow / .5;
    const available = auxiliaryMaximum - state.auxiliaryReservoirPressurePa;
    if (supply > available) { flow *= available / supply; supply = available; }
    state.auxiliaryReservoirPressurePa += .5 * flow;
    state.brakePipePressurePa -= .5 * supply;
  }
  const pneumaticEmergency = emergency || state.brakePipePressurePa + 5000 < state.auxiliaryReservoirPressurePa;
  const target = pneumaticEmergency ? train.brake.emergencyPressurePa : targetPressurePa;
  if (state.brakeCylinderPressurePa > target + 5000 || target === 0) {
    const difference = state.brakeCylinderPressurePa - target;
    state.brakeCylinderPressurePa -= Math.min(state.brakeCylinderPressurePa, difference, rate(difference / train.brake.emergencyPressurePa, train.brake.cylinderDownPaPerSecond * dt));
  } else if (state.brakeCylinderPressurePa + 5000 < target) {
    const difference = state.auxiliaryReservoirPressurePa - state.brakeCylinderPressurePa;
    let flow = Math.min(state.auxiliaryReservoirPressurePa, difference, rate(difference / train.brake.emergencyPressurePa, 2 * (pneumaticEmergency ? 1 : .3) * train.brake.cylinderUpPaPerSecond * coefficient * dt));
    let cylinderFlow = flow / coefficient;
    if (cylinderFlow > difference) { flow *= difference / cylinderFlow; cylinderFlow = difference; }
    const room = train.brake.emergencyPressurePa - state.brakeCylinderPressurePa;
    if (cylinderFlow > room) { flow *= room / cylinderFlow; cylinderFlow = room; }
    state.auxiliaryReservoirPressurePa -= .5 * flow;
    state.brakeCylinderPressurePa += .5 * cylinderFlow;
  }
  const pipeTarget = emergency ? 0 : brakeRatio * train.brake.servicePressurePa;
  const pipeDifference = Math.abs(state.straightAirPipePressurePa - pipeTarget);
  if (state.straightAirPipePressurePa > pipeTarget + 5000) state.straightAirPipePressurePa -= Math.min(pipeDifference, rate(pipeDifference / train.brake.emergencyPressurePa, (emergency ? 400000 : 200000) * dt));
  else if (pipeTarget > state.straightAirPipePressurePa + 5000) state.straightAirPipePressurePa += Math.min(pipeDifference, rate(pipeDifference / train.brake.emergencyPressurePa, 300000 * dt));
  for (const key of Object.keys(state) as (keyof StraightAirBrakeState)[]) state[key] = Math.max(0, state[key]);
  return state;
}
