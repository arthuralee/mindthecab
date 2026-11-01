import type { TrainFormation } from "./formation";
import type { NormalizedCab } from "../content/cab";
import type { TrainDefinition } from "../core/contracts";

export interface AccelerationCurve {
  initialAccelerationMps2: number;
  stageOneAccelerationMps2: number;
  stageOneSpeedMps: number;
  stageTwoSpeedMps: number;
  exponent: number;
}
export interface MotorEntry {
  sampleIndex: number;
  pitch: number;
  gain: number;
}
export type MotorTableName = "p1" | "p2" | "b1" | "b2";
export type HandleDelayName = 'powerUp' | 'powerDown' | 'brakeUp' | 'brakeDown';
export interface ImportedTrain {
    /** Saved train mix; sample preparation happens offline. */
    playback?: { outputGain: number };
  schemaVersion: 1;
  sourceFormat: "BVE2000000" | "BVE2060000" | "OPENBVE";
  /** Exact numeric minimum-version suffix, when present in the source header. */
  sourceFormatVersion?: number;
  /** Delay indexed by the actual notch before the change; the last entry extends to later notches. */
  notchDelays?: Partial<Record<HandleDelayName, number[]>>;
  formation?: TrainFormation;
  definition: TrainDefinition;
  accelerationCurves: AccelerationCurve[];
  cockpit: { xMeters: number; yMeters: number; zMeters: number };
  powerNotchReduceSteps: number;
  serviceDecelerationMps2: number;
  staticFriction: number;
  rollingCoefficient: number;
  aerodynamicCoefficient: number;
  delays: {
    powerUp: number;
    powerDown: number;
    brakeUp: number;
    brakeDown: number;
    motorBrakeUp: number;
    motorBrakeDown: number;
  };
  jerk: {
    powerUp: number;
    powerDown: number;
    brakeUp: number;
    brakeDown: number;
  };
  brake: {
    type: 0 | 1;
    brakePipeNormalPressurePa?: number;
    control: number;
    controlSpeedMps: number;
    servicePressurePa: number;
    emergencyPressurePa: number;
    reservoirMinimumPa: number;
    reservoirMaximumPa: number;
    cylinderUpPaPerSecond: number;
    cylinderDownPaPerSecond: number;
  };
  car: {
    sourceFrontCarIsMotorCar: boolean;
    frontCarIsMotorCar: boolean;
    motorMassKg: number;
    motorCars: number;
    trailerMassKg: number;
    trailerCars: number;
    lengthMeters: number;
    couplerGapMeters: number;
    axleOffsetMeters: number;
    widthMeters: number;
    heightMeters: number;
    exposedAreaM2: number;
    unexposedAreaM2: number;
  };
  devices: {
    atsSn: boolean;
    atsP: boolean;
    atc: boolean;
    emergencyVigilance: boolean;
    constantSpeed: boolean;
    holdBrake: boolean;
    readhesion: number;
    raw: number[];
  };
  motorTables: Record<MotorTableName, MotorEntry[]>;
  sounds: Record<string, string>;
  diagnostics: string[];
}
export interface PanelElement {
  type: string;
  properties: Record<string, string>;
}
export interface ImportedPanel {
  schemaVersion: 1;
  elements: PanelElement[];
  cab?: NormalizedCab;
  imageBindings?: Record<string,string>;
  animatedCab?: import('../content/cab').AnimatedCab;
}

