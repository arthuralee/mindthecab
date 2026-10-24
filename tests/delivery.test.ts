import { describe, it, expect } from 'vitest';
import { ContentDelivery } from '../src/client/contentDelivery';
const chunks=[0,300,600].map((startMeters,i)=>({id:`chunk${i}`,startMeters,endMeters:startMeters+300,resourceId:`r${i}`}));
const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
describe('presentation delivery',()=>{
 it('defers late chunks, disposes abandoned residents and reloads on return',async()=>{
  const disposed:string[]=[];
  const d=new ContentDelivery(chunks,async c=>({dispose:()=>{disposed.push(c.id);}}));
  expect(d.update(10,0)).toBe(false);await settle();expect(d.update(10,0)).toBe(true);
  expect(d.requested).toEqual(['chunk0']);d.update(750,0);await settle();expect(d.resident.has('chunk2')).toBe(true);expect(disposed).toContain('chunk0');
  d.update(10,0);await settle();expect(d.requested.filter(id=>id==='chunk0')).toHaveLength(2);
 });
 it('bounds concurrency, cancels obsolete work and retries failures explicitly',async()=>{
  let fail=true;let active=0,max=0;
  const d=new ContentDelivery(chunks,async(c,signal)=>{active++;max=Math.max(max,active);await settle();active--;if(signal.aborted)throw new Error('cancelled');if(fail)throw new Error('offline');return{dispose(){}};});
  d.update(290,20);d.update(750,0);await settle();await settle();expect(max).toBe(1);expect(d.cancellations).toBeGreaterThan(0);expect(d.errors.has('chunk2')).toBe(true);
  fail=false;d.retry();d.update(750,0);await settle();expect(d.update(750,0)).toBe(true);
 });
 it('prefetches by time to entry with reverse visibility and a bounded horizon',async()=>{
  const d=new ContentDelivery(chunks,async()=>({dispose(){}}));d.update(310,-10);await settle();await settle();expect(d.requested).toContain('chunk0');expect(d.requested).not.toContain('chunk2');
 });
 it('holds before a missing visible neighbour and rejects uncovered positions',async()=>{
  let resolve!: (asset:{dispose():void})=>void;
  const d=new ContentDelivery(chunks,c=>c.id==='chunk1'?new Promise(r=>{resolve=r;}):Promise.resolve({dispose(){}}));
  expect(d.update(-1,0)).toBe(false);expect(d.requested).toHaveLength(0);
  d.update(250,5);await settle();expect(d.resident.has('chunk0')).toBe(true);expect(d.update(250,5)).toBe(false);
  resolve({dispose(){}});await settle();expect(d.update(250,5)).toBe(true);
 });
 it('abandons active and resident work when the camera leaves all coverage',async()=>{
  let disposed=0;let finish!:(asset:{dispose():void})=>void;
  const d=new ContentDelivery(chunks,c=>c.id==='chunk1'?new Promise(r=>{finish=r;}):Promise.resolve({dispose(){disposed++;}}));
  d.update(250,5);await settle();d.update(-1,0);finish({dispose(){disposed++;}});await settle();
  expect(d.resident.size).toBe(0);expect(d.resources().pending).toHaveLength(0);expect(disposed).toBe(2);expect(d.ready).toBe(false);
 });
});
