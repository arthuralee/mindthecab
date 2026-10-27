import type {
  ImportedService,
  ImportedPlacement,
  ImportDiagnostic,
} from "../content/imported";
import type { Vector3 } from "../core/contracts";
import { tokenizeRw, type RouteCommand, type RouteDeclaration } from "./text";
import { buildSourceStops } from "./timetable";
import { buildTrackBlocks } from "./track";
import { applyCommandOverrides, type CommandOverride } from "./overrides";
import {sourceBrightnessEvents} from './brightness';

export interface RouteImportOptions {
  sourceFile: string;
  sourceSha256: string;
  encoding: string;
  endMeters?: number;
  service?: { id: string; title: string; routeId: string; routeName: string; trainId: string; startMeters: number; lastStopMeters: number };
  commandOverrides?: readonly CommandOverride[];
}
interface Rail {
  active: boolean;
  x: number;
  y: number;
  endX: number;
  endY: number;
  type: number;
  line: number;
  ended: boolean;
}
interface BlockState {
  radiusMeters: number;
  turnRatio: number;
  cantMeters: number;
  gradient: number;
  heightMeters: number;
  ground: number;
  groundLine: number;
  back: number;
  rails: Record<number, Rail>;
  walls: Record<number, { direction: number; type: number; line: number }>;
  dikes: Record<number, { direction: number; type: number; line: number }>;
  poles: Record<number, { active: boolean; mode: number; location: number; interval: number; type: number; line: number }>;
  commands: RouteCommand[];
}
export interface NormalizedRoute extends Omit<
  ImportedService,
  "assets" | "trainUrl"
