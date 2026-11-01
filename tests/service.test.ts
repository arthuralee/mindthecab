import { describe, expect, it } from "vitest";
import type { RouteDefinition } from "../src/core/contracts";
import type { ImportedStop } from "../src/content/imported";
import {
  createService,
  pressureRate,
  type ServiceConfiguration,
} from "../src/core/service";
import { parseTrainDat } from "../src/import/train";
import { createFixedStepRunner } from "../src/core/simulation";
import { serviceDrivingCommands } from "../src/core/serviceReplay";
import { a246Characteristics } from "./fixtures/a246-characteristics";
const train = parseTrainDat(a246Characteristics);
const stops: ImportedStop[] = [
  {
    id: "origin",
    name: "Origin",
    positionMeters: 445,
    arrivalSeconds: 0,
    departureSeconds: 15,
    dwellSeconds: 15,
    doorSide: "left",
    sourceLine: 1,
  },
  {
    id: "central",
    name: "Central",
    positionMeters: 1420,
    arrivalSeconds: 105,
    departureSeconds: 125,
    dwellSeconds: 20,
    doorSide: "left",
    sourceLine: 2,
  },
  {
    id: "admiralty",
    name: "Admiralty",
    positionMeters: 2270,
    arrivalSeconds: 215,
    departureSeconds: 235,
    dwellSeconds: 20,
    doorSide: "right",
    sourceLine: 3,
  },
];
const route: RouteDefinition = {
  schemaVersion: 1,
  id: "test",
  name: "test",
  speedLimitMps: 30,
  segments: [
    { id: "flat", lengthMeters: 2500, curvaturePerMeter: 0, gradient: 0 },
  ],
  stations: stops.map((s) => ({
    id: s.id,
    name: s.name,
    stopPositionMeters: s.positionMeters,
    platformSide: s.doorSide === "right" ? "right" : "left",
    dwellSeconds: s.dwellSeconds,
  })),
};
const config: ServiceConfiguration = { startPositionMeters: 445, stops };
function step(sim: ReturnType<typeof createService>, ticks: number) {
  for (let i = 0; i < ticks; i++) sim.step();
}
function rolling(extra: Partial<ServiceConfiguration> = {}) {
  return createService(route, train, {
    ...config,
    initialSpeedMps: 10,
    ...extra,
  });
}

