import {describe,it,expect} from 'vitest';
import {Matrix,Quaternion,Vector3} from '@babylonjs/core';
import {mergeSourcePrimitives,remasterSourceMaterial,sourcePlacementMatrix,splitSourceDoor} from '../tools/remaster/islandSource';
import {ISLAND_CHUNKS,ISLAND_REMASTER,stationAt} from '../tools/remaster/islandLine';
import type {ImportedPlacement} from '../src/content/imported';
describe('source-faithful Island Line scenery',()=>{
    it('batches static geometry without changing triangle positions or assigning another surface material',()=>{
        const arrays=[[0,0,0,1,0,0,0,1,0],[0,0,1,0,0,1,0,0,1],[0,0,1,0,0,1],[0,1,2],[3,0,0,4,0,0,3,1,0]];
        const primitives=[{attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2},indices:3,material:7},{attributes:{POSITION:4,NORMAL:1,TEXCOORD_0:2},indices:3,material:7},{attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2},indices:3,material:8}];
        const merged=mergeSourcePrimitives(primitives,index=>arrays[index]);
        expect(merged).toHaveLength(2);
        expect(merged[0].indices).toEqual([0,1,2,3,4,5]);
        expect(merged[0].positions).toEqual([...arrays[0],...arrays[4]]);
        expect(merged[0].uvs).toEqual([...arrays[2],...arrays[2]]);
        expect(merged[1].material).toBe(8);
    });
    it('retains original placement side, heading, grade and roll through glTF handedness',()=>{
        const p={position:{x:21,y:8,z:102},yawRadians:.4,pitchRadians:.03,rollRadians:.01} as ImportedPlacement;
        const reflection=Matrix.Scaling(-1,1,1),source=Matrix.Compose(Vector3.One(),Quaternion.RotationYawPitchRoll(p.yawRadians,p.pitchRadians,p.rollRadians),new Vector3(21,8,102));
        const saved=sourcePlacementMatrix(p);
        expect(Array.isArray(JSON.parse(JSON.stringify(saved)))).toBe(true);
        expect(saved).toHaveLength(16);
        const packed=Matrix.FromArray(saved);
        for(const point of [new Vector3(-2,1,0),new Vector3(-6,5,25),new Vector3(2.8,3,5)]){
            const actual=Vector3.TransformCoordinates(Vector3.TransformCoordinates(point,reflection),packed);
            const expected=Vector3.TransformCoordinates(Vector3.TransformCoordinates(point,source),reflection);
            expect(actual.subtract(expected).length()).toBeLessThan(1e-5);
        }
    });
    it('keeps station artwork, texture references and alpha masks while changing material response',()=>{
        const original={pbrMetallicRoughness:{baseColorTexture:{index:7},baseColorFactor:[1,1,1,1],metallicFactor:0,roughnessFactor:1},alphaMode:'MASK',alphaCutoff:.5,doubleSided:true,extensions:{KHR_materials_unlit:{}}};
        for(const texture of ['shw_001.bmp','cen_001.bmp','adm_101.bmp','psd_001.bmp']){
            const result=remasterSourceMaterial(original,texture,'shw_002.b3d');
            expect(result.pbrMetallicRoughness.baseColorTexture).toEqual(original.pbrMetallicRoughness.baseColorTexture);
            expect(result.pbrMetallicRoughness.baseColorFactor).toEqual(original.pbrMetallicRoughness.baseColorFactor);
            expect(result.alphaMode).toBe('MASK');expect(result.alphaCutoff).toBe(.5);
            expect(result.extensions.KHR_materials_unlit).toBeUndefined();
        }
        expect(original.extensions.KHR_materials_unlit).toEqual({});
        expect(remasterSourceMaterial(original,'signal_001.bmp','signal_001.b3d').extensions.KHR_materials_unlit).toEqual({});
    });
    it('keeps source PSD side, envelope, artwork and fixed headers when splitting moving panels',()=>{
        const split=splitSourceDoor([2,1,25.1,2,4,25.1,2,4,-.1,2,1,-.1],[0,1,0,0,5,0,5,1]);
        expect(split.parts.filter(p=>p.moving)).toHaveLength(10);
        expect(split.parts.every(p=>p.positions.filter((_,i)=>i%3===0).every(x=>x===2))).toBe(true);
        for(const part of split.parts){
            const ys=part.positions.filter((_,i)=>i%3===1);
            if(part.moving)expect(Math.max(...ys)).toBe(3.25);
            expect(Math.min(...ys)).toBeGreaterThanOrEqual(1);
            expect(Math.max(...ys)).toBeLessThanOrEqual(4);
            expect(Math.min(...part.uvs)).toBeGreaterThanOrEqual(0);
        }
        const area=split.parts.reduce((sum,p)=>sum+(Math.max(...p.positions.filter((_,i)=>i%3===1))-Math.min(...p.positions.filter((_,i)=>i%3===1)))*(Math.max(...p.positions.filter((_,i)=>i%3===2))-Math.min(...p.positions.filter((_,i)=>i%3===2))),0);
        expect(area).toBeCloseTo(3*25.2);
        expect(split.travelMeters).toBeLessThan(1.3);
    });
    it('covers all three source stations and connecting tunnels without a sample boundary',()=>{
        expect(ISLAND_CHUNKS[0].startMeters).toBeLessThan(445-180);
        expect(ISLAND_CHUNKS.at(-1)!.endMeters).toBeGreaterThan(2270+70);
        for(let i=1;i<ISLAND_CHUNKS.length;i++)expect(ISLAND_CHUNKS[i].startMeters).toBe(ISLAND_CHUNKS[i-1].endMeters);
        for(const stop of [445,1420,2270])expect(stationAt(ISLAND_REMASTER.stations,stop)?.side).toBe(-1);
        for(const distance of [650,890,1100,1600,1940])expect(stationAt(ISLAND_REMASTER.stations,distance)).toBeUndefined();
    });
});
