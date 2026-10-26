import {readdirSync} from 'node:fs';
import path from 'node:path';

const f6Aliases:Record<string,string>={
 kingshwy:'Kings Highway',fthamilton:'Fort Hamilton Pkwy',ebway:'East Broadway',
 roseveltis:'Roosevelt Island',ros:'Roosevelt',vanvyck:'Van Wyck',ci:'Coney Island',
 '18ave':'18Av',lex:'Lexington',
};
/** Reviewed repairs within the supplied F recording sets; no fuzzy/cross-route lookup. */
export function createFAnnouncementResolver(soundRoot:string) {
 const files=readdirSync(soundRoot,{recursive:true}).map(String).filter(file=>/\.(wav|flac|mp3)$/i.test(file));
 const index=new Map(files.map(file=>[file.toLowerCase(),file]));
 const find=(name:string)=>index.get(name.toLowerCase());
 return (requested:string,context?:{stopId:string;role:'arrival'|'departure'}):{relative:string;reason:string;replaces?:string}|undefined=>{
  const key=requested.replaceAll('\\','/').toLowerCase();
  if(!/^culvers\/f[5678]\/[^/]+\.(wav|flac|mp3)$/.test(key))return;
  if(context?.stopId==='queens-plaza'&&context.role==='departure'&&key==='culvers/f6/ely_dep.wav'){
   const target=find('CulverS/F6/QP_dep.wav'),original=find(key);
   if(target&&original)return {relative:target,replaces:original,reason:'Queens Plaza station context: source incorrectly repeats the Ely Avenue departure clip; use supplied QP departure recording'};
  }
  const exact=find(key);if(exact)return {relative:exact,reason:'exact source recording'};
  const stem=key.replace(/\.[^.]+$/,''),sameStem=files.filter(file=>file.replace(/\.[^.]+$/,'').toLowerCase()===stem);
  if(sameStem.length>1)throw Error(`Ambiguous F audio extension repair: ${requested}`);
  if(sameStem.length===1)return {relative:sameStem[0],reason:'same directory and filename stem; corrected audio extension'};
  if(key.startsWith('culvers/f6/')){
   const [,name,role]=/^culvers\/f6\/(.+)_(arr1?|dep)\.[^.]+$/.exec(key)??[];
   const station=f6Aliases[name]??(name==='delancey'&&role==='arr1'?'Delancey':undefined);
   if(station){const target=find(`CulverS/F6/${station}_${role==='arr1'?'arr':role}.wav`);if(target)return {relative:target,reason:'explicit same-set station filename correction'};}
   // These four departure roles are absent in F6. The matching source F5 cue
   // keeps its station/role; the recorded substitution may have a different voice.
   if(['75_dep','sutphin_dep','169_dep','last_dep'].includes(path.posix.basename(stem))){const target=find(stem.replace('/f6/','/f5/')+'.flac');if(target)return {relative:target,reason:'missing F6 departure recording; matching station/role from supplied F5 set'};}
  }
  if(key.startsWith('culvers/f8/')){
   const target=find(key.replace('/f8/','/f5/'));
   // F8 shares 82 byte-identical supplied files with F5, with its distinct
   // existing route-specific clips left intact. Recover only absent base clips.
   if(target)return {relative:target,reason:'missing F8 base recording; supplied sibling F5 set (82 shared byte-identical files)'};
  }
 };
}
