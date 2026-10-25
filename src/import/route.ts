import type {
  ImportedService,
  ImportedPlacement,
  ImportDiagnostic,
} from "../content/imported";
import type { Vector3 } from "../core/contracts";
import { tokenizeRw, type RouteCommand, type RouteDeclaration } from "./text";
import { buildTrackBlocks } from "./track";
import { applyCommandOverrides, type CommandOverride } from "./overrides";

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
  gradient: number;
  heightMeters: number;
  ground: number;
  groundLine: number;
  back: number;
  rails: Record<number, Rail>;
  walls: Record<number, { direction: number; type: number; line: number }>;
  dikes: Record<number, { direction: number; type: number; line: number }>;
  commands: RouteCommand[];
}
export interface NormalizedRoute extends Omit<
  ImportedService,
  "assets" | "trainUrl"
> {
  objectDefinitions: Record<string, { path: string; line: number }>;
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
}
const SUPPORTED = [
  "station",
  "stop",
  "curve",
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
];
const vec = (x = 0, y = 0, z = 0): Vector3 => ({ x, y, z });
export function importRwRoute(
  text: string,
  options: RouteImportOptions,
): NormalizedRoute {
  return importRouteCommands(tokenizeRw(text), options);
}
/** Shared normalized command IR used by RW and CSV source adapters. */
export function importRouteCommands(parsed: {commands: RouteCommand[]; declarations: RouteDeclaration[]}, options: RouteImportOptions): NormalizedRoute {
  const {commands: sourceCommands,declarations}=parsed;
  const endMeters=options.endMeters??2350;
  const commands = applyCommandOverrides(
    sourceCommands,
    options.sourceSha256,
    options.commandOverrides ?? [],
  );
  const startMeters = options.service?.startMeters ?? 445;
  const lastStopMeters = options.service?.lastStopMeters ?? 2270;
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
        ? ["rail", "walll", "wallr", "dikel", "diker", "freeobj", "ground", "back"].includes(
            d.name,
          )
        : d.section === "train"
          ? [
              "file",
              "velocity",
              "station",
              "interval",
              "gauge",
              "rail",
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
    commands: [],
  };
  for (let index = 0; index < blockCount; index++) {
    state = structuredClone(state);
    state.commands = [];
    for (const rail of Object.values(state.rails)) {
      rail.endX = rail.x;
      rail.endY = rail.y;
      rail.ended = false;
    }
    for (const c of commands.filter(
      (c) => Math.floor(c.distanceMeters / 25) === index,
    )) {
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
        "stop",
      ];
      if (numericCommands.includes(c.name))
        for (let argument = 0; argument < c.args.length; argument++)
          n(argument);
      const railIndex = numericCommands.includes(c.name) ? n(0) : 0;
      if (
        [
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
          if (n(1) !== 0)
            diagnostic(
              c,
              "UNSUPPORTED_CANT",
              "Nonzero cant is not supported",
              "error",
            );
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
      x: position.x + localX * right.x + localY * up.x + localZ * forward.x,
      y: position.y + localY * up.y + localZ * forward.y,
      z: position.z + localX * right.z + localY * up.z + localZ * forward.z,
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
  const stops: ImportedService["serviceStops"] = [];
  let currentStation: RouteCommand | undefined;
  for (const c of commands) {
    if (c.name === "station") currentStation = c;
    if (
      c.name === "stop" &&
      currentStation &&
      c.distanceMeters >= startMeters &&
      c.distanceMeters <= lastStopMeters
    ) {
      const name = currentStation.args[0],
        id = name.toLowerCase().replace(/\s+/g, "-"),
        i = stops.length;
      stops.push({
        id,
        name,
        positionMeters: c.distanceMeters,
        arrivalSeconds: [0, 105, 215][i] ?? 0,
        departureSeconds: [15, 125, 235][i] ?? 0,
        dwellSeconds: i === 0 ? 15 : 20,
        doorSide: "both",
        sourceLine: currentStation.line,
      });
    }
  }
  const central = commands.find(
    (c) => c.name === "station" && c.args[0] === "Central",
  );
  if (central) {
    const explicitRepair = options.commandOverrides?.some(
      (o) => o.id === "central-station-fields",
    );
    if (central.args[3] === "ATS" && !explicitRepair)
      diagnostic(
        central,
        "CENTRAL_OVERRIDE_REQUIRED",
        "Malformed Central station requires a source-bound explicit override",
        "error",
      );
    else if (explicitRepair)
      diagnostic(
        central,
        "CENTRAL_STATION_OVERRIDE",
        "Explicit normalization @station(Central,,,ATS,) -> @station(Central,,,0,ATS,). Original preserved; authored timetable and both-side doors used.",
      );
  }
  diagnostic(
    { name: "station", line: 0, args: [], distanceMeters: 0 },
    "SUPPRESSED_ORIGIN_EVENT",
    options.service ? `Events before the ${startMeters}m selected service start excluded explicitly.` : "Turn-back siding stop/departure sound before the445m service start excluded explicitly.",
    "info",
  );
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
    id: options.service?.id ?? "island-first-service",
    title: options.service?.title ?? "Island Line · Sheung Wan → Central → Admiralty",
    route: {
      schemaVersion: 1,
      id: options.service?.routeId ?? "island-line",
      name: options.service?.routeName ?? "Island Line (source coordinates)",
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
        platformSide: "left",
        dwellSeconds: s.dwellSeconds,
      })),
      speedLimitMps: 80 / 3.6,
    },
    scenario: {
      schemaVersion: 1,
      id: options.service?.id ?? "island-first-service",
      routeId: options.service?.routeId ?? "island-line",
      trainId: options.service?.trainId ?? "a246",
      startPositionMeters: startMeters,
      destinationStationId: options.service ? stops.at(-1)!.id : "admiralty",
    },
    serviceStops: stops,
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
    placements,
    announcements: [],
    markers: [],
    report: {
      importerVersion: "m2-rw-1",
      sourceSha256: options.sourceSha256,
      sourceEncoding: options.encoding,
      diagnostics,
      supportedCommands: commands.some(c=>c.name === "dike" || c.name === "dikeend") ? SUPPORTED : SUPPORTED.filter(name=>name !== "dike" && name !== "dikeend"),
      overrides: central
        ? [
            {
              id: "central-station-fields",
              reason:
                "Insert missing forced-red0 before ATS; timetable authored, not source timetable",
              source: { file: options.sourceFile, line: central.line },
            },
          ]
        : [],
    },
    objectDefinitions,
    pendingAnnouncements,
    pendingMarkers,
    backgroundPath: objectDefinitions[`back:${states.at(-1)?.back}`]?.path,
  };
}