describe("A246 source-derived aggregate dynamics", () => {
  it('prevents crossing an authored buffer even when a single frame would travel past it',()=>{
    const sim=rolling({bufferStops:[{positionMeters:445.05,sourceLine:7}]});
    sim.step();expect(sim.state.positionMeters).toBe(445.05);expect(sim.state.speedMps).toBe(0);
    expect(sim.state.emergencyBrake).toBe(true);expect(sim.state.bufferCollision?.impactSpeedMps).toBeGreaterThan(9);
    expect(sim.drainEvents().some(e=>e.type==='intervention'&&e.message==='Source buffer stop collision')).toBe(true);
    step(sim,120);expect(sim.state.positionMeters).toBe(445.05);
    sim.reset();expect(sim.state.bufferCollision).toBeUndefined();
  });
  it('applies player destination changes, preserves disabled codes and restores the code on station navigation',()=>{
    const event=(id:string,positionMeters:number,forwardCode:number,appliesTo:'ai'|'all'|'player'='all')=>({id,positionMeters,forwardCode,backwardCode:-1,appliesTo,triggerOnce:true,sourceLine:1});
    const sim=rolling({destinationEvents:[event('before',400,2),event('next',445.05,5,'player'),event('ai',445.08,9,'ai'),event('disabled',445.09,-1),event('later',1000,7)]});
    expect(sim.state.destinationCode).toBe(2);sim.step();expect(sim.state.destinationCode).toBe(5);
    sim.jumpToStop('central');expect(sim.state.destinationCode).toBe(7);sim.reset();expect(sim.state.destinationCode).toBe(2);
    expect(()=>rolling({bufferStops:[{positionMeters:NaN,sourceLine:1}]})).toThrow('Invalid normalized');
  });
  it('indexes per-notch handle delays by the actual notch and extends the final source value',()=>{
    const perNotch=structuredClone(train);perNotch.notchDelays={powerUp:[.5,.1],powerDown:[.7,.2],brakeUp:[.3,.05]};
    const sim=createService(route,perNotch,{...config,initialSpeedMps:10});
    sim.dispatch({type:'setPower',notch:1});step(sim,29);expect(sim.state.actualPowerNotch).toBe(0);
    step(sim,5);expect(sim.state.actualPowerNotch).toBe(1);
    sim.dispatch({type:'setPower',notch:2});step(sim,5);expect(sim.state.actualPowerNotch).toBe(1);
    step(sim,4);expect(sim.state.actualPowerNotch).toBe(2);
    sim.dispatch({type:'setPower',notch:3});step(sim,9);expect(sim.state.actualPowerNotch).toBe(3);
    sim.dispatch({type:'setPower',notch:0});step(sim,11);expect(sim.state.actualPowerNotch).toBe(3);
    step(sim,4);expect(sim.state.actualPowerNotch).toBe(0);
    sim.dispatch({type:'setBrake',notch:1});step(sim,17);expect(sim.state.actualBrakeNotch).toBe(0);
    step(sim,4);expect(sim.state.actualBrakeNotch).toBe(1);
    sim.dispatch({type:'setBrake',notch:2});step(sim,5);expect(sim.state.actualBrakeNotch).toBe(2);
  });
  it("uses independently expected coasting resistance", () => {
    const sim = rolling();
    const frontal = 0.65 * 2.6 * 3.6 + 7 * 0.2 * 2.6 * 3.6;
    const expected =
      -9.80665 * 0.0025 - (0.5 * 1.225 * 1.1 * frontal * 100) / 120000;
    sim.step();
    expect(sim.state.accelerationMps2).toBeCloseTo(expected, 10);
  });
  it("retains notch delays, jerk, source electric brakes and emergency pressure", () => {
    const sim = rolling();
    sim.dispatch({ type: "setPower", notch: 3 });
    step(sim, 5);
    expect(sim.state.actualPowerNotch).toBe(0);
    step(sim, 2);
    expect(sim.state.actualPowerNotch).toBe(1);
    expect(sim.state.motorAccelerationMps2).toBeCloseTo(10 / 60, 12);
    step(sim, 120);
    expect(sim.state.actualPowerNotch).toBe(3);
    sim.dispatch({ type: "setBrake", notch: 3 });
    expect(sim.state.powerNotch).toBe(0);
    step(sim, 29);
    expect(sim.state.actualBrakeNotch).toBe(0);
    step(sim, 100);
    expect(sim.state.motorAccelerationMps2).toBeLessThan(0);
    expect(sim.state.brakeCylinderPressurePa).toBeLessThan(5000);
    sim.dispatch({ type: "emergency", active: true });
    step(sim, 600);
    expect(sim.state.speedMps).toBe(0);
    expect(sim.state.brakeCylinderPressurePa).toBeGreaterThan(330000);
    const position = sim.state.positionMeters;
    step(sim, 300);
    expect(sim.state.positionMeters).toBe(position);
  });
  it("matches the pinned pressure-rate formula independently", () => {
    expect(pressureRate(0.5, 100)).toBeCloseTo(114, 12);
    expect(pressureRate(2, 100)).toBeCloseTo(151.5, 12);
    expect(pressureRate(-1, 100)).toBeCloseTo(1.5, 12);
  });
});

