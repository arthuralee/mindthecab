import { describe, expect, it } from 'vitest';
import { FreeCamera, HemisphericLight, MeshBuilder, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { ART_WORLD_BOUNDS, createArtWorld } from '../tools/remaster/study/artWorld';
import type { TrackSample } from '../src/core/contracts';

function track(distance: number): TrackSample {
    const heading = .3, pitch = .025;
    return { position: { x: 110 + Math.sin(heading) * distance, y: distance * Math.sin(pitch), z: 200 + Math.cos(heading) * distance }, tangent: { x: Math.sin(heading), y: Math.sin(pitch), z: Math.cos(heading) }, headingRadians: heading, pitchRadians: pitch, gradient: .025, segmentId: 'test', distanceMeters: distance };
}

describe('bounded art environment', () => {
    it('follows sampled route, bounds rendering resources, and isolates enable/disposal from baseline scene', () => {
        const engine = new NullEngine(), scene = new Scene(engine);
        const baseline = MeshBuilder.CreateBox('baseline', {}, scene);
        const baselineLight = new HemisphericLight('baseline light', Vector3.Up(), scene);
        const camera = new FreeCamera('baseline camera', new Vector3(1, 2, 3), scene);
        const initialColor = scene.clearColor.clone(), cameraPosition = camera.position.clone();
        const calls: number[] = [];
        const world = createArtWorld(scene, distance => { calls.push(distance); return track(distance); });
        const resources = world.resources();
        expect(resources.meshes).toBeLessThan(350);
        expect(resources.vertices).toBeLessThan(300_000);
        expect(resources.triangles).toBeLessThan(150_000);
        expect(resources.lights).toBe(4);
        expect(resources.decodedTextureBytes).toBe(786432);
        expect(scene.meshes.filter(mesh => mesh.name.startsWith('art/')).every(mesh => {
            const positions = mesh.getVerticesData('position')!;
            return positions.every(Number.isFinite) && mesh.getIndices()!.every(index => index >= 0 && index < positions.length / 3);
        })).toBe(true);
        const lining = scene.meshes.find(mesh => mesh.name === 'art/concrete/section-10')!;
        expect(lining.material!.backFaceCulling).toBe(true);
        const lp = lining.getVerticesData('position')!, ln = lining.getVerticesData('normal')!, li = lining.getIndices()!;
        const interiorCamera = new Vector3(track(650).position.x, track(650).position.y + 2.5, track(650).position.z);
        let incorrectlyWoundFaces = 0, interiorRoofFaces = 0;
        for (let i = 0; i < li.length; i += 3) {
            const a = Vector3.FromArray(lp, li[i] * 3), b = Vector3.FromArray(lp, li[i + 1] * 3), c = Vector3.FromArray(lp, li[i + 2] * 3);
            const cross = Vector3.Cross(b.subtract(a), c.subtract(a));
            const normal = Vector3.FromArray(ln, li[i] * 3);
            // Babylon's default LH front faces have triangle cross products opposite their outward normals.
            if (Vector3.Dot(cross, normal) >= 0) incorrectlyWoundFaces++;
            const centroid = a.add(b).add(c).scale(1 / 3);
            if (centroid.y > track(650).position.y + 3.3) {
                interiorRoofFaces++;
                expect(Vector3.Dot(cross, interiorCamera.subtract(centroid))).toBeLessThan(0);
            }
        }
        expect(incorrectlyWoundFaces).toBe(0);
        expect(interiorRoofFaces).toBeGreaterThan(0);
        expect(Math.min(...calls)).toBeGreaterThanOrEqual(ART_WORLD_BOUNDS.start - 1);
        expect(Math.max(...calls)).toBeLessThanOrEqual(ART_WORLD_BOUNDS.end);
        const rail = scene.meshes.find(mesh => mesh.name === 'art/rail/section-2')!;
        const bounds = rail.getBoundingInfo().boundingBox;
        const origin = track(450).position;
        expect(bounds.minimum.x).toBeLessThan(origin.x);
        expect(bounds.maximum.x).toBeGreaterThan(origin.x);
        expect(bounds.minimum.y).toBeGreaterThan(9); // non-zero grade is preserved
        world.setEnabled(false);
        expect(scene.meshes.filter(mesh => mesh.name.startsWith('art/')).every(mesh => !mesh.isEnabled())).toBe(true);
        expect(scene.lights.filter(light => light.name.startsWith('art/')).every(light => !light.isEnabled())).toBe(true);
        expect(baseline.isEnabled()).toBe(true);
        expect(baselineLight.isEnabled()).toBe(true);
        world.setEnabled(true); world.render(610);
        expect(scene.clearColor.equals(initialColor)).toBe(true);
        expect(camera.position.equals(cameraPosition)).toBe(true);
        world.dispose();
        expect(scene.meshes).toEqual([baseline]);
        expect(scene.lights).toEqual([baselineLight]);
        expect(scene.materials.filter(material => material.name.startsWith('art/'))).toHaveLength(0);
        expect(scene.textures.filter(texture => texture.name.startsWith('art/'))).toHaveLength(0);
        engine.dispose();
    });
});
