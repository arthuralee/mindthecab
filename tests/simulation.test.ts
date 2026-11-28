import {describe, expect, it} from 'vitest';
import {createFixedStepRunner, FIXED_DT_SECONDS} from '../src/core/simulation';
import type {SimulationState} from '../src/core/contracts';

function runnerFixture() {
  const state: Pick<SimulationState, 'tick' | 'phase' | 'paused'> = {tick: 0, phase: 'driving', paused: false};
  const simulation = {state, step: () => {state.tick++;}};
  return {state, simulation, runner: createFixedStepRunner(simulation)};
}

describe('fixed-step service clock', () => {
  it('accumulates partial frames and clears interpolation on reset', () => {
    const {runner, state} = runnerFixture();
    expect(runner.advance(FIXED_DT_SECONDS / 2)).toBe(0);
    expect(runner.interpolationAlpha).toBeCloseTo(.5);
    expect(runner.advance(FIXED_DT_SECONDS / 2)).toBe(1);
    runner.advance(FIXED_DT_SECONDS / 2);
    runner.reset();
    expect(state.tick).toBe(1);
    expect(runner.interpolationAlpha).toBe(0);
  });

  it('advances bounded work even under repeated long frames', () => {
    const {runner, state} = runnerFixture();
    expect(runner.advance(2)).toBe(6);
    expect(runner.advance(.5)).toBe(6);
    expect(state.tick).toBe(12);
    expect(runner.advance(-1)).toBe(0);
    expect(runner.advance(NaN)).toBe(0);
  });

  it('halts without banking elapsed time when paused or complete', () => {
    const {runner, state} = runnerFixture();
    state.paused = true;
    expect(runner.advance(2)).toBe(0);
    state.paused = false;
    expect(runner.advance(FIXED_DT_SECONDS)).toBe(1);
    state.phase = 'completed';
    expect(runner.advance(2)).toBe(0);
    expect(runner.interpolationAlpha).toBe(0);
  });

  it('stops a frame when the step callback pauses the service', () => {
    const {simulation, state} = runnerFixture();
    const runner = createFixedStepRunner(simulation, tick => {if (tick === 1) state.paused = true;});
    expect(runner.advance(.1)).toBe(1);
    expect(runner.interpolationAlpha).toBe(0);
  });
});
