import {describe,it,expect} from 'vitest';
import {applyExtensionsFormation} from '../src/import/formation';
import {parseTrainDat} from '../src/import/train';
import {a246Characteristics} from './fixtures/a246-characteristics';
describe('optional formation geometry recovery',()=>{
 it('preserves valid extension geometry and physics when one car or coupler is malformed',()=>{
  const train=parseTrainDat(a246Characteristics),notes:string[]=[];
  const source='[car0]\nlength=21\naxles=bad\n[car1]\nlength=22\n[coupler0]\ndistances=bad';
  expect(()=>applyExtensionsFormation(train,source,8)).toThrow('invalid car0');
  const recovered=applyExtensionsFormation(train,source,8,m=>notes.push(m));
  expect(recovered.definition).toEqual(train.definition);expect(recovered.formation?.units[0].lengthMeters).toBe(21);expect(recovered.formation?.units[1].lengthMeters).toBe(22);
  expect(recovered.formation?.units[0].axles).toEqual([-train.car.axleOffsetMeters,train.car.axleOffsetMeters]);expect(recovered.formation?.couplerDistancesMeters[0]).toBe(train.car.couplerGapMeters);expect(notes).toHaveLength(2);
 });
});
