import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type {
  ImportedAnnouncement,
  ImportedStop,
} from "../src/content/imported";
import type { RouteDefinition } from "../src/core/contracts";
import { createService, type ServiceCommand } from "../src/core/service";
import { serviceDrivingCommands } from "../src/core/serviceReplay";
import { createFixedStepRunner } from "../src/core/simulation";
import { parseTrainDat } from "../src/import/train";
import { a246Characteristics } from "./fixtures/a246-characteristics";
const definition = JSON.parse(
  readFileSync(
    new URL("./fixtures/imported-service-definition.json", import.meta.url),
    "utf8",
  ),
) as {
  route: RouteDefinition;
  stops: ImportedStop[];
  announcements: ImportedAnnouncement[];
};
const replay = JSON.parse(
  readFileSync(
    new URL("./fixtures/imported-service-replay.json", import.meta.url),
    "utf8",
  ),
) as {
  commands: { tick: number; command: ServiceCommand }[];
  totalTicks: number;
};
const train = parseTrainDat(a246Characteristics);
// The recorded terminal boarding finishes at 229.5s, before its 235s timetable target.
const completionTick = 229.5 * 60;
const config = {
  startPositionMeters: 445,
  stops: definition.stops,
  announcements: definition.announcements,
};

describe("recorded imported Sheung Wan → Central → Admiralty service", () => {
  it("completes both actual stops, dwells and announcements without a terminal timetable hold", () => {
    const sim = createService(definition.route, train, config),
      events = [];
    for (let tick = 0; tick < replay.totalTicks; tick++) {
      for (const entry of replay.commands)
        if (entry.tick === tick) sim.dispatch(entry.command);
      sim.step();
      events.push(...sim.drainEvents());
    }
    expect(sim.state.phase).toBe("completed");
    expect(sim.state.completedStopIds).toEqual([
      "sheung-wan",
      "central",
      "admiralty",
    ]);
    expect(sim.state.positionMeters).toBeCloseTo(2271.941940768623, 8);
    expect(sim.state.timeSeconds).toBe(completionTick / 60);
    expect(sim.state.speedMps).toBe(0);
    expect(
      events.filter((e) => e.type === "stationArrived").map((e) => e.stationId),
    ).toEqual(["central", "admiralty"]);
    expect(events.filter((e) => e.type === "announcement")).toHaveLength(3);
    expect(new Set(events.map((e) => e.id)).size).toBe(events.length);
    expect(events.filter((e) => e.type === "doorsOpened")).toHaveLength(2);
    expect(events.filter((e) => e.type === "completed")).toHaveLength(1);
    sim.reset();
    expect(sim.state.completedStopIds).toEqual([]);
    expect(sim.state.dwellSeconds).toBe(0);
    expect(sim.state.brakeCylinderPressurePa).toBe(320000);
    expect(sim.state.positionMeters).toBe(445);
    expect(sim.drainEvents()).toEqual([]);
  });
  it("matches moving checkpoints and all event IDs across 30,60,144 FPS", () => {
    for (const duration of [30, 100, 150, 220, 240]) {
      const results = [30, 60, 144].map((fps) => {
        const sim = createService(definition.route, train, config),
          events = [];
        const byTick = new Map<number, ServiceCommand[]>();
        for (const { tick, command } of replay.commands)
          byTick.set(tick, [...(byTick.get(tick) ?? []), command]);
        const runner = createFixedStepRunner(sim, (tick) => {
          for (const command of byTick.get(tick) ?? []) sim.dispatch(command);
        });
        for (let frame = 0; frame < fps * duration; frame++) {
          runner.advance(1 / fps);
          events.push(...sim.drainEvents());
        }
        expect(sim.state.tick).toBe(Math.min(duration * 60, completionTick));
        return { state: sim.state, events };
      });
      expect(results[0]).toEqual(results[1]);
      expect(results[1]).toEqual(results[2]);
    }
  });
  it("completes separate labelled restrictive training using only public commands", () => {
    const training = {
      ...config,
      signalEnforcement: true,
      trainingSignal: {
        id: "training-signal",
        positionMeters: 1800,
        protectedSectionStartMeters: 1800,
        protectedSectionEndMeters: 1950,
        releaseSeconds: 185,
      },
      trainingOverspeedProtection: true,
    };
    const sim = createService(definition.route, train, training);
    let stoppedBeforeRed = false;
    const events = [];
    for (
      let tick = 0;
      tick < 30000 && sim.state.phase !== "completed";
      tick++
    ) {
      for (const command of serviceDrivingCommands(sim.state, train, training))
        sim.dispatch(command);
      sim.step();
      events.push(...sim.drainEvents());
      if (
        sim.state.positionMeters > 1700 &&
        sim.state.signalAspect === "stop" &&
        sim.state.speedMps === 0
      )
        stoppedBeforeRed = true;
    }
    expect(stoppedBeforeRed).toBe(true);
    expect(sim.state.phase).toBe("completed");
    expect(sim.state.signalAspect).toBe("clear");
    expect(sim.state.safetyStatus).toBe("normal");
    expect(events.filter((e) => e.type === "signalCleared")).toHaveLength(1);
    expect(events.filter((e) => e.type === "sectionCleared")).toHaveLength(1);
    expect(events.filter((e) => e.type === "intervention")).toHaveLength(0);
  });
});

it('assisted ordinary controls reach a station marker with a held exit only two meters beyond it',()=>{
 const signals=[{id:'near-station-exit',positionMeters:definition.stops[1].positionMeters+2,clearAspect:4,departureStopId:definition.stops[1].id}];
 const configuration={...config,routeSignals:signals};
 const sim=createService(definition.route,train,configuration);
 for(let tick=0;tick<50000&&sim.state.phase!=='completed';tick++){
  for(const command of serviceDrivingCommands(sim.state,train,configuration))sim.dispatch(command);
  sim.step();sim.drainEvents();
 }
 expect(sim.state.emergencyBrake).toBe(false);
 expect(sim.state.phase).toBe('completed');
 expect(sim.state.completedStopIds).toEqual(definition.stops.map(s=>s.id));
});
