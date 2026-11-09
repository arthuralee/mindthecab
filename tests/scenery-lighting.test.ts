import {describe, it, expect, vi} from 'vitest';
import {FreeCamera, HemisphericLight, MeshBuilder, NullEngine, Scene, SpotLight, Vector3} from '@babylonjs/core';
import {createSceneEnvironment} from '../src/client/sceneEnvironment';
import {configureSceneryLightLayers, markSavedScenery} from '../src/client/sceneryLighting';
import {validateScenery, type HeadlightSettings, type ScenerySettings} from '../src/content/scenery';
import type {TrackSample} from '../src/core/contracts';

describe('streamed scenery lighting', () => {
    it('keeps original and saved PBR lighting separate for newly streamed meshes and instances', () => {
        const engine = new NullEngine(), scene = new Scene(engine);
        try {
            const camera = new FreeCamera('cab', Vector3.Zero(), scene);
            const legacy = new HemisphericLight('source', Vector3.Up(), scene);
            const saved = new HemisphericLight('saved daylight', Vector3.Up(), scene);
            configureSceneryLightLayers(legacy, [saved]);
            const source = MeshBuilder.CreateBox('source', {}, scene);
            const pbr = MeshBuilder.CreateBox('saved', {}, scene);
            const instance = pbr.createInstance('saved instance');
            markSavedScenery(pbr); markSavedScenery(instance);
            for (const mesh of [pbr, instance]) {
                expect(legacy.canAffectMesh(mesh)).toBe(false);
                expect(saved.canAffectMesh(mesh)).toBe(true);
                expect(mesh.lightSources).toEqual([saved]);
                expect(mesh.layerMask & camera.layerMask).not.toBe(0);
            }
            expect(legacy.canAffectMesh(source)).toBe(true);
            expect(saved.canAffectMesh(source)).toBe(false);
            expect(source.lightSources).toEqual([legacy]);
            expect(legacy.includedOnlyMeshes).toHaveLength(0);
            expect(saved.includedOnlyMeshes).toHaveLength(0);
        } finally { engine.dispose(); }
    });

    it('does not rescan retained meshes when a station jump disposes old scenery', () => {
        const engine = new NullEngine(), scene = new Scene(engine);
        try {
            const legacy = new HemisphericLight('source', Vector3.Up(), scene);
            const saved = new HemisphericLight('saved daylight', Vector3.Up(), scene);
            configureSceneryLightLayers(legacy, [saved]);
            const retained = MeshBuilder.CreateBox('retained', {}, scene);
            const old = Array.from({length: 100}, (_, index) => {
                const mesh = MeshBuilder.CreateBox(`old ${index}`, {}, scene);
                if (index % 2) markSavedScenery(mesh);
                return mesh;
            });
            const resync = vi.spyOn(retained, '_resyncLightSource');
            for (const mesh of old) mesh.dispose();
            expect(resync).not.toHaveBeenCalled();
            expect(scene.meshes).toEqual([retained]);
        } finally { engine.dispose(); }
    });
});

const beam: HeadlightSettings = {
    heightMeters: 1.4, lateralMeters: .2, intensity: 240, rangeMeters: 55,
    color: [1, .97, .91], innerAngleRadians: .45, outerAngleRadians: .7, dipRadians: Math.PI / 18,
};
const environment: ScenerySettings = {
    clearColor: [0, 0, 0], fog: {density: .01, color: [0, 0, 0]}, farClipMeters: 180,
    lighting: {
        direction: [0, 1, 0], diffuse: [1, 1, 1], ground: [0, 0, 0],
        default: {ambient: .1, pointIntensity: 0, pointColor: [1, 1, 1], lateralMeters: 0},
        zones: [{id: 'stop', name: 'Stop', startMeters: 20, endMeters: 40, ambient: .3, pointIntensity: 0, pointColor: [1, 1, 1], lateralMeters: 0}],
        rig: {offsetsMeters: [], heightMeters: 1.4, rangeMeters: 20, startMeters: 0, endMeters: 50},
        headlight: beam,
    },
};

it('mounts the beam at the train front through a turn and grade independently of the cab and station zone', () => {
    const engine = new NullEngine(), scene = new Scene(engine);
    try {
        const camera = new FreeCamera('cab', Vector3.Zero(), scene);
        const sample = vi.fn((distanceMeters: number): TrackSample => distanceMeters === 0 ? {
            distanceMeters, position: {x: 0, y: 0, z: 0}, tangent: {x: 0, y: 0, z: 1},
            headingRadians: 0, pitchRadians: 0, gradient: 0, segmentId: 'flat',
        } : {
            distanceMeters, position: {x: 20, y: 4, z: 30}, tangent: {x: Math.sqrt(3) / 2, y: .5, z: 0},
            headingRadians: Math.PI / 2, pitchRadians: Math.PI / 6, gradient: 1 / Math.sqrt(3), segmentId: 'turn',
        });
        const rig = createSceneEnvironment(scene, camera, environment, sample);
        const lamp = scene.lights.find(light => light instanceof SpotLight)!;
        expect(lamp.shadowEnabled).toBe(false);
        rig.render(0);
        expect(lamp.position.asArray()).toEqual([.2, 1.4, 0]);
        camera.position.set(-4, 3, -8);
        camera.rotation.y = -Math.PI / 2;
        rig.render(25);
        expect(sample.mock.calls).toEqual([[0], [25]]);
        expect(lamp.position.x).toBeCloseTo(19.3);
        expect(lamp.position.y).toBeCloseTo(5.212436);
        expect(lamp.position.z).toBeCloseTo(29.8);
        expect(lamp.direction.x).toBeCloseTo(.939693);
        expect(lamp.direction.y).toBeCloseTo(.34202);
        expect(lamp.direction.z).toBeCloseTo(0);
        expect(rig.resources()).toMatchObject({zone: 'Stop', lamps: [], headlight: {intensity: 240}});
    } finally { engine.dispose(); }
});

it('validates the optional beam without requiring it in older scenery packages', () => {
    const {headlight, ...legacyLighting} = environment.lighting;
    expect(() => validateScenery({...environment, lighting: legacyLighting})).not.toThrow();
    expect(() => validateScenery(environment)).not.toThrow();
    for (const invalid of [{rangeMeters: Infinity}, {innerAngleRadians: beam.outerAngleRadians}, {dipRadians: -.1}]) {
        expect(() => validateScenery({...environment, lighting: {...legacyLighting, headlight: {...beam, ...invalid}}}))
            .toThrow('Invalid authored train headlight');
    }
});