describe("authored operations and event boundaries", () => {
  it("preserves boarding progress when an early door-close attempt is rejected, then permits manual departure", () => {
    const downhill = {
      ...route,
      segments: [{ ...route.segments[0]!, gradient: -0.05 }],
    };
    const sim = createService(downhill, train, config);
    step(sim, 300);
    expect(sim.state.dwellSeconds).toBeCloseTo(5, 9);
    sim.dispatch({ type: "toggleDoors" });
    expect(sim.state.doorsOpen).toBe(true);
    expect(sim.state.dwellSeconds).toBeCloseTo(5, 9);
    const events = sim.drainEvents();
    expect(
      events.filter((event) => event.type === "earlyDeparture")[0]!.message,
    ).toMatch(/Keep doors open/);
    expect(events.some((event) => event.type === "doorsClosed")).toBe(false);
    sim.dispatch({ type: "setBrake", notch: 0 });
    sim.dispatch({ type: "setPower", notch: 3 });
    step(sim, 600);
    expect(sim.state.positionMeters).toBe(445);
    expect(sim.state.powerNotch).toBe(0);
    expect(sim.state.dwellSeconds).toBeCloseTo(15, 9);
    sim.dispatch({ type: "toggleDoors" });
    expect(sim.state.doorsOpen).toBe(false);
    sim.dispatch({ type: "setPower", notch: 3 });
    step(sim, 120);
    expect(sim.state.positionMeters).toBeGreaterThan(445);
  });
  it.each([0, -0.05])("accepts throttle and advances before scheduled departure on gradient %s", (gradient) => {
    const gradedRoute = {
      ...route,
      segments: [{ ...route.segments[0]!, gradient }],
    };
    const delayed = {
      ...config,
      stops: [{ ...stops[0]!, departureSeconds: 30 }, ...stops.slice(1)],
    };
    const sim = createService(gradedRoute, train, delayed);
    step(sim, 900);
    sim.dispatch({ type: "toggleDoors" });
    sim.dispatch({ type: "setBrake", notch: 0 });
    sim.dispatch({ type: "setPower", notch: 3 });
    expect(sim.state.powerNotch).toBe(3);
    step(sim, 120);
    expect(sim.state.doorsOpen).toBe(false);
    expect(sim.state.positionMeters).toBeGreaterThan(445);
    expect(sim.state.timeSeconds).toBeLessThan(30);
    expect(sim.state.phase).toBe('driving');
    expect(sim.state.nextStop?.id).toBe('central');
    expect(sim.state.completedStopIds).toEqual(['origin']);
    expect(sim.drainEvents().some(event => event.type === 'earlyDeparture')).toBe(false);
  });
  it('allows an early train to coast away after boarding with brakes released', () => {
    const downhill = { ...route, segments: [{ ...route.segments[0]!, gradient: -0.05 }] };
    const sim = createService(downhill, train, { ...config,
      stops: [{ ...stops[0]!, departureSeconds: 120 }, ...stops.slice(1)] });
    step(sim, 900);
    sim.dispatch({ type: 'toggleDoors' });
    sim.dispatch({ type: 'setBrake', notch: 0 });
    step(sim, 300);
    expect(sim.state.powerNotch).toBe(0);
    expect(sim.state.speedMps).toBeGreaterThan(0);
    expect(sim.state.nextStop?.id).toBe('central');
    expect(sim.state.timeSeconds).toBeLessThan(120);
  });
  it('plays an early departure cue once when doors close before its scheduled cue time', () => {
    const sim = createService(route, train, { ...config, stops: [
      { ...stops[0]!, departureSeconds: 120, departureAssetId: 'origin-cue', departureSoundDurationSeconds: 6 },
      ...stops.slice(1),
    ] });
    step(sim, 900);
    expect(sim.drainEvents().some(event => event.type === 'departureCue')).toBe(false);
    sim.dispatch({ type: 'toggleDoors' });
    sim.dispatch({ type: 'setPower', notch: 3 });
    step(sim, 180);
    expect(sim.drainEvents().filter(event => event.type === 'departureCue').map(event => event.assetId)).toEqual(['origin-cue']);
    expect(sim.state.nextStop?.id).toBe('central');
    step(sim, 60);
    expect(sim.drainEvents().some(event => event.type === 'departureCue')).toBe(false);
  });
  it('completes an early terminal arrival after boarding without waiting for the timetable', () => {
    const sim = rolling({ startPositionMeters: stops[2]!.positionMeters, initialSpeedMps: 0,
      stops: [stops[0]!, stops[2]!] });
    sim.step();
    expect(sim.state.scheduleErrorSeconds).toBeLessThan(0);
    sim.dispatch({ type: 'toggleDoors' });
    step(sim, 1200);
    expect(sim.state.phase).toBe('completed');
    expect(sim.state.completedStopIds).toContain('admiralty');
    expect(sim.state.timeSeconds).toBeLessThan(stops[2]!.departureSeconds);
    expect(sim.drainEvents().filter(event => event.type === 'completed')).toHaveLength(1);
  });
  it("emits immediate handle release separately from native pressure-exhaust sounds", () => {
    const sim = createService(route, train, config);
    step(sim, 900);
    sim.dispatch({ type: "toggleDoors" });
    sim.drainEvents();
    sim.dispatch({ type: "setBrake", notch: 2 });
    expect(sim.drainEvents().map((event) => [event.type, event.sound])).toEqual(
      [["brakeRelease", "brake"]],
    );
    sim.dispatch({ type: "setBrake", notch: 2 });
    expect(sim.drainEvents()).toEqual([]);
    sim.step();
    expect(sim.state.brakeCylinderPressurePa).toBeGreaterThan(300000);
    expect(sim.drainEvents().map((event) => [event.type, event.sound])).toEqual(
      [["brakeRelease", "air"]],
    );
    step(sim, 600);
    expect(
      sim.drainEvents().filter((event) => event.type === "brakeRelease"),
    ).toEqual([]);
    sim.dispatch({ type: "setBrake", notch: 1 });
    sim.step();
    expect(sim.drainEvents().map((event) => event.sound)).toEqual([
      "brake",
      "air",
    ]);
    step(sim, 600);
    expect(
      sim.drainEvents().filter((event) => event.type === "brakeRelease"),
    ).toEqual([]);
    sim.dispatch({ type: "setBrake", notch: 0 });
    expect(sim.drainEvents().map((event) => event.sound)).toEqual(["brake"]);
    const sounds = [];
    for (let tick = 0; tick < 180; tick++) {
      sim.step();
      for (const event of sim.drainEvents())
        if (event.type === "brakeRelease") {
          sounds.push(event.sound);
          if (event.sound === "airZero")
            expect(sim.state.brakeCylinderPressurePa).toBeGreaterThan(5000);
        }
    }
    expect(sounds.filter((sound) => sound === "airZero")).toHaveLength(1);
    step(sim, 600);
    expect(
      sim.drainEvents().filter((event) => event.type === "brakeRelease"),
    ).toEqual([]);
    sim.reset();
    expect(sim.drainEvents()).toEqual([]);
    step(sim, 900);
    sim.dispatch({ type: "toggleDoors" });
    sim.dispatch({ type: "setBrake", notch: 2 });
    sim.step();
    expect(
      sim
        .drainEvents()
        .filter((event) => event.type === "brakeRelease")
        .map((event) => event.sound),
    ).toEqual(["brake", "air"]);
  });
  it("preserves the native high-pressure exhaust identity even when the selected train lacks that sample", () => {
    const sim = rolling({ initialSpeedMps: 0 });
    sim.dispatch({ type: "setBrake", notch: 3 });
    sim.dispatch({ type: "emergency", active: true });
    step(sim, 120);
    expect(sim.state.brakeCylinderPressurePa).toBeGreaterThan(345000);
    sim.drainEvents();
    sim.dispatch({ type: "emergency", active: false });
    sim.step();
    expect(
      sim
        .drainEvents()
        .filter((event) => event.type === "brakeRelease")
        .map((event) => event.sound),
    ).toEqual(["airHigh"]);
    expect(train.sounds.airHigh).toBeUndefined();
  });
  it("keeps source service free from invented overspeed supervision unless enabled", () => {
    const sim = rolling({ initialSpeedMps: 40 });
    sim.step();
    expect(sim.state.safetyStatus).toBe("normal");
    expect(sim.state.emergencyBrake).toBe(false);
    const training = rolling({
      initialSpeedMps: 40,
      trainingOverspeedProtection: true,
    });
    training.step();
    expect(training.state.safetyStatus).toBe("intervention");
  });
  it("crosses multiple announcements in one tick once and resets event queues", () => {
    const sim = rolling({
      initialSpeedMps: 30,
      announcements: [
        { id: "a", positionMeters: 445.1, assetId: "voice1", sourceLine: 1 },
        { id: "b", positionMeters: 445.2, assetId: "voice2", sourceLine: 2 },
      ],
    });
    sim.step();
    expect(
      sim
        .drainEvents()
        .filter((e) => e.type === "announcement")
        .map((e) => e.assetId),
    ).toEqual(["voice1", "voice2"]);
    step(sim, 60);
    expect(sim.drainEvents()).toEqual([]);
    sim.dispatch({ type: "horn" });
    sim.reset();
    expect(sim.drainEvents()).toEqual([]);
    expect(sim.state.tick).toBe(0);
    expect(sim.state.completedStopIds).toEqual([]);
  });
  it("uses rear clearance and releases signal warning when scripted traffic clears", () => {
    const fixture = {
      id: "training",
      positionMeters: 700,
      protectedSectionStartMeters: 500,
      protectedSectionEndMeters: 510,
      releaseSeconds: 2,
    };
    const sim = rolling({
      trainingSignal: fixture,
      initialSpeedMps: 1,
      startPositionMeters: 600,
    });
    sim.step();
    expect(sim.state.signalAspect).toBe("stop");
    expect(sim.state.safetyStatus).toBe("signal-warning");
    expect(sim.state.occupiedSectionIds).toEqual(["training"]);
    step(sim, 120);
    expect(sim.state.signalAspect).toBe("clear");
    expect(sim.state.safetyStatus).toBe("normal");
    expect(sim.state.occupiedSectionIds).toEqual(["training"]);
    const near = rolling({
      trainingSignal: { ...fixture, releaseSeconds: 0 },
      initialSpeedMps: 10,
      startPositionMeters: 655.6,
    });
    near.step();
    expect(near.state.occupiedSectionIds).toEqual(["training"]);
    step(near, 4);
    expect(near.state.positionMeters - 146.1).toBeGreaterThan(510);
    expect(near.state.occupiedSectionIds).toEqual([]);
    expect(
      near.drainEvents().filter((e) => e.type === "sectionCleared"),
    ).toHaveLength(1);
  });
  it("intervenes for an authored stop signal and only acknowledges at rest", () => {
    const sim = rolling({
      signalEnforcement: true,
      startPositionMeters: 565,
      initialSpeedMps: 15,
      trainingSignal: {
        id: "training",
        positionMeters: 700,
        protectedSectionStartMeters: 700,
        protectedSectionEndMeters: 800,
        releaseSeconds: 60,
      },
    });
    sim.step();
    expect(sim.state.emergencyBrake).toBe(true);
    sim.dispatch({ type: "acknowledge" });
    expect(sim.state.emergencyBrake).toBe(true);
    step(sim, 1500);
    expect(sim.state.speedMps).toBe(0);
    expect(sim.state.positionMeters).toBeLessThan(700);
    sim.dispatch({ type: "acknowledge" });
    expect(sim.state.emergencyBrake).toBe(false);
  });
  it("tick-addressed horn and motion are rendering-schedule invariant", () => {
    const results = [30, 60, 144].map((fps) => {
      const sim = rolling(),
        runner = createFixedStepRunner(sim, (tick) => {
          if (tick === 60) sim.dispatch({ type: "horn" });
          if (tick === 120) sim.dispatch({ type: "setPower", notch: 2 });
          if (tick === 480) sim.dispatch({ type: "setBrake", notch: 2 });
        });
      for (let frame = 0; frame < fps * 10; frame++) runner.advance(1 / fps);
      return { state: sim.state, events: sim.drainEvents() };
    });
    expect(results[0]).toEqual(results[1]);
    expect(results[1]).toEqual(results[2]);
    expect(results[0]!.state.tick).toBe(600);
    expect(results[0]!.events.filter((e) => e.type === "horn")).toHaveLength(1);
  });
});


