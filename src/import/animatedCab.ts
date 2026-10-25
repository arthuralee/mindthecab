import type {AnimatedCab,AnimatedCabPart,CabMotion} from '../content/cab';
import {parsePanelCfg} from './train';
const vector=(text:string|undefined,fallback:[number,number,number]):[number,number,number]=>{
 if(!text)return fallback;const values=text.split(',').map(Number);
 if(values.length!==3||values.some(n=>!Number.isFinite(n)))throw new Error('Invalid animated cab vector');return values as [number,number,number];
};
/** Audited source vocabulary only: never evaluate a source script at runtime. */
export function cabMotion(text:string):CabMotion{
 const expression=text.replace(/\s/g,'').toLowerCase();
 if(expression!==''&&Number.isFinite(Number(expression)))return {kind:'constant',value:Number(expression)};
 const match=/^(-?[\d.]+)([+-])(?:abs\[speedometer\]|mainreservoir|brakecylinder)\*([\d.]+)$/.exec(expression);
 if(match)return {kind:'linear',subject:expression.includes('speedometer')?'speed':expression.includes('mainreservoir')?'mr':'bc',offset:Number(match[1]),factor:Number(match[3])*(match[2]==='-'?-1:1)};
 if(expression==='if[powernotch>=1,-1.4-0.3*powernotch,-1.4+0.3*brakenotchlinear]')return {kind:'handle'};
 throw new Error('Unsupported source cab motion '+text);
}
export function normalizeAnimatedCab(text:string,resolve:(source:string)=>string|null|undefined):AnimatedCab{
 const limitations=new Set<string>();const parts:AnimatedCabPart[]=[];
 for(const element of parsePanelCfg(text.replace(/^\uFEFF/,'' )).elements){
  if(element.type!=='object')throw new Error('Unsupported animated cab section '+element.type);
  const p=element.properties;const states=(p.states??'').split(',').map(s=>resolve(s.trim()));
  if(!states.length||states.some(s=>s===undefined))throw new Error('Missing source cab mesh '+p.states);
  let state:AnimatedCabPart['state']='constant';
  if(p.statefunction){const e=p.statefunction.replace(/\s/g,'').toLowerCase();
   if(e==='if[(rightdoors-1)*(leftdoors-1)==1,1,0]')state='closed';
   else if(e==='if[rightdoors!=0,1,0]')state='right-open';
   else if(e==='if[leftdoors!=0,1,0]')state='left-open';
   else throw new Error('Unsupported source cab state '+p.statefunction);
  }
  const rotations:AnimatedCabPart['rotations']=[];
  for(const [axis,direction] of [['x',[1,0,0]],['y',[0,1,0]],['z',[0,0,1]]] as const){
   if(p['rotate'+axis+'function'])rotations.push({axis:vector(p['rotate'+axis+'direction'],[...direction]),motion:cabMotion(p['rotate'+axis+'function'])});
   if(p['rotate'+axis+'damping'])limitations.add('Source cab motion damping is not modeled.');
  }
  const supported=/^(states|position|statefunction|rotate[xyz](function|direction|damping))$/;
  for(const key of Object.keys(p))if(!supported.test(key))throw new Error('Unsupported source cab property '+key);
  parts.push({states:states as (string|null)[],position:vector(p.position,[0,0,0]),rotations,state});
 }
 if(!parts.length)throw new Error('Source animated cab has no parts');
 return {schemaVersion:1,parts,limitations:[...limitations]};
}