/** BVE2/2.0.6 use the same field units and acceleration exponent semantics. All normalized dynamics values use SI. */
export function parseTrainDat(
  text: string,
  sourceName = "A246/Train.dat",
  identity?: { id: string; name: string },
  options: { cabSectionAlias?: boolean; nativeAccelerationRecovery?: boolean } = {},
): ImportedTrain {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const header = lines[0]?.trim().toUpperCase();
  // Current supported OpenBVE 1.x identifiers; unknown future formats remain rejected.
  const version = /^OPENBVE(1\d{3,5})$/.exec(header ?? '');
  const sourceFormat = version ? 'OPENBVE' : header;
  const sourceFormatVersion = version ? Number(version[1]) : 0;
  if (sourceFormat !== "BVE2000000" && sourceFormat !== "BVE2060000" && sourceFormat !== "OPENBVE")
    throw new Error(`${sourceName}:1: expected selected BVE2000000, BVE2060000 or OPENBVE format`);
  const sections: Record<string, { text: string; line: number }[]> = {};
  let section = "";
  for (let i = 1; i < lines.length; i++) {
    const value = lines[i]!.split(";")[0]!.trim();
    if (!value) continue;
    if (value.startsWith("#")) {
      section = value.toLowerCase();
      sections[section] ??= [];
    } else if (section) sections[section]!.push({ text: value, line: i + 1 });
  }
  const values = (name: string) =>
    (sections[name] ?? []).map((row) => {
      const result = Number(row.text);
      if (!Number.isFinite(result))
        throw new Error(
          `${sourceName}:${row.line}: ${name} expected finite number`,
        );
      return result;
    });
  const required = (name: string, minimum: number) => {
    const result = values(name);
    if (result.length < minimum)
      throw new Error(`${sourceName}: ${name} requires ${minimum} values`);
    return result;
  };
  const handle = required("#handle", 4),
    car = required("#car", 6),
    performance = required("#performance", 2);
  const brake = required("#brake", 3),
    pressure = required("#pressure", 4),
    move = required("#move", 6),
    device = required("#device", 8);
  const delayRows = sections['#delay'] ?? [];
  if (delayRows.length < 4) throw new Error(`${sourceName}: #delay requires 4 values`);
  const notchDelays: Partial<Record<HandleDelayName, number[]>> = {};
  const delayNames: HandleDelayName[] = ['powerUp','powerDown','brakeUp','brakeDown'];
  const delay = delayRows.slice(0,8).map((row, index) => {
    const cells = row.text.split(',');
    const perNotch = sourceFormat === 'OPENBVE' && sourceFormatVersion >= 1534 && index < 4;
    const values = (perNotch ? cells : cells.slice(0,1)).map(cell => {
      const value = Number(cell.trim());
      if (!cell.trim() || !Number.isFinite(value) || value < 0) throw new Error(`${sourceName}:${row.line}: #delay expected nonnegative finite number`);
      return value;
    });
    if (perNotch && values.length > 1) notchDelays[delayNames[index]] = values;
    return values[0];
  });
  if (handle[0] !== 1 || ![0, 1].includes(brake[0]!))
    throw new Error(
      `${sourceName}: selected combined handle and electromagnetic straight-air or electric-command brake required`,
    );
  for (const value of [
    ...car.slice(0, 5),
    ...pressure,
    ...move,
    ...delay,
    ...performance,
  ])
    if (value < 0)
      throw new Error(`${sourceName}: negative physical parameter`);
  const powerNotches = handle[1]!,
    brakeNotches = handle[2]!;
  if (
    ![powerNotches, brakeNotches, car[1]!, car[3]!].every(Number.isInteger) ||
    powerNotches < 1 ||
    brakeNotches < 1 ||
    car[1]! < 1 ||
    car[0]! <= 0 ||
    car[4]! <= 0
  )
    throw new Error(`${sourceName}: invalid notch/car count or dimensions`);
  const accelerationRecovery: string[] = [];
  const curves = (sections["#acceleration"] ?? [])
    .slice(0, powerNotches)
    .map((row) => {
      const n = row.text.split(",").map(Number);
      const recoverStageOne = options.nativeAccelerationRecovery && n[1] === 0;
      if (n.length !== 5 || !n.every(Number.isFinite) || n.some((x, index) => x <= 0 && !(index === 1 && recoverStageOne)))
        throw new Error(
          `${sourceName}:${row.line}: invalid acceleration curve`,
        );
      if (recoverStageOne) accelerationRecovery.push(`ACCELERATION_RECOVERY: ${sourceName}:${row.line}: zero stage-one acceleration uses OpenBVE's 1 m/s² default; source values retained in provenance.`);
      if (options.nativeAccelerationRecovery && n[3]! < n[2]!) accelerationRecovery.push(`ACCELERATION_RECOVERY: ${sourceName}:${row.line}: stage-two speed ${n[3]} km/h raised to stage-one speed ${n[2]} km/h, matching OpenBVE.`);
      return {
        initialAccelerationMps2: n[0]! / 3.6,
        stageOneAccelerationMps2: recoverStageOne ? 1 : n[1]! / 3.6,
        stageOneSpeedMps: n[2]! / 3.6,
        stageTwoSpeedMps: Math.max(n[2]!, n[3]!) / 3.6,
        exponent: n[4]!,
      };
    });
  if (curves.length !== powerNotches)
    throw new Error(`${sourceName}: missing active acceleration curves`);
  const motorTables = {} as Record<MotorTableName, MotorEntry[]>;
  for (const name of ["p1", "p2", "b1", "b2"] as const) {
    motorTables[name] = (sections[`#motor_${name}`] ?? []).map((row) => {
      const n = row.text.split(",").map(Number);
      if (n.length !== 3 || !n.every(Number.isFinite))
        throw new Error(`${sourceName}:${row.line}: invalid motor table entry`);
      return {
        sampleIndex: roundToEven(n[0]!),
        pitch: Math.max(0, n[1]!) * 0.01,
        gain: Math.pow(Math.max(0, n[2]!) / 128, 0.25),
      };
    });
    if (!motorTables[name].length)
      throw new Error(`${sourceName}: missing #motor_${name}`);
  }
  const mass = car[0]! * car[1]! * 1000 + car[2]! * car[3]! * 1000;
  const acceleration = Math.max(
    ...curves.map((c) =>
      Math.max(c.initialAccelerationMps2, c.stageOneAccelerationMps2),
    ),
  );
  return {
    schemaVersion: 1,
    sourceFormat,
    ...(version ? { sourceFormatVersion } : {}),
    ...(Object.keys(notchDelays).length ? { notchDelays } : {}),
    definition: {
      schemaVersion: 1,
      id: identity?.id ?? "a246",
      name: identity?.name ?? "MTR A246 · Island Line substitute",
      massKg: mass,
      maxPowerNotch: powerNotches,
      maxBrakeNotch: brakeNotches,
      maxTractionForceN: acceleration * mass,
      maxBrakeForceN: (performance[0]! / 3.6) * mass,
      rollingResistanceN: mass * 9.80665 * (performance[3] ?? 0.0025),
      dragCoefficient: performance[4] ?? 1.1,
      maxSpeedMps: 120 / 3.6,
    },
    accelerationCurves: curves,
    powerNotchReduceSteps: handle[3]!,
    cockpit: {
      xMeters: (values(sections["#cockpit"] || !options.cabSectionAlias ? "#cockpit" : "#cab")[0] ?? 0) / 1000,
      yMeters: (values(sections["#cockpit"] || !options.cabSectionAlias ? "#cockpit" : "#cab")[1] ?? 0) / 1000,
      zMeters: (values(sections["#cockpit"] || !options.cabSectionAlias ? "#cockpit" : "#cab")[2] ?? 0) / 1000,
    },
    serviceDecelerationMps2: performance[0]! / 3.6,
    staticFriction: performance[1]!,
    rollingCoefficient: performance[3] ?? 0.0025,
    aerodynamicCoefficient: performance[4] ?? 1.1,
    delays: {
      powerUp: delay[0]!,
      powerDown: delay[1]!,
      brakeUp: delay[2]!,
      brakeDown: delay[3]!,
      motorBrakeUp: sourceFormat === 'OPENBVE' ? (sourceFormatVersion >= 1830 ? delay[4] ?? 0 : 0) : delay[6] ?? delay[4] ?? 0,
      motorBrakeDown: sourceFormat === 'OPENBVE' ? (sourceFormatVersion >= 1830 ? delay[5] ?? 0 : 0) : delay[7] ?? delay[5] ?? 0,
    },
    jerk: {
      powerUp: move[0]! * 0.01,
      powerDown: move[1]! * 0.01,
      brakeUp: move[2]! * 0.01,
      brakeDown: move[3]! * 0.01,
    },
    brake: {
      type: brake[0] as 0 | 1,
      ...(brake[0] === 0 ? { brakePipeNormalPressurePa: (pressure[4] ?? pressure[0]) * 1000 } : {}),
      control: brake[1]!,
      controlSpeedMps: brake[2]! / 3.6,
      servicePressurePa: pressure[0]! * 1000,
      emergencyPressurePa: pressure[1]! * 1000,
      reservoirMinimumPa: pressure[2]! * 1000,
      reservoirMaximumPa: pressure[3]! * 1000,
      cylinderUpPaPerSecond: move[4]! * 1000,
      cylinderDownPaPerSecond: move[5]! * 1000,
    },
    car: {
      sourceFrontCarIsMotorCar: car[5] !== 0,
      frontCarIsMotorCar: car[3] === 0 ? true : car[5] !== 0,
      motorMassKg: car[0]! * 1000,
      motorCars: car[1]!,
      trailerMassKg: car[2]! * 1000,
      trailerCars: car[3]!,
      lengthMeters: car[4]!,
      couplerGapMeters: 0.3,
      axleOffsetMeters: 0.4 * car[4]!,
      widthMeters: car[6] ?? 2.6,
      heightMeters: car[7] ?? 3.6,
      exposedAreaM2: car[9] ?? 0.65 * 2.6 * 3.6,
      unexposedAreaM2: car[10] ?? 0.2 * 2.6 * 3.6,
    },
    devices: {
      atsSn: device[0] === 0 || device[0] === 1,
      atsP: device[0] === 1,
      atc: device[1] === 1 || device[1] === 2,
      emergencyVigilance: device[2] === 1,
      constantSpeed: device[3] === 1,
      holdBrake: device[4] === 1,
      readhesion: device[5]!,
      raw: device,
    },
    motorTables,
    sounds: {
      air: "Air.wav",
      airZero: "AirZero.wav",
      brake: "Brake.wav",
      doorOpen: "DoorOpn.wav",
      doorClose: "DoorCls.wav",
      horn0: "Klaxon0.wav",
      horn1: "Klaxon1.wav",
      horn2: "Klaxon2.wav",
      departure: "Leave.wav",
      loop: "Loop.wav",
      loop2: "Loop2.wav",
      point: "Point.wav",
      run0: "Run0.wav",
      run4: "Run4.wav",
      run5: "Run5.wav",
      ...Object.fromEntries(
        Array.from({ length: 10 }, (_, i) => [`motor${i}`, `Motor${i}.wav`]),
      ),
    },
    diagnostics: [...accelerationRecovery, ...(identity ? [
      "Browser compatibility mode: native plugins, animated cab, external ATS and source panel logic are not executed.",
      "Train.dat acceleration, delays, brake, car mass and motor tables imported; 120km/h simulation boundary is authored.",
    ] : [
      "Selected A246 source has five extra/unused acceleration rows; only configured power notches are active.",
      "Explicit repair: source #CAR front motor flag0 with8motor/0trailer creates a massless unpowered front car in OpenBVE; normalized to flag1 for8powered120t/144m. Raw and normalized native trajectories retained separately.",
      "Default ATS-Sn enabled; ATC/EB disabled. No source route operational beacons; training safety is separately authored.",
      "120km/h simulation boundary is authored; train.dat specifies no maximum speed.",
    ])],
  };
}