describe('stop overshoots', () => {
  it.each([-5, 0, 5.01, 9.99, 10])('accepts a stationary stop at marker offset %s meters with normal dwell and arrival audio', offset => {
    const sim = rolling({startPositionMeters:1420 + offset, initialSpeedMps:0,
      stops:stops.map(stop=>({...stop, arrivalAssetId:`arrival-${stop.id}`}))});
    sim.step();
    expect(sim.state).toMatchObject({phase:'arrived', currentStopIndex:1, missedStopIds:[]});
    expect(sim.state.stopErrorMeters).toBeCloseTo(offset, 9);
    expect(sim.drainEvents().filter(event=>event.type==='stationArrived'||event.type==='arrivalCue')
      .map(event=>[event.type,event.stationId])).toEqual([['stationArrived','central'],['arrivalCue','central']]);
    sim.dispatch({type:'toggleDoors'});
    expect(sim.state.doorsOpen).toBe(true);
    step(sim,20*60);
    expect(sim.state.dwellSeconds).toBeCloseTo(20);
    sim.dispatch({type:'toggleDoors'});
    expect(sim.state.doorsOpen).toBe(false);
    // An accepted overshoot allows early departure after boarding.
    sim.dispatch({type:'setPower',notch:3});
    expect(sim.state.powerNotch).toBe(3);
    step(sim,180);
    expect(sim.state.nextStop?.id).toBe('admiralty');
    expect(sim.state.timeSeconds).toBeLessThan(stops[1]!.departureSeconds);
    expect(sim.drainEvents().filter(event=>event.type==='arrivalCue')).toEqual([]);
  });

  it('keeps the existing five-meter allowance before the marker', () => {
    const sim=rolling({startPositionMeters:1414.99, initialSpeedMps:0});
    sim.step();
    expect(sim.state.phase).toBe('driving');
    expect(sim.state.nextStop?.id).toBe('central');
    sim.dispatch({type:'toggleDoors'});
    expect(sim.state.doorsOpen).toBe(false);
  });

  it.each([0, 10])('advances immediately past ten meters at speed %s without serving or announcing the missed stop', initialSpeedMps => {
    const sim=rolling({startPositionMeters:1430.01,initialSpeedMps,
      stops:stops.map(stop=>({...stop,arrivalAssetId:`arrival-${stop.id}`,departureAssetId:`departure-${stop.id}`}))});
    sim.step();
    expect(sim.state).toMatchObject({phase:'driving',paused:false,currentStopIndex:2,
      missedStopIds:['central'],completedStopIds:[],dwellSeconds:0,scheduleErrorSeconds:null,doorSide:'none'});
    expect(sim.state.nextStop?.id).toBe('admiralty');
    expect(sim.drainEvents().map(event=>[event.type,event.stationId])).toEqual([['stationMissed','central']]);
    sim.step();
    expect(sim.drainEvents()).toEqual([]);
    if (initialSpeedMps === 0) {
      sim.dispatch({type:'toggleDoors'});
      expect(sim.state.doorsOpen).toBe(false);
      sim.dispatch({type:'setPower',notch:3});
      step(sim,120);
      expect(sim.state.speedMps).toBeGreaterThan(0);
    }
    sim.reset();
    expect(sim.state.missedStopIds).toEqual([]);
  });

  it('switches targets on the tick that a moving train crosses the boundary', () => {
    const sim=rolling({startPositionMeters:1430,initialSpeedMps:1});
    expect(sim.state.nextStop?.id).toBe('central');
    sim.step();
    expect(sim.state.positionMeters).toBeGreaterThan(1430);
    expect(sim.state.nextStop?.id).toBe('admiralty');
    expect(sim.state.speedMps).toBeGreaterThan(0);
  });

  it('can serve the next station after a miss and never credits the missed stop', () => {
    const sim=rolling({startPositionMeters:1430.01});
    sim.step(); sim.drainEvents();
    const configuration={...config};
    for(let tick=0;tick<30000 && sim.state.phase!=='completed';tick++) {
      for(const command of serviceDrivingCommands(sim.state,train,configuration))sim.dispatch(command);
      sim.step();
    }
    expect(sim.state.phase).toBe('completed');
    expect(sim.state.completedStopIds).toEqual(['admiralty']);
    expect(sim.state.missedStopIds).toEqual(['central']);
    expect(sim.drainEvents().filter(event=>event.type==='stationArrived').map(event=>event.stationId)).toEqual(['admiralty']);
  });

  it('ends once when the final stop is missed, including multiple passed markers', () => {
    const sim=rolling({startPositionMeters:2280.01});
    sim.step();
    expect(sim.state).toMatchObject({phase:'completed',nextStop:null,completedStopIds:[],missedStopIds:['central','admiralty']});
    expect(sim.drainEvents().map(event=>[event.type,event.stationId])).toEqual([
      ['stationMissed','central'],['stationMissed','admiralty'],['completed',undefined],
    ]);
    const ended=sim.state;
    step(sim,60);
    expect(sim.state).toEqual(ended);
    expect(sim.drainEvents()).toEqual([]);
  });

  it('releases a missed station departure hold while retaining upcoming station holds', () => {
    const sim=rolling({startPositionMeters:1430.01,routeSignals:[
      {id:'central-exit',positionMeters:1440,clearAspect:4,departureStopId:'central'},
      {id:'terminal-exit',positionMeters:2290,clearAspect:4,departureStopId:'admiralty'},
    ]});
    sim.step();
    expect(sim.state.routeSignals!.map(signal=>signal.aspect)).toEqual(['clear','stop']);
    step(sim,120);
    expect(sim.state.safetyStatus).toBe('normal');
    sim.jumpToStop('central');
    expect(sim.state.missedStopIds).toEqual([]);
    expect(sim.state.routeSignals!.map(signal=>signal.aspect)).toEqual(['stop','stop']);
  });
});

