import {describe, it, expect, vi} from 'vitest';
import {FreeCamera, HemisphericLight, MeshBuilder, NullEngine, Scene, Vector3} from '@babylonjs/core';
import {configureSceneryLightLayers, markSavedScenery} from '../src/client/sceneryLighting';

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