export function parsePanelCfg(text: string): ImportedPanel {
  const elements: PanelElement[] = [];
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const line = raw.split(";")[0]!.trim();
    if (!line) continue;
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header)
      elements.push({ type: header[1]!.toLowerCase(), properties: {} });
    else if (line.includes("=")) {
      const index = line.indexOf("=");
      if (!elements.length)
        throw new Error("Panel.cfg: property before section");
      elements[elements.length - 1]!.properties[
        line.slice(0, index).trim().toLowerCase()
      ] = line.slice(index + 1).trim();
    }
  }
  return { schemaVersion: 1, elements };
}

export function accelerationAt(
  curve: AccelerationCurve,
  speedMps: number,
): number {
  const speed = Math.abs(speedMps);
  if (speed <= 0) return curve.initialAccelerationMps2;
  if (speed < curve.stageOneSpeedMps) {
    const t = speed / curve.stageOneSpeedMps;
    return (
      curve.initialAccelerationMps2 * (1 - t) +
      curve.stageOneAccelerationMps2 * t
    );
  }
  if (speed < curve.stageTwoSpeedMps)
    return (curve.stageOneSpeedMps * curve.stageOneAccelerationMps2) / speed;
  return (
    curve.stageOneSpeedMps *
    curve.stageOneAccelerationMps2 *
    curve.stageTwoSpeedMps ** (curve.exponent - 1) *
    speed ** -curve.exponent
  );
}

