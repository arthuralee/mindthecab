import {describe, it, expect, vi} from 'vitest';
import {Color3, Constants, MeshBuilder, NullEngine, PBRMaterial, Scene, TransformNode, Vector3} from '@babylonjs/core';
import {cloneSceneryGlowMaterial, freezeSceneryPlacement} from '../src/client/sceneryPlacement';

describe('scenery preparation cost', () => {
    it('restores the dirty mechanism after a failed clone and preserves an existing block', () => {
        const engine = new NullEngine(), scene = new Scene(engine);
        try {
            const source = new PBRMaterial('source', scene);
            vi.spyOn(source, 'clone').mockImplementation(() => {throw new Error('clone failed');});
            expect(() => cloneSceneryGlowMaterial(source, 'failed')).toThrow('clone failed');
            expect(scene.blockMaterialDirtyMechanism).toBe(false);
            scene.blockMaterialDirtyMechanism = true;
            expect(() => cloneSceneryGlowMaterial(source, 'failed')).toThrow('clone failed');
            expect(scene.blockMaterialDirtyMechanism).toBe(true);
        } finally {engine.dispose();}
    });
    it('preserves glow material and plugin properties without rescanning unrelated meshes for every copied setter', () => {
        const engine = new NullEngine(), scene = new Scene(engine);
        try {
            const mesh = MeshBuilder.CreateBox('unrelated', {}, scene);
            const source = new PBRMaterial('source glow', scene);
            source.unlit = true; source.metallic = .2; source.roughness = .7;
            source.emissiveColor = new Color3(.2, .8, .1);
            source.alpha = .6; source.alphaMode = Constants.ALPHA_ADD;
            source.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
            source.disableDepthWrite = true; source.clearCoat.isEnabled = true;
            source.metadata = {gltf: {extras: {sourceGlow: {halfDistanceMeters: 100, exponent: 2}}}};
            const scans = vi.spyOn(mesh.subMeshes![0], 'getMaterial');
            const clone = cloneSceneryGlowMaterial(source, 'placed glow');
            expect(scans.mock.calls.length).toBeLessThanOrEqual(2);
            expect(scene.blockMaterialDirtyMechanism).toBe(false);
            expect(clone.blockDirtyMechanism).toBe(false);
            expect(clone).not.toBe(source);
            for (const property of ['unlit', 'metallic', 'roughness', 'alpha', 'alphaMode', 'transparencyMode', 'disableDepthWrite', 'metadata'] as const) {
                expect(clone[property]).toEqual(source[property]);
            }
            expect(clone.emissiveColor).toEqual(source.emissiveColor);
            expect(clone.clearCoat.isEnabled).toBe(true);
            clone.alpha = .3;
            expect(source.alpha).toBe(.6);
            const later = new PBRMaterial('later material', scene);
            expect(later.blockDirtyMechanism).toBe(false);
        } finally {engine.dispose();}
    });

    it('caches static matrices while bound platform doors and their children still move', () => {
        const engine = new NullEngine(), scene = new Scene(engine);
        try {
            const root = new TransformNode('placed', scene);
            root.position.set(10, 2, 40); root.rotation.y = .3;
            const wall = MeshBuilder.CreateBox('wall', {}, scene); wall.parent = root;
            const door = new TransformNode('door', scene); door.parent = root;
            const pane = MeshBuilder.CreateBox('pane', {}, scene); pane.parent = door;
            const beforeWall = wall.computeWorldMatrix(true).clone();
            const beforePane = pane.computeWorldMatrix(true).getTranslation().clone();
            freezeSceneryPlacement(root, new Set([door]));
            expect(root.isWorldMatrixFrozen).toBe(true);
            expect(wall.isWorldMatrixFrozen).toBe(true);
            expect(door.isWorldMatrixFrozen).toBe(false);
            expect(pane.isWorldMatrixFrozen).toBe(false);
            expect(wall.getWorldMatrix().equals(beforeWall)).toBe(true);
            door.position.x = 1;
            const expected = Vector3.TransformNormal(new Vector3(1, 0, 0), root.getWorldMatrix());
            expect(pane.computeWorldMatrix(true).getTranslation().subtract(beforePane).subtract(expected).length()).toBeLessThan(1e-6);
        } finally {engine.dispose();}
    });
});
