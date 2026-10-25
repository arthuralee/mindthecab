import { afterAll, describe, expect, it, vi } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3, VertexBuffer } from '@babylonjs/core';
import { artCabNeedleRadians, artCabReadings, createArtCab } from '../tools/remaster/study/artCab';
import type { CabState } from '../src/client/cab';

const initial: CabState = { speedMps: 0, doorsOpen: false, brakeCylinderPressurePa: 0,
    mainReservoirPressurePa: 780000, powerNotch: 0, brakeNotch: 0, emergencyBrake: false };

describe('dimensional cab instrument calibration', () => {
    it('converts the simulation SI units independently for all three physical needles', () => {
        const reading = artCabReadings({ ...initial, speedMps: 20, brakeCylinderPressurePa: 320000 });
        expect(reading.speedKmh).toBe(72);
        expect(reading.brakeCylinderKpa).toBe(320);
        expect(reading.mainReservoirKpa).toBe(780);
        // On a 120 km/h dial 60 points straight up; 30 and 90 are symmetric.
        expect(artCabNeedleRadians(60, 120)).toBeCloseTo(0);
        expect(artCabNeedleRadians(30, 120)).toBeCloseTo(-artCabNeedleRadians(90, 120));
        expect(artCabNeedleRadians(0, 120)).toBeCloseTo(130 * Math.PI / 180);
        expect(artCabNeedleRadians(120, 120)).toBeCloseTo(-130 * Math.PI / 180);
        expect(artCabNeedleRadians(-1, 120)).toBe(artCabNeedleRadians(0, 120));
        expect(artCabNeedleRadians(500, 120)).toBe(artCabNeedleRadians(120, 120));
    });
    it('gives braking and emergency their physical controller detents and exposes only supported lamps', () => {
        expect(artCabReadings({ ...initial, powerNotch: 3 }).handleRadians).toBeGreaterThan(0);
        expect(artCabReadings({ ...initial, powerNotch: 3, brakeNotch: 2 }).handleRadians).toBeLessThan(0);
        const emergency = artCabReadings({ ...initial, powerNotch: 3, brakeNotch: 3, emergencyBrake: true, doorsOpen: true });
        expect(emergency.handleRadians).toBeLessThan(artCabReadings({ ...initial, brakeNotch: 3 }).handleRadians);
        expect(emergency.emergencyBrake).toBe(true);
        expect(emergency.doorsClosed).toBe(false);
    });
});

// NullEngine needs a canvas backing store for generated dial textures. Drawing itself is checked
// in the browser; this stub lets the real Babylon node/material lifecycle run without a GPU.
const canvasContext = new Proxy({ createRadialGradient: () => ({ addColorStop() {} }) }, {
    get(target, property) { return property in target ? target[property as keyof typeof target] : () => {}; },
    set() { return true; },
});
vi.stubGlobal('OffscreenCanvas', class {
    constructor(public width: number, public height: number) {}
    getContext() { return canvasContext; }
});
afterAll(() => vi.unstubAllGlobals());

describe('dimensional cab scene ownership and live controls', () => {
    it('updates physical nodes from real state, follows the camera, and releases every owned resource', () => {
        const engine = new NullEngine();
        const scene = new Scene(engine);
        const camera = new FreeCamera('test route camera', new Vector3(2, 3, 4), scene);
        camera.fov = Math.PI / 4;
        camera.rotation.set(.19, 1.1, 0);
        const originalPosition = camera.position.clone(), originalRotation = camera.rotation.clone();
        const cab = createArtCab(scene, camera);
        const ownedMeshes = [...scene.meshes];
        expect(ownedMeshes.length).toBeGreaterThan(100);
        expect(ownedMeshes.every(mesh => mesh.isDescendantOf(camera))).toBe(true);
        expect(scene.lights.every(light => light.parent?.isDescendantOf(camera))).toBe(true);
        expect(scene.lights.every(light => light.includedOnlyMeshes.length === ownedMeshes.length)).toBe(true);
        const count = cab.resources();
        cab.render({ ...initial, speedMps: 20, brakeCylinderPressurePa: 320000, brakeNotch: 2 });
        expect(scene.getTransformNodeByName('art cab / speed primary needle')?.rotation.z).toBeCloseTo(artCabNeedleRadians(72, 120));
        expect(scene.getTransformNodeByName('art cab / pressure primary needle')?.rotation.z).toBeCloseTo(artCabNeedleRadians(320, 1000));
        expect(scene.getTransformNodeByName('art cab / main reservoir needle')?.rotation.z).toBeCloseTo(artCabNeedleRadians(780, 1000));
        const blade = scene.getMeshByName('art cab / speed primary needle blade')!;
        // Verify the actual front face, not just an invisible transform's rotation. Babylon's
        // left-handed front normal must point toward the eye, and lie in front of the dial.
        expect(blade.getVerticesData(VertexBuffer.NormalKind)![2]).toBeLessThan(0);
        expect(blade.getVerticesData(VertexBuffer.PositionKind)).toHaveLength(36);
        expect(scene.getTransformNodeByName('art cab / speed primary needle')!.position.z).toBeLessThan(scene.getMeshByName('art cab / speed recessed face')!.position.z);
        for (const name of ['speed', 'pressure']) {
            const face = scene.getMeshByName(`art cab / ${name} recessed face`)!;
            const positions = face.getVerticesData(VertexBuffer.PositionKind)!;
            face.computeWorldMatrix(true);
            const bottomEdges: number[] = [];
            for (let i = 0; i < positions.length; i += 3) {
                const world = Vector3.TransformCoordinates(new Vector3(positions[i], positions[i + 1], positions[i + 2]), face.getWorldMatrix());
                const eye = Vector3.TransformCoordinates(world, camera.getViewMatrix());
                bottomEdges.push(.5 - .5 * eye.y / (eye.z * Math.tan(camera.fov / 2)));
            }
            // Leave room for the compact desktop controls; both full scales remain in view.
            expect(Math.max(...bottomEdges)).toBeLessThan(.95);
        }
        expect(scene.getTransformNodeByName('art cab / combined power brake handle')?.rotation.y).toBeLessThan(0);
        expect(scene.getMaterialByName('art cab / doors proved lens')?.getClassName()).toBe('StandardMaterial');
        cab.setEnabled(false);
        expect(ownedMeshes.every(mesh => !mesh.isEnabled())).toBe(true);
        cab.setEnabled(true);
        cab.render({ ...initial, emergencyBrake: true, doorsOpen: true });
        expect(cab.resources()).toEqual(count);
        expect(camera.position.equals(originalPosition)).toBe(true);
        expect(camera.rotation.equals(originalRotation)).toBe(true);
        cab.dispose(); cab.dispose();
        expect(scene.meshes).toHaveLength(0);
        expect(scene.lights).toHaveLength(0);
        expect(scene.textures).toHaveLength(0);
        expect(cab.resources().enabled).toBe(false);
        scene.dispose(); engine.dispose();
    });
});