describe('source station departure sections',()=>{
 it('keeps an upcoming skipped stop exit restrictive and trips a train crossing it',()=>{
  const sim=rolling({signalEnforcement:true,startPositionMeters:1419,initialSpeedMps:10,routeSignals:[{id:'exit',positionMeters:1421,clearAspect:4,departureStopId:'central'}]});
  expect(sim.state.routeSignals![0].aspect).toBe('stop');
  step(sim,30);expect(sim.state.routeSignals![0].aspect).toBe('stop');expect(sim.state.safetyStatus).toBe('intervention');
 });
 it('releases an early departure while keeping later exits held',()=>{
  const sim=createService(route,train,{...config,stops:[{...stops[0]!,departureSeconds:120},...stops.slice(1)],routeSignals:[{id:'origin-exit',positionMeters:446,clearAspect:4,departureStopId:'origin'},{id:'central-exit',positionMeters:1440,clearAspect:4,departureStopId:'central'}]});
  expect(sim.state.routeSignals!.map(item=>item.aspect)).toEqual(['stop','stop']);
  step(sim,900);sim.dispatch({type:'toggleDoors'});sim.dispatch({type:'setBrake',notch:0});sim.dispatch({type:'setPower',notch:3});step(sim,180);
  expect(sim.state.completedStopIds).toContain('origin');expect(sim.state.routeSignals!.map(item=>item.aspect)).toEqual(['clear','stop']);
  expect(sim.state.timeSeconds).toBeLessThan(120);
  expect(sim.state.positionMeters).toBeGreaterThan(446);
  expect(sim.state.emergencyBrake).toBe(false);
  expect(sim.state.safetyStatus).toBe('normal');
 });
});

