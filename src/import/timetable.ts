import type { ImportedStop } from '../content/imported';
import type { RouteCommand } from './text';

/** BVE times are hours.minutesseconds, not decimal hours. */
export function parseSourceTime(value: string): number | undefined {
  const text=value.replace(/\s/g,'').replace(/^[SBTC]:/i,'');
  if(!text || /^(?:P|L|B|S|T|C|D|=|\.)$/i.test(text))return undefined;
  const match=/^(\d{1,3})(?:[.:](\d{1,2})(?:(?::)?(\d{2}))?)?$/.exec(text);
  if(!match)return undefined;
  const minutes=Number(match[2]||0),seconds=Number(match[3]||0);
  return minutes<60&&seconds<60?Number(match[1])*3600+minutes*60+seconds:undefined;
}
export function normalizeTimetable(stops: ImportedStop[], note: (line:number,message:string)=>void) {
  let previous=0,base:number|undefined,day=0,lastClock:number|undefined;
  for(let i=0;i<stops.length;i++){
    const stop=stops[i];
    const unwrap=(time:number)=>{
      if(lastClock!==undefined && time+day<lastClock-43200)day+=86400;
      lastClock=time+day;return lastClock;
    };
    let arrival=Number.isFinite(stop.arrivalSeconds)?unwrap(stop.arrivalSeconds):undefined;
    let departure=Number.isFinite(stop.departureSeconds)?unwrap(stop.departureSeconds):undefined;
    base??=arrival??departure;
    if(arrival!==undefined)arrival-=base!;
    if(departure!==undefined)departure-=base!;
    const travel=i?Math.ceil(Math.abs(stop.positionMeters-stops[i-1].positionMeters)/ (40/3.6)+20):0;
    const fallback=previous+travel;
    if(arrival===undefined){arrival=departure===undefined?fallback:Math.max(previous,departure-stop.dwellSeconds);note(stop.sourceLine,`Missing arrival: deterministic target ${arrival}s from distance at 40km/h plus 20s acceleration/braking allowance.`);}
    if(i>0&&arrival<=previous){note(stop.sourceLine,`Source arrival ${arrival}s does not follow previous departure ${previous}s; distance-based target ${fallback}s used.`);arrival=fallback;}
    if(departure===undefined){departure=arrival+stop.dwellSeconds;note(stop.sourceLine,`Missing departure: arrival plus source/default dwell ${stop.dwellSeconds}s.`);}
    if(departure<arrival){note(stop.sourceLine,`Departure ${departure}s precedes arrival; raised to arrival plus dwell.`);departure=arrival+stop.dwellSeconds;}
    stop.arrivalSeconds=arrival;stop.departureSeconds=departure;previous=departure;
  }
}
export function buildSourceStops(commands:RouteCommand[],start:number,end:number,note:(command:RouteCommand,code:string,message:string)=>void):ImportedStop[]{
 const stops:ImportedStop[]=[];let station:RouteCommand|undefined,recorded=false;
 for(const command of commands){
  if(command.name==='station'||command.name==='sta'){station=command;recorded=false;continue;}
  if(command.name!=='stop'||!station||recorded||command.distanceMeters<start||command.distanceMeters>end)continue;
  const a=station.args;
  if(/^(P|L|B|D)(:|$)/i.test(a[1]||'')){recorded=true;continue;}
  if(!a[0] && station.name==='station' && Number(a[3])===1){note(station,'SOURCE_DUMMY_STATION','Unnamed forced-red RW control station omitted from passenger stops, matching source dummy-station semantics.');recorded=true;continue;}
  for(const index of [1,2])if(a[index] && !/^(?:[PLBSTCD]|=|\.)(?::.*)?$/i.test(a[index]) && parseSourceTime(a[index])===undefined)note(station,'INVALID_SOURCE_TIME',`Invalid source time ${a[index]}: deterministic timetable fallback used.`);
  const name=a[0]||`Station ${stops.length+1}`;
  const csv=station.name==='sta';
  const side=(a[4]||'B').toUpperCase();
  const door:ImportedStop['doorSide']=/^(?:-1|L|LEFT)$/.test(side)?'left':/^(?:\+?1|R|RIGHT)$/.test(side)?'right':/^(?:0|N|NONE|NEITHER)$/.test(side)?'none':'both';
  if(csv&&!/^(?:-1|L|LEFT|\+?1|R|RIGHT|0|N|NONE|NEITHER|B|BOTH)$/.test(side))note(station,'INVALID_SOURCE_DOORS',`Invalid station door direction ${a[4]}; source/default both-side fallback reported.`);
  const dwell=csv?Number(a[8]||15):15;
  if(/^(C)(:|$)/i.test(a[2]||''))note(station,'SOURCE_CHANGE_ENDS','Source change-ends station retained; reverse-running operation requires runtime support.');
  stops.push({id:`${name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'')||'station'}-${station.line}`,name,positionMeters:command.distanceMeters,arrivalSeconds:parseSourceTime(a[1]||'')??NaN,departureSeconds:parseSourceTime(a[2]||'')??NaN,dwellSeconds:Number.isFinite(dwell)&&dwell>=0?dwell:15,doorSide:csv?door:'both',sourceLine:station.line});
  recorded=true;
 }
 const ids=new Map<string,number>();
 for(const stop of stops){const slug=stop.id.replace(/-\d+$/,'');const occurrence=ids.get(slug)??0;ids.set(slug,occurrence+1);stop.id=occurrence?`${slug}-${occurrence+1}`:slug;}
 normalizeTimetable(stops,(line,message)=>note({name:'station',line,args:[],distanceMeters:start},'TIMETABLE_REPAIR',message));return stops;
}
