import { describe, expect, it } from 'vitest';
import { parseB3d, combineLegacyMeshes } from '../src/import/b3d';
import { decodePng } from '../src/import/png';
import { encodePng } from '../src/import/image';
import { parseAnimatedParts, compileAnimatedState, transformAnimatedPart } from '../src/import/animated';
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
    it('bakes native constant rotations before translation and rotates normals without moving them', () => {
        const source = parseAnimatedParts('[Object]\nPosition=3,4,5\nRotateYFunction=1.5707963267948966\nStates=counter.b3d', 'counter.animated')[0];
        const meshes = parseB3d('CreateMeshBuilder\nAddVertex,1,0,0,1,0,0', 'counter.csv');
        transformAnimatedPart(meshes, source);
        expect(meshes[0].vertices[0].position[0]).toBeCloseTo(3);
        expect(meshes[0].vertices[0].position[1]).toBeCloseTo(4);
        expect(meshes[0].vertices[0].position[2]).toBeCloseTo(4);
        expect(meshes[0].vertices[0].normal![0]).toBeCloseTo(0);
        expect(meshes[0].vertices[0].normal![2]).toBeCloseTo(-1);
        const nested = parseAnimatedParts('[Object]\nPosition=-3,-4,-5\nRotateXFunction=0\nRotateYFunction=-1.5707963267948966\nRotateZFunction=0\nStates=inner.animated', 'outer.animated')[0];
        transformAnimatedPart(meshes, nested);
        expect(meshes[0].vertices[0].position[0]).toBeCloseTo(-7);
        expect(meshes[0].vertices[0].position[1]).toBeCloseTo(0);
        expect(meshes[0].vertices[0].position[2]).toBeCloseTo(-2);
        expect(meshes[0].vertices[0].normal![0]).toBeCloseTo(1);
    });
    it('preserves literal source rotations while rejecting scripts and unsupported axes', () => {
        for (const value of ['value + delta', 'NaN', 'Infinity', '1e999', ''])
            expect(() => parseAnimatedParts(`[Object]\nStates=a.csv\nRotateYFunction=${value}`, 'a.animated')).toThrow('a.animated:3: unsupported dynamic rotation');
        expect(() => parseAnimatedParts('[Object]\nStates=a.csv\nRotateYDirection=1,0,0', 'a.animated')).toThrow('unsupported animated property');
    });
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

describe('source mesh consolidation', () => {
    function triangles(result: ReturnType<typeof toGltf>) {
        const json = result.json as any;
        const bytes = Buffer.from(result.binary);
        const read = (index: number) => {
            const accessor=json.accessors[index], view=json.bufferViews[accessor.bufferView];
            const size=accessor.type==='VEC3'?3:accessor.type==='VEC2'?2:1;
            return Array.from({length:accessor.count},(_,i)=>Array.from({length:size},(_,k)=>accessor.componentType===5125?bytes.readUInt32LE(view.byteOffset+(i*size+k)*4):bytes.readFloatLE(view.byteOffset+(i*size+k)*4)));
        };
        return json.meshes.flatMap((mesh:any)=>mesh.primitives.flatMap((primitive:any)=>{
            const positions=read(primitive.attributes.POSITION), normals=read(primitive.attributes.NORMAL),uvs=read(primitive.attributes.TEXCOORD_0),indices=read(primitive.indices).flat();
            return Array.from({length:indices.length/3},(_,i)=>JSON.stringify({material:json.materials[primitive.material],vertices:indices.slice(i*3,i*3+3).map(index=>[positions[index],normals[index],uvs[index]])}));
        })).sort();
    }
    it('retains every exported triangle, normal, UV, material and sidedness while reducing primitives', () => {
        const text='CreateMeshBuilder\nCube,1,2,3\nSetColor,255,128,64,255\nCreateMeshBuilder\nCube,1,2,3\nTranslate,10,0,0\nSetColor,255,128,64,255\nCreateMeshBuilder\nAddVertex,0,0,0,0,0,-1\nAddVertex,1,0,0,0,0,-1\nAddVertex,0,1,0,0,0,-1\nAddFace2,0,1,2\nSetTextureCoordinates,1,.75,.25\nLoadTexture,panel.png';
        const meshes=parseB3d(text,'source.csv');
        const before=toGltf(meshes, material=>material.texture);
        const after=toGltf(combineLegacyMeshes(meshes),material=>material.texture);
        expect(triangles(after)).toEqual(triangles(before));
        expect((before.json.meshes as any[])[0].primitives).toHaveLength(3);
        expect((after.json.meshes as any[])[0].primitives).toHaveLength(2);
        expect(meshes[1].vertices[0].position).toEqual([9,-2,-3]);
    });
    it('normalizes exact source glow attenuation to portable typed metadata', () => {
        const mesh=parseB3d('CreateMeshBuilder\nCube,1,1,1\nSetBlendMode,Additive,75,DivideExponent2','source.csv');
        const material=(toGltf(mesh,()=>undefined).json.materials as any[])[0];
        expect(material.extras).toEqual({sourceBlendMode:'additive',sourceGlow:{halfDistanceMeters:75,exponent:2}});
        expect(()=>parseB3d('CreateMeshBuilder\nSetBlendMode,Additive,75,Unknown','source.csv')).toThrow('unsupported glow');
    });
});