describe('player signal enforcement', () => {
  const sourceSignal = {id:'timer',positionMeters:446,clearAspect:4,approachTimer:{distanceMeters:55,secondsToClear:60}};
  const trainingSignal = {id:'training',positionMeters:446,protectedSectionStartMeters:446,protectedSectionEndMeters:500,releaseSeconds:60};

  it.each([undefined, false, true])('gates source signal braking with preference %s', signalEnforcement => {
    const sim = rolling({signalEnforcement, routeSignals:[sourceSignal]});
    expect(sim.state.routeSignals![0].aspect).toBe('stop');
    step(sim, 10);
    expect(sim.state.positionMeters).toBeGreaterThan(446);
    expect(sim.state.emergencyBrake).toBe(signalEnforcement === true);
    expect(sim.drainEvents().filter(event => event.type === 'intervention')).toHaveLength(signalEnforcement ? 1 : 0);
  });

  it.each([false, true])('gates training braking envelopes and crossings with preference %s', signalEnforcement => {
    const sim = rolling({signalEnforcement, trainingSignal});
    sim.step();
    expect(sim.state.signalAspect).toBe('stop');
    expect(sim.state.emergencyBrake).toBe(signalEnforcement);
    if (!signalEnforcement) {
      expect(sim.state.safetyStatus).toBe('signal-warning');
      step(sim, 10);
      expect(sim.state.positionMeters).toBeGreaterThan(446);
      expect(sim.state.emergencyBrake).toBe(false);
      expect(sim.drainEvents().some(event => event.type === 'intervention')).toBe(false);
    }
  });

  it('applies changes during a session and retains the choice through resets and station jumps', () => {
    const sim = rolling({routeSignals:[sourceSignal]});
    sim.setSignalEnforcement(true);
    step(sim, 10);
    expect(sim.state.emergencyBrake).toBe(true);
    sim.reset();
    step(sim, 10);
    expect(sim.state.emergencyBrake).toBe(true);
    sim.setSignalEnforcement(false);
    // Changing the preference does not release an emergency already in progress.
    expect(sim.state.emergencyBrake).toBe(true);
    sim.reset();
    step(sim, 10);
    expect(sim.state.emergencyBrake).toBe(false);
    sim.jumpToStop('origin');
    sim.dispatch({type:'resume'});
    step(sim, 900);
    sim.dispatch({type:'toggleDoors'});
    sim.dispatch({type:'setPower',notch:3});
    step(sim, 120);
    expect(sim.state.positionMeters).toBeGreaterThan(446);
    expect(sim.state.emergencyBrake).toBe(false);
  });

  it('keeps driver emergency braking available when enforcement is off', () => {
    const sim = rolling();
    sim.dispatch({type:'emergency',active:true});
    sim.setSignalEnforcement(false);
    sim.step();
    expect(sim.state.emergencyBrake).toBe(true);
    expect(sim.state.brakeCylinderPressurePa).toBeGreaterThan(0);
  });
});