> {
  objectDefinitions: Record<string, { path: string; line: number; lateralTransform?: {nearMeters:number;farMeters:number}; mirrorX?: boolean }>;
  pendingAnnouncements: {
    id: string;
    positionMeters: number;
    path: string;
    sourceLine: number;
  }[];
  pendingMarkers: {
    id: string;
    startMeters: number;
    endMeters: number;
    path: string;
    sourceLine: number;
  }[];
  backgroundPath?: string;
  pendingBackgrounds?: {positionMeters: number; path: string; sourceLine: number}[];
}
/** Preserve normalized native block transitions without rerunning route geometry conversion. */
export function sourceBackgroundEvents(commands: readonly RouteCommand[], definitions: NormalizedRoute['objectDefinitions'], endMeters: number) {
  const events: NonNullable<NormalizedRoute['pendingBackgrounds']> = [];
  const changes = [{positionMeters: 0, index: 0, line: definitions['back:0']?.line ?? 0}, ...commands.filter(command => command.name === 'back' && command.distanceMeters < endMeters).map(command => ({positionMeters: Math.max(0, Math.floor(command.distanceMeters / 25) * 25), index: Number(command.args[0] || 0), line: command.line}))].sort((a,b) => a.positionMeters-b.positionMeters);
  for (const change of changes) {
    const definition = definitions[`back:${change.index}`];
    if (!definition) continue;
    const event = {positionMeters: change.positionMeters, path: definition.path, sourceLine: change.line};
    if (events.at(-1)?.positionMeters === event.positionMeters) events.pop();
    if (events.at(-1)?.path !== event.path) events.push(event);
  }
  return events;
}
const SUPPORTED = [
  "station",
  "sta",
  "stop",
  "curve",
  "turn",
  "form",
  "crack",
  "fog",
  "pole",
  "poleend",
  "signal",
  "sig",
  "height",
  "pitch",
  "railtype",
  "rail",
  "railstart",
  "railend",
  "wall",
  "wallend",
  "dike",
  "dikeend",
  "adhesion",
  "back",
  "ground",
  "freeobj",
  "marker",
  "announce",
  "brightness",
];
const vec = (x = 0, y = 0, z = 0): Vector3 => ({ x, y, z });
export function importRwRoute(
  text: string,
  options: RouteImportOptions,
): NormalizedRoute {
  const parsed=tokenizeRw(text);
  for(const command of parsed.commands)if(command.name==="form"){if(command.args[1]==="-9")command.args[1]="L";else if(command.args[1]==="9")command.args[1]="R";else if(command.args[1]?.toUpperCase()==="9X")command.args[1]="9";}
  return importRouteCommands(parsed, options);
}
/** Shared normalized command IR used by RW and CSV source adapters. */
export function importRouteCommands(parsed: {commands: RouteCommand[]; declarations: RouteDeclaration[]; maxChainageMeters?: number}, options: RouteImportOptions): NormalizedRoute {
  const {commands: sourceCommands,declarations}=parsed;
  const endMeters=options.endMeters??Math.max(25, (Math.floor(Math.max(parsed.maxChainageMeters??0,...sourceCommands.map(c=>c.distanceMeters))/25)+1)*25);
  const commands = applyCommandOverrides(
    sourceCommands,
    options.sourceSha256,
    options.commandOverrides ?? [],
  );
  const startMeters = options.service?.startMeters ?? 0;
  const lastStopMeters = options.service?.lastStopMeters ?? endMeters;
  const diagnostics: ImportDiagnostic[] = [];
  const diagnostic = (
    c: RouteCommand,
    code: string,
    message: string,
    severity: "warning" | "error" | "info" = "warning",
  ) =>
    diagnostics.push({
      file: options.sourceFile,
      line: c.line,
      code,
      message,
      severity,
      scope:
        c.distanceMeters < startMeters || c.distanceMeters > lastStopMeters
          ? "outside-service"
          : "service",
    });
  const objectDefinitions: NormalizedRoute["objectDefinitions"] = {};
  for (const d of declarations) {
    const allowed =
      d.section === "object"
        ? ["rail", "walll", "wallr", "dikel", "diker", "freeobj", "ground", "back", "forml", "formr", "formcl", "formcr", "roofl", "roofr", "roofcl", "roofcr", "crackl", "crackr"].includes(
            d.name,
          ) || /^pole:\d+$/.test(d.name)
        : d.section === "train"
          ? [
              "file",
              "velocity",
              "station",
  "sta",
              "interval",
              "gauge",
              "rail",
              "flange",
            ].includes(d.name)
          : d.section === "cycle" && d.name === "0" && d.value === "0";
    if (!allowed)
      diagnostics.push({
        file: options.sourceFile,
        line: d.line,
        severity: "error",
        scope: "source",
        code: "UNSUPPORTED_DECLARATION",
        message: `Unsupported required [${d.section}] ${d.name} declaration; selected importer must not guess its semantics`,
      });
  }
  for (const d of declarations)
    if (d.section === "object")
      objectDefinitions[`${d.name}:${d.index}`] = {
        path: d.value,
        line: d.line,
      };
  for (const c of commands)
    if (!SUPPORTED.includes(c.name))
      diagnostic(
        c,
        "UNSUPPORTED_COMMAND",
        `Required command @${c.name} has no importer implementation`,
        c.distanceMeters <= endMeters ? "error" : "warning",
      );
  const blockCount = Math.ceil(endMeters / 25);
  const states: BlockState[] = [];
  let state: BlockState = {
    radiusMeters: 0,
    turnRatio: 0,
    cantMeters: 0,
    gradient: 0,
    heightMeters: 0,
    ground: 0,
    groundLine: 0,
    back: 0,
    rails: {
      0: {
        active: true,
        x: 0,
        y: 0,
        endX: 0,
        endY: 0,
        type: 0,
        line: 0,
        ended: false,
      },
    },
    walls: {},
    dikes: {},
    poles: {},
    commands: [],
  };
  const commandsByBlock = new Map<number, RouteCommand[]>();
  for (const command of commands) {
    const index=Math.floor(command.distanceMeters/25);
    const bucket=commandsByBlock.get(index)??[];bucket.push(command);commandsByBlock.set(index,bucket);
  }
  for (let index = 0; index < blockCount; index++) {
    state = structuredClone(state);
    state.commands = [];
    state.turnRatio = 0;
    for (const rail of Object.values(state.rails)) {
      rail.endX = rail.x;
      rail.endY = rail.y;
      rail.ended = false;
    }
    for (const c of commandsByBlock.get(index)??[]) {
      state.commands.push(c);
      const n = (i: number, fallback = 0) => {
        if (!c.args[i]) return fallback;
        const v = Number(c.args[i]);
        if (!Number.isFinite(v))
          throw new Error(
            `${options.sourceFile}:${c.line}: @${c.name} argument ${i + 1} is not finite: ${c.args[i]}`,
          );
        return v;
      };
      const numericCommands = [
        "curve",
        "turn",
        "height",
        "pitch",
        "pole",
        "poleend",
        "railtype",
        "rail",
        "railstart",
        "railend",
        "wall",
        "wallend",
        "dike",
        "dikeend",
        "adhesion",
        "back",
        "ground",
        "freeobj",
        "stop",
      ];
      if (numericCommands.includes(c.name))
        for (let argument = 0; argument < c.args.length; argument++)
          n(argument);
      const railIndex = numericCommands.includes(c.name) ? n(0) : 0;
      if (
        [
          "pole",
          "poleend",
          "railtype",
          "rail",
          "railstart",
          "railend",
          "wall",
          "wallend",
          "dike",
          "dikeend",
          "freeobj",
        ].includes(c.name) &&
        !Number.isInteger(railIndex)
      )
        throw new Error(
          `${options.sourceFile}:${c.line}: rail index must be an integer`,
        );
      switch (c.name) {
        case "curve":
          state.radiusMeters = n(0);
          state.cantMeters=Math.abs(n(1))*.001*Math.sign(n(0));
          if (n(1)!==0)diagnostic(c,"SOURCE_CANT_METADATA","Source cant retained in normalized geometry; lateral suspension forces remain an explicit approximation.","info");
          break;
        case "turn":
          state.turnRatio=n(0);break;
        case "fog":
          diagnostic(c,"SOURCE_FOG_APPROXIMATION",`Source fog ${c.args.join(",")} retained as source evidence; browser atmospheric rendering uses route presentation defaults.`,"info");break;
        case "pole": {
          const previous = state.poles[railIndex];
          const pole = {active:true,mode:n(1,previous?.mode??0),location:n(2,previous?.location??0),interval:n(3,previous?.interval??50),type:n(4,previous?.type??0),line:c.line};
          if(railIndex<0||!Number.isInteger(pole.mode)||pole.mode<0||!Number.isInteger(pole.type)||pole.type<0||pole.interval<=0)throw new Error(`${options.sourceFile}:${c.line}: invalid pole rail/mode/type/interval`);
          state.poles[railIndex]=pole;break;
        }
        case "poleend":
          if(railIndex<0)throw new Error(`${options.sourceFile}:${c.line}: invalid pole rail index`);
          if(state.poles[railIndex])state.poles[railIndex].active=false;
          break;
        case "pitch":
          state.gradient = n(0) / 1000;
          break;
        case "height":
          state.heightMeters = n(0);
          break;
        case "ground":
          state.ground = n(0);
          state.groundLine = c.line;
          break;
        case "back":
          state.back = n(0);
          break;
        case "railtype":
          if (state.rails[railIndex]) {
            state.rails[railIndex].type = n(1);
            state.rails[railIndex].line = c.line;
          }
          break;
        case "rail":
        case "railstart": {
          const r = state.rails[railIndex] ?? {
            active: false,
            x: 0,
            y: 0,
            endX: 0,
            endY: 0,
            type: 0,
            line: c.line,
            ended: false,
          };
          r.active = true;
          r.x = n(1, r.x);
          r.y = n(2, r.y);
          r.type = n(3, r.type);
          r.line = c.line;
          if (!r.ended) {
            r.endX = r.x;
            r.endY = r.y;
          }
          state.rails[railIndex] = r;
          break;
        }
        case "railend":
          if (state.rails[railIndex]) {
            const r = state.rails[railIndex];
            r.active = false;
            r.ended = true;
            r.endX = n(1, r.endX);
            r.endY = n(2, r.endY);
          }
          break;
        case "wall":
          state.walls[railIndex] = {
            direction: n(1),
            type: n(2),
            line: c.line,
          };
          break;
        case "wallend":
          delete state.walls[railIndex];
          break;
        case "dike":
          state.dikes[railIndex]={direction:n(1),type:n(2),line:c.line};break;
        case "dikeend":
          delete state.dikes[railIndex];break;
      }
    }
    states.push(state);
  }
  const geometry = buildTrackBlocks(states);
  for(const [index,block] of geometry.entries())if(states[index].cantMeters)block.cantMeters=states[index].cantMeters;
  const placements: ImportedPlacement[] = [];
  const missingDefinitions = new Set<string>();
  const identityOccurrences = new Map<string, number>();
  const object = (kind: string, index: number, c?: RouteCommand) => {
    const key = `${kind}:${index}`;
    if (!objectDefinitions[key]) {
      const location = c ?? {
        name: kind,
        args: [],
        line: 0,
        distanceMeters: 0,
      };
      const missingKey = `${key}:${location.line}`;
      if (!missingDefinitions.has(missingKey)) {
        diagnostic(
          location,
          "UNDEFINED_OBJECT",
          `@${location.name} references undeclared ${key}; OpenBVE reports source errors and emits no object.`,
          kind === "freeobj" || index === 0 ? "warning" : "error",
        );
        missingDefinitions.add(missingKey);
      }
      return null;
    }
    return key;
  };
  const place = (
    assetId: string | null,
    blockIndex: number,
    railIndex: number,
    kind: ImportedPlacement["kind"],
    line: number,
    localZ = 0,
    localX = 0,
    localY = 0,
    yaw = 0,
    pitch = 0,
    roll = 0,
    worldOffset = vec(),
  ) => {
    if (!assetId) return;
    const b = geometry[blockIndex],
      s = states[blockIndex],
      rail = s.rails[railIndex];
    if (kind !== "ground" && (!rail || !rail.active)) return;
    let h = b.headingRadians,
      p = Math.atan(b.gradient),
      position = { ...b.position };
    if (railIndex > 0 && rail) {
      position = {
        x: position.x + Math.cos(h) * rail.x,
        y: position.y + rail.y,
        z: position.z - Math.sin(h) * rail.x,
      };
      const next = geometry[blockIndex + 1],
        nextRail = states[blockIndex + 1]?.rails[railIndex];
      if (next && nextRail) {
        const endpoint = {
          x: next.position.x + Math.cos(next.headingRadians) * nextRail.endX,
          y: next.position.y + nextRail.endY,
          z: next.position.z - Math.sin(next.headingRadians) * nextRail.endX,
        };
        const dx = endpoint.x - position.x,
          dy = endpoint.y - position.y,
          dz = endpoint.z - position.z;
        h = Math.atan2(dx, dz);
        p = Math.atan2(dy, Math.hypot(dx, dz));
      }
    }
    if (kind === "ground") {
      p = 0;
      position.y -= s.heightMeters;
    }
    const forward = vec(
      Math.sin(h) * Math.cos(p),
      Math.sin(p),
      Math.cos(h) * Math.cos(p),
    );
    const right = vec(Math.cos(h), 0, -Math.sin(h));
    const up = vec(
      -Math.sin(h) * Math.sin(p),
      Math.cos(p),
      -Math.cos(h) * Math.sin(p),
    );
    position = {
      x: position.x + localX * right.x + localY * up.x + localZ * forward.x + worldOffset.x,
      y: position.y + localY * up.y + localZ * forward.y + worldOffset.y,
      z: position.z + localX * right.z + localY * up.z + localZ * forward.z + worldOffset.z,
    };
    const identity = `${kind}-line${line}-block${blockIndex}-rail${railIndex}-${assetId.replace(":", "-")}-offset${localZ}`;
    const occurrence = identityOccurrences.get(identity) ?? 0;
    identityOccurrences.set(identity, occurrence + 1);
    placements.push({
      id: `placement-${identity}-${occurrence}`,
      assetId,
      positionMeters: b.startMeters + localZ,
      position,
      yawRadians: h + yaw,
      pitchRadians: -p + pitch,
      rollRadians: roll,
      kind,
      sourceLine: line,
    });
  };
  for (let i = 0; i < states.length; i++) {
    const s = states[i];
    const location = (name: string, line: number): RouteCommand => ({
      name,
      args: [],
      line,
      distanceMeters: i * 25,
    });
    place(
      object("ground", s.ground, location("ground", s.groundLine)),
      i,
      0,
      "ground",
      s.groundLine,
    );
    for (const [key, rail] of Object.entries(s.rails))
      if (rail.active) {
        const j = Number(key);
        place(
          object("rail", rail.type, location("rail", rail.line)),
          i,
          j,
          "rail",
          rail.line,
        );
        const pole=s.poles[j];
        if(pole?.active){
          // Native Pole.Create aligns repetition to absolute block chainage, not the command's start.
          const fraction=geometry[i].startMeters/pole.interval;
          const residual=fraction-Math.floor(fraction+.5);
          if(residual>=-.01&&residual<=.01){
            let asset=object(`pole:${pole.mode}`,pole.type,location("pole",pole.line));
            if(asset&&pole.mode===0&&pole.location>0){const mirrored=asset+"-mirrored";objectDefinitions[mirrored]={...objectDefinitions[asset],mirrorX:true};asset=mirrored;}
            const dx=pole.mode===0?0:-pole.location*3.8,h=geometry[i].headingRadians;
            place(asset,i,j,"free",pole.line,pole.mode===0?0:residual,0,0,0,0,0,vec(Math.cos(h)*dx,0,-Math.sin(h)*dx));
          }
        }
        const dike = s.dikes[j];
        if(dike){
          if(dike.direction<=0)place(object("dikel",dike.type,location("dike",dike.line)),i,j,"wall",dike.line);
          if(dike.direction>=0)place(object("diker",dike.type,location("dike",dike.line)),i,j,"wall",dike.line);
        }
        const wall = s.walls[j];
        if (wall) {
          if (wall.direction <= 0)
            place(
              object("walll", wall.type, location("wall", wall.line)),
              i,
              j,
              "wall",
              wall.line,
            );
          if (wall.direction >= 0)
            place(
              object("wallr", wall.type, location("wall", wall.line)),
              i,
              j,
              "wall",
              wall.line,
            );
        }
      }
    for (const c of s.commands) {
      if(c.name!=="form"&&c.name!=="crack")continue;
      const primary=Number(c.args[0]||0),rawSecondary=(c.args[1]||"0").toUpperCase();
      const secondary=rawSecondary==="L"?-1:rawSecondary==="R"?-2:Number(rawSecondary);
      const first=s.rails[primary],second=s.rails[secondary];
      if(!first?.active || (secondary>0&&!second?.active)){diagnostic(c,"SOURCE_STRUCTURE_RAIL_MISSING",`${c.name} references inactive rail ${primary}/${rawSecondary}; native parser omits this structure.`);continue;}
      const near=secondary>0?second.x-first.x:0;
      const next=states[i+1]??s;
      const far=secondary>0?(next.rails[secondary]?.endX??second.x)-(next.rails[primary]?.endX??first.x):0;
      const side=secondary===-1||secondary===0||near<0?"l":"r";
      const add=(kind:string,type:number,rail=primary,transform=false)=>{
        let asset=object(kind,type,c);if(!asset)return;
        if(transform){const derived=`${kind}:${type}-span-${near}-${far}`;objectDefinitions[derived]={...objectDefinitions[asset],lateralTransform:{nearMeters:near,farMeters:far}};asset=derived;}
        place(asset,i,rail,"wall",c.line);
      };
      if(c.name==="crack"){if(near!==0)add(`crack${side}`,Number(c.args[2]||0),primary,true);continue;}
      const roof=Number(c.args[2]||0),form=Number(c.args[3]||0);
      add(`form${side}`,form);
      if(secondary!==0)add(`formc${side}`,form,primary,secondary>0);
      if(roof>0){add(`roof${side}`,roof);if(secondary!==0)add(`roofc${side}`,roof,primary,secondary>0);}
      if(secondary>0){const other=near>0?"l":"r";add(`form${other}`,form,secondary);if(roof>0)add(`roof${other}`,roof,secondary);}
    }
    for (const c of s.commands)
      if (c.name === "freeobj") {
        const n = (i: number) => {
          const value = Number(c.args[i] || 0);
          if (!Number.isFinite(value))
            throw new Error(
              `${options.sourceFile}:${c.line}: @freeobj argument${i + 1} must be finite`,
            );
          return value;
        };
        place(
          object("freeobj", n(1), c),
          i,
          n(0),
          "free",
          c.line,
          c.distanceMeters - i * 25,
          n(2),
          n(3),
          (n(4) * Math.PI) / 180,
          (n(5) * Math.PI) / 180,
          (n(6) * Math.PI) / 180,
        );
      }
  }
  const stops = buildSourceStops(commands, startMeters, lastStopMeters, (command,code,message)=>diagnostic(command,code,message,code==='SOURCE_DUMMY_STATION'?'info':'warning'));
  const sourceName=options.sourceFile.split(/[\\/]/).at(-1)!.replace(/\.[^.]+$/, '');
  const routeId=options.service?.routeId??`route-${options.sourceSha256.slice(0,16)}`;
  const serviceId=options.service?.id??`${routeId}-service`;
  const serviceStart=options.service?.startMeters??stops[0]?.positionMeters??0;
  const routeSignals: NonNullable<ImportedService["routeSignals"]> = [];
  let departureStation: RouteCommand|undefined, departureStop: typeof stops[number]|undefined;
  for(const command of commands){
    if(command.name==="station"||command.name==="sta"){departureStation=command;departureStop=undefined;}
    if(command.name==="stop"&&departureStation)departureStop=stops.find(stop=>stop.sourceLine===departureStation!.line);
    if((command.name!=="signal"&&command.name!=="sig")||command.distanceMeters>endMeters)continue;
    const aspects=Number(command.args[0]||-2);
    const clear=aspects===1?3:aspects===2?2:aspects===-5||aspects===6?5:4;
    const forceRed=Number(departureStation?.args[departureStation.name==="sta"?5:3]||0)===1;
    routeSignals.push({id:`source-native-signal-${command.line}-${routeSignals.length}`,positionMeters:command.distanceMeters,clearAspect:clear,sourceLine:command.line,...(forceRed&&departureStop?{departureStopId:departureStop.id}:{})});
    if(forceRed&&departureStop)departureStop=undefined;
    diagnostic(command,"SOURCE_NATIVE_SIGNAL_PRESENTATION", "Native compatibility signal section preserved operationally with source clear aspect and station departure hold; built-in native signal mesh is unavailable in the source package.","warning");
  }
  const pendingAnnouncements = commands
    .filter(
      (c) =>
        c.name === "announce" &&
        c.distanceMeters >= startMeters &&
        c.distanceMeters <= lastStopMeters,
    )
    .map((c) => ({
      id: `announcement-${c.line}`,
      positionMeters: c.distanceMeters,
      path: c.args[0],
      sourceLine: c.line,
    }));
  const pendingMarkers = commands
    .filter((c) => c.name === "marker" && c.distanceMeters <= lastStopMeters)
    .map((c) => {
      const distance = Number(c.args[1] || 25);
      const start = Math.max(
        0,
        distance < 0 ? c.distanceMeters : c.distanceMeters - distance,
      );
      const end = Math.max(
        0,
        distance < 0 ? c.distanceMeters - distance : c.distanceMeters,
      );
      return {
        id: `marker-${c.line}`,
        startMeters: start,
        endMeters: end <= start ? start + 0.01 : end,
        path: c.args[0],
        sourceLine: c.line,
      };
    });
  return {
    schemaVersion: 2,
    id: serviceId,
    title: options.service?.title ?? sourceName,
    route: {
      schemaVersion: 1,
      id: routeId,
      name: options.service?.routeName ?? sourceName,
      segments: geometry.map((b) => ({
        id: `block-${b.startMeters}`,
        lengthMeters: b.lengthMeters,
        curvaturePerMeter: b.radiusMeters ? 1 / b.radiusMeters : 0,
        gradient: b.gradient,
      })),
      stations: stops.map((s) => ({
        id: s.id,
        name: s.name,
        stopPositionMeters: s.positionMeters,
        platformSide: s.doorSide === "right" ? "right" : "left",
        dwellSeconds: s.dwellSeconds,
      })),
      speedLimitMps: 80 / 3.6,
    },
    scenario: {
      schemaVersion: 1,
      id: serviceId,
      routeId: routeId,
      trainId: options.service?.trainId ?? declarations.find(d=>d.section==="train"&&d.name==="file")?.value ?? "source-train",
      startPositionMeters: serviceStart,
      destinationStationId: stops.at(-1)?.id ?? "",
    },
    serviceStops: stops,
    ...(routeSignals.length?{routeSignals}:{}),
    adhesionEvents: commands
      .filter((c) => c.name === "adhesion" && c.distanceMeters <= endMeters)
      .map((c) => {
        const multiplier = Number(c.args[0]) / 100;
        if (!Number.isFinite(multiplier) || multiplier < 0)
          throw new Error(`${options.sourceFile}:${c.line}: invalid adhesion`);
        return {
          positionMeters: Math.floor(c.distanceMeters / 25) * 25,
          multiplier,
        };
      }),
    geometry,
    ...(commands.some(c=>c.name==='brightness')?{brightnessEvents:sourceBrightnessEvents(commands,endMeters)}:{}),
    placements,
    announcements: [],
    markers: [],
    report: {
      importerVersion: "rw-full-route-3/shared-timetable-1",
      sourceSha256: options.sourceSha256,
      sourceEncoding: options.encoding,
      diagnostics,
      supportedCommands: commands.some(c=>c.name === "dike" || c.name === "dikeend") ? SUPPORTED : SUPPORTED.filter(name=>name !== "dike" && name !== "dikeend"),
      overrides: (options.commandOverrides??[]).map(o=>({id:o.id,reason:o.reason,source:{file:options.sourceFile,line:o.line}})),
    },
    objectDefinitions,
    pendingAnnouncements,
    pendingMarkers,
    // A route may switch from outdoor sky to black in tunnels and back again.
    // Keep source block positions instead of freezing the final route state.
    pendingBackgrounds: sourceBackgroundEvents(commands, objectDefinitions, endMeters),
    backgroundPath: objectDefinitions[`back:${states[Math.min(states.length - 1, Math.max(0, Math.floor(serviceStart / 25)))]?.back}`]?.path,
  };
}
