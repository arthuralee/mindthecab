import { describe, expect, it } from "vitest";
import {
  accelerationAt,
  parsePanelCfg,
  parseTrainDat,
  roundToEven,
  selectMotorSounds,
} from "../src/import/train";
import { a246Characteristics } from "./fixtures/a246-characteristics";

describe("selected A246 BVE2060000 import", () => {
  it('retains versioned OpenBVE per-notch delays without treating locomotive delays as electric braking',()=>{
    const source=a246Characteristics.replace('BVE2060000','OPENBVE1534').replace(/#DELAY[\s\S]*?#MOVE/,'#DELAY\n0.5,0.1,0\n0.2,0.05\n0.4,0.1\n0.3\n7\n8\n#MOVE');
    const t=parseTrainDat(source);
    expect(t.sourceFormat).toBe('OPENBVE');expect(t.sourceFormatVersion).toBe(1534);
    expect(t.notchDelays).toEqual({powerUp:[.5,.1,0],powerDown:[.2,.05],brakeUp:[.4,.1]});
    expect(t.delays).toEqual({powerUp:.5,powerDown:.2,brakeUp:.4,brakeDown:.3,motorBrakeUp:0,motorBrakeDown:0});
    const later=parseTrainDat(source.replace('OPENBVE1534','OPENBVE15311'));
    expect(later.sourceFormatVersion).toBe(15311);expect(later.delays.motorBrakeUp).toBe(7);expect(later.delays.motorBrakeDown).toBe(8);
    expect(()=>parseTrainDat(source.replace('0.5,0.1,0','0.5,NaN,0'),'notches.dat')).toThrow(/notches.dat:10: #delay/);
    expect(()=>parseTrainDat(source.replace('0.5,0.1,0','0.5,-1,0'))).toThrow('nonnegative');
  });
  it('uses native scalar delay parsing for unversioned OpenBVE rather than inventing a version',()=>{
    const t=parseTrainDat(a246Characteristics.replace('BVE2060000','OPENBVE').replace('#DELAY\n0.1','#DELAY\n0.7,0,0'));
    expect(t.delays.powerUp).toBe(.7);expect(t.notchDelays).toBeUndefined();expect(t.sourceFormatVersion).toBeUndefined();
    expect(t.delays.motorBrakeUp).toBe(0);
  });
  it("retains BVE2000000 physics and direct acceleration exponents without rewriting its source header", () => {
    const modern = parseTrainDat(a246Characteristics);
    const old = parseTrainDat(a246Characteristics.replace("BVE2060000", "BVE2000000"));
    expect(old.sourceFormat).toBe("BVE2000000");
    expect({...old, sourceFormat: modern.sourceFormat}).toEqual(modern);
    expect(old.accelerationCurves[2]!.exponent).toBe(4);
  });
  it("converts source units/defaults and preserves configured systems", () => {
    const t = parseTrainDat(a246Characteristics);
    expect(t.definition.massKg).toBe(120000);
    expect(t.definition.maxPowerNotch).toBe(3);
    expect(t.definition.maxBrakeNotch).toBe(3);
    expect(t.car.lengthMeters).toBe(18);
    expect(t.car.sourceFrontCarIsMotorCar).toBe(false);
    expect(t.car.frontCarIsMotorCar).toBe(true);
    expect(t.cockpit).toEqual({ xMeters: 0.73, yMeters: 2.5, zMeters: -0.7 });
    expect(t.brake.servicePressurePa).toBe(320000);
    expect(t.delays).toEqual({
      powerUp: 0.1,
      powerDown: 0.1,
      brakeUp: 0.5,
      brakeDown: 0,
      motorBrakeUp: 0.5,
      motorBrakeDown: 0.5,
    });
    expect(t.jerk).toEqual({
      powerUp: 1,
      powerDown: 1,
      brakeUp: 3,
      brakeDown: 3,
    });
    expect(t.devices.atsSn).toBe(true);
    expect(t.devices.atc).toBe(false);
    expect(t.devices.constantSpeed).toBe(true);
  });
  it("recovers a zero stage-one acceleration with the native SI default only when enabled", () => {
    const source = a246Characteristics.replace("4.8,4.8,65,65,4", "4.8,0,130,22,1");
    expect(() => parseTrainDat(source, "source.dat")).toThrow(/invalid acceleration curve/);
    const recovered = parseTrainDat(source, "source.dat", undefined, {nativeAccelerationRecovery: true});
    const curve = recovered.accelerationCurves[2]!;
    expect(curve).toEqual({initialAccelerationMps2: 4.8/3.6, stageOneAccelerationMps2: 1, stageOneSpeedMps: 130/3.6, stageTwoSpeedMps: 130/3.6, exponent: 1});
    expect(accelerationAt(curve, 65/3.6)).toBeCloseTo((4.8/3.6+1)/2, 12);
    expect(accelerationAt(curve, 260/3.6)).toBeCloseTo(.5, 12);
    expect(recovered.diagnostics.filter(d=>d.startsWith('ACCELERATION_RECOVERY:'))).toHaveLength(2);
    expect(() => parseTrainDat(source.replace("4.8,0,130", "4.8,-1,130"), "source.dat", undefined, {nativeAccelerationRecovery: true})).toThrow(/invalid acceleration curve/);
    expect(parseTrainDat(a246Characteristics, "source.dat", undefined, {nativeAccelerationRecovery: true})).toEqual(parseTrainDat(a246Characteristics, "source.dat"));
  });
  it("matches independent analytic acceleration stages from pinned OpenBVE formula", () => {
    const t = parseTrainDat(a246Characteristics),
      curve = t.accelerationCurves[2]!;
    expect(accelerationAt(curve, 0)).toBeCloseTo(4 / 3, 12);
    expect(accelerationAt(curve, 10)).toBeCloseTo(4 / 3, 12);
    expect(accelerationAt(curve, 130 / 3.6)).toBeCloseTo(4 / 3 / 16, 12);
    const distinct = {
      initialAccelerationMps2: 1,
      stageOneAccelerationMps2: 2,
      stageOneSpeedMps: 10,
      stageTwoSpeedMps: 20,
      exponent: 2,
    };
    expect(accelerationAt(distinct, 5)).toBe(1.5);
    expect(accelerationAt(distinct, 15)).toBeCloseTo(4 / 3, 12);
    expect(accelerationAt(distinct, 40)).toBe(0.25);
  });
  it("uses source nearest-even 0.2km/h steps and nonlinear pitch/gain, not invented interpolation", () => {
    const t = parseTrainDat(a246Characteristics);
    expect([0.5, 1.5, 2.5, 3.5].map(roundToEven)).toEqual([0, 2, 2, 4]);
    const first = selectMotorSounds(t, 0.5 / 18, 4 / 3);
    expect(first.map((x) => x.sampleIndex)).toEqual([0, 0]);
    expect(first[0]!.pitch).toBe(0.5);
    expect(first[0]!.gain).toBeCloseTo((80 / 128) ** 0.25, 12);
    const next = selectMotorSounds(t, 1.5 / 18, 4 / 3);
    expect(next[0]!.sampleIndex).toBe(2);
    expect(next[0]!.pitch).toBe(1.5);
    expect(next[0]!.gain).toBeCloseTo((32 / 128) ** 0.25, 12);
    expect(
      selectMotorSounds(t, 100, -t.serviceDecelerationMps2)[0]!.sampleIndex,
    ).toBe(6);
    expect(selectMotorSounds(t, 10, 0)).toEqual([]);
  });
  it("rejects malformed active data with source location while ignoring inactive extra curves", () => {
    expect(() =>
      parseTrainDat(
        a246Characteristics.replace("4.8,4.8,65,65,4", "NaN,4.8,65,65,4"),
        "broken.dat",
      ),
    ).toThrow(/broken.dat:5/);
    expect(() =>
      parseTrainDat(a246Characteristics.replace("BVE2060000", "OPENBVE99999")),
    ).toThrow(/expected selected/);
    expect(() =>
      parseTrainDat(a246Characteristics.replace("320\n350", "-1\n350")),
    ).toThrow(/negative/);
    expect(() =>
      parseTrainDat(
        a246Characteristics.replace(
          "4.8,4.8,65,65,4",
          "4.8,4.8,65,65,4\n0,0,0,0,1",
        ),
      ),
    ).not.toThrow();
  });
  it("keeps repeated panel sections and native image references", () => {
    const panel = parsePanelCfg(
      "[panel]\nBackground=panel\n[PressureMeter]\nUpperHand=MR:197,197,197\n[PressureMeter]\nLowerHand=BC:197,197,197",
    );
    expect(panel.elements.map((x) => x.type)).toEqual([
      "panel",
      "pressuremeter",
      "pressuremeter",
    ]);
    expect(panel.elements[1]!.properties.upperhand).toBe("MR:197,197,197");
  });
});