/** .NET Math.Round's default midpoint rule is significant at table boundaries. */
export function roundToEven(value: number): number {
  const low = Math.floor(value),
    fraction = value - low;
  return fraction === 0.5 ? (low % 2 === 0 ? low : low + 1) : Math.round(value);
}
export interface MotorVoice extends MotorEntry {
  table: MotorTableName;
}
export function selectMotorSounds(
  train: ImportedTrain,
  speedMps: number,
  motorAccelerationMps2: number,
): MotorVoice[] {
  if (motorAccelerationMps2 === 0) return [];
  const names: MotorTableName[] =
    motorAccelerationMps2 > 0 ? ["p1", "p2"] : ["b1", "b2"];
  const max =
    motorAccelerationMps2 > 0
      ? Math.max(
          ...train.accelerationCurves.map((c) =>
            Math.max(c.initialAccelerationMps2, c.stageOneAccelerationMps2),
          ),
        )
      : train.serviceDecelerationMps2;
  return names.flatMap((table) => {
    const entries = train.motorTables[table],
      entry =
        entries[
          Math.min(entries.length - 1, roundToEven(Math.abs(speedMps) * 18))
        ];
    return !entry || entry.sampleIndex < 0
      ? []
      : [
          {
            ...entry,
            table,
            gain: entry.gain * (Math.abs(motorAccelerationMps2) / max) ** 0.25,
          },
        ];
  });
}