describe('station jumping', () => {
  it('arrives on schedule, stopped with doors open and previous stops served', () => {
    const sim = rolling({speedLimits:[{positionMeters:900,speedMps:12}]});
    sim.dispatch({type:'setPower',notch:3}); step(sim,60);
    sim.dispatch({type:'emergency',active:true});
    sim.jumpToStop('central');
    expect(sim.state).toMatchObject({positionMeters:1420,timeSeconds:105,speedMps:0,accelerationMps2:0,
      phase:'arrived',paused:true,currentStopIndex:1,completedStopIds:['origin'],doorsOpen:true,
      dwellSeconds:0,stopErrorMeters:0,scheduleErrorSeconds:0,doorSide:'left',speedLimitMps:12,
      powerNotch:0,actualPowerNotch:0,brakeNotch:train.definition.maxBrakeNotch,
      actualBrakeNotch:train.definition.maxBrakeNotch,emergencyBrake:false,safetyStatus:'normal'});
    expect(sim.state.nextStop?.id).toBe('central');
    expect(sim.drainEvents().map(event=>[event.type,event.stationId])).toEqual([['stationArrived','central']]);
    step(sim,60); expect(sim.state.timeSeconds).toBe(105); expect(sim.state.dwellSeconds).toBe(0);
  });

  it('retains boarding and door interlocks then advances to the following station', () => {
    const sim=createService(route,train,{...config,routeSignals:[
      {id:'origin-exit',positionMeters:460,clearAspect:4,departureStopId:'origin'},
      {id:'central-exit',positionMeters:1440,clearAspect:4,departureStopId:'central'},
    ]});
    sim.jumpToStop('central');
    expect(sim.state.routeSignals!.map(signal=>signal.aspect)).toEqual(['clear','stop']);
    sim.dispatch({type:'resume'});
    sim.dispatch({type:'toggleDoors'}); expect(sim.state.doorsOpen).toBe(true);
    sim.dispatch({type:'setPower',notch:3}); expect(sim.state.powerNotch).toBe(0);
    step(sim,20*60);
    sim.dispatch({type:'toggleDoors'}); expect(sim.state.doorsOpen).toBe(false);
    sim.dispatch({type:'setPower',notch:3}); step(sim,180);
    expect(sim.state.phase).toBe('driving');
    expect(sim.state.nextStop?.id).toBe('admiralty');
    expect(sim.state.completedStopIds).toEqual(['origin','central']);
    expect(sim.state.routeSignals!.map(signal=>signal.aspect)).toEqual(['clear','clear']);
  });

  it('clears old audio events and plays only the selected arrival cue once', () => {
    const sim=createService(route,train,{...config,stops:stops.map(stop=>({...stop,arrivalAssetId:`arrival-${stop.id}`})),
      announcements:[{id:'past',assetId:'past.wav',positionMeters:500,sourceLine:1}]});
    sim.dispatch({type:'horn'});
    sim.jumpToStop('central'); sim.drainEvents();
    sim.dispatch({type:'resume'}); step(sim,10);
    const events=sim.drainEvents();
    expect(events.filter(event=>event.type==='arrivalCue').map(event=>event.assetId)).toEqual(['arrival-central']);
    expect(events.some(event=>event.type==='horn'||event.assetId==='past.wav')).toBe(false);
  });

  it('can jump backward or from completion and leaves the terminal dwell playable', () => {
    const sim=createService(route,train,config);
    sim.jumpToStop('admiralty');
    expect(sim.state.phase).toBe('arrived'); expect(sim.state.doorSide).toBe('right');
    sim.dispatch({type:'resume'}); step(sim,20*60);
    expect(sim.state.phase).toBe('completed');
    sim.jumpToStop('origin');
    expect(sim.state).toMatchObject({timeSeconds:0,phase:'boarding',currentStopIndex:0,
      completedStopIds:[],doorsOpen:true,paused:true,dwellSeconds:0,positionMeters:445});
    sim.dispatch({type:'resume'}); step(sim,60); expect(sim.state.timeSeconds).toBe(1);
  });

  it('rejects unknown stations without changing the current service', () => {
    const sim=rolling(); step(sim,60); const before=sim.state;
    expect(()=>sim.jumpToStop('missing')).toThrow('Unknown station');
    expect(sim.state).toEqual(before);
  });
});
