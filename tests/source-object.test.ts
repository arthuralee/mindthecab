import { describe, expect, it } from 'vitest';
import { parseB3d } from '../src/import/b3d';
import { decodePng } from '../src/import/png';
import { encodePng } from '../src/import/image';
import { parseAnimatedParts, compileAnimatedState } from '../src/import/animated';
import { toGltf } from '../src/import/gltf';
describe('source object adapters share modern meshes and textures', () => {
    it('converts CSV object vocabulary without changing coordinates or material bindings', () => {
        const [mesh] = parseB3d('CreateMeshBuilder,\nAddVertex,0,0,0\nAddVertex,1,0,0\nAddVertex,0,1,0\nAddFace2,0,1,2\nSetColor,255,128,0,255\nLoadTexture,panel.png\nSetTextureCoordinates,1,.5,1\nGenerateNormals,', 'source.csv');
        expect(mesh.vertices[1].uv).toEqual([.5, 1]);
        expect(mesh.faces[0].material.texture).toBe('panel.png');
        expect(mesh.faces[0].doubleSided).toBe(true);
        expect((toGltf([mesh], () => '/content/test.png').json.images as {
            uri: string;
        }[])[0].uri).toBe('/content/test.png');
    });
    it('supports cube half dimensions and all-builder transforms with inverse normals', () => {
        const meshes = parseB3d('CreateMeshBuilder\nCube,1,2,3\nCreateMeshBuilder\nAddVertex,1,0,0,1,0,0\nScaleAll,-2,1,1\nTranslateAll,5,0,0', 'source.csv');
        expect(meshes[0].vertices[0].position).toEqual([7, -2, -3]);
        expect(meshes[0].faces[0].indices).toEqual([3, 2, 1, 0]);
        expect(meshes[1].vertices[0].position).toEqual([3, 0, 0]);
        expect(meshes[1].vertices[0].normal).toEqual([-1, 0, 0]);
    });
    it('retains native PNG alpha through RGBA normalization', () => {
        const pixels = new Uint8Array([12, 34, 56, 0, 90, 100, 110, 128, 20, 30, 40, 255]);
        const decoded = decodePng(encodePng({ width: 3, height: 1, pixels }));
        expect(decoded).toEqual({ width: 3, height: 1, pixels });
        expect(() => decodePng(new Uint8Array(20))).toThrow('signature');
    });
    it('rejects unsupported required object commands rather than losing geometry', () => {
        expect(() => parseB3d('CreateMeshBuilder\nImaginaryCommand,1', 'source.csv')).toThrow('unsupported required');
    });
});
describe('build-time animated state compilation', () => {
    const part = (expression: string) => parseAnimatedParts(`[Object]\nStates=red.csv,yellow.csv,green.csv\nStateFunction=${expression}`, 'signal.animated')[0];
    it('preserves native section rounding and constant red divide-by-zero semantics', () => {
        expect(compileAnimatedState(part('section / 4'), { visualState: 2, clearAspect: 4 })).toBe(1);
        expect(compileAnimatedState(part('section / 2'), { visualState: 2, clearAspect: 4 })).toBe(2);
        expect(compileAnimatedState(part('section / 0'), { visualState: 2, clearAspect: 4 })).toBe(0);
    });
    it('requires the exact reviewed timer expression and native 4.53-second rounding threshold', () => {
        const timed = part('if[trackDistance>55 | section==0, 0, min[value + 0.5*delta/1.51, 2]]');
        expect(compileAnimatedState(timed, { visualState: 0, clearAspect: 4, timer: { distanceMeters: 55, secondsToClear: 4.53 } })).toBe(0);
        expect(compileAnimatedState(timed, { visualState: 2, clearAspect: 4, timer: { distanceMeters: 55, secondsToClear: 4.53 } })).toBe(2);
        expect(() => compileAnimatedState(timed, { visualState: 2, clearAspect: 4, timer: { distanceMeters: 40, secondsToClear: 4.53 } })).toThrow('Unreviewed');
        expect(() => compileAnimatedState(timed, { visualState: 2, clearAspect: 4, timer: { distanceMeters: 55, secondsToClear: 6.04 } })).toThrow('Unreviewed');
        expect(() => compileAnimatedState(part('pluginState[0]'), { clearAspect: 4 })).toThrow('Unreviewed');
    });
});
