/** Fit saved photographic cab art to the existing normalized panel renderer. */
import type {CabImage,CabPrimitive,NormalizedCab} from '../../src/content/cab';
import {decodePng} from '../../src/import/png';
import {speedDigits,doorLamp} from '../c341-remaster/art';
export interface PhotoCabLayout {width:number;height:number;offsetY:number;screen:{x:number;y:number;width:number;height:number};speed:[number,number];door:[number,number]}
export function photoCabPanel(image:Buffer,layout:PhotoCabLayout,add:(id:string,bytes:Buffer,extension:string)=>CabImage):NormalizedCab {
 const decoded=decodePng(image);
 if(decoded.width!==layout.width||decoded.height!==layout.height)throw Error('Photographic cab dimensions conflict');
 for(const [x,y]of [[.5,.1],[.5,.3],[.5,.45]])if(decoded.pixels[(Math.floor(y*decoded.height)*decoded.width+Math.floor(x*decoded.width))*4+3]>10)throw Error('Photographic windshield is not transparent');
 if(decoded.pixels[(Math.floor(.85*decoded.height)*decoded.width+Math.floor(.5*decoded.width))*4+3]<200)throw Error('Photographic console is missing');
 const background=add('photo-cab',image,'.png'),digits=add('speed-digits',speedDigits(),'.svg');
 const screen=layout.screen;
 const screenFace=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${screen.width}" height="${screen.height}"><rect width="100%" height="100%" fill="#142334"/><g fill="#b4c5c4" font-family="Arial,sans-serif" font-size="12"><text x="14" y="22">N  OCEAN BEACH</text><text x="140" y="83">MPH</text><path d="M14 33H265" stroke="#40505c"/><text x="15" y="142">MANUAL</text></g></svg>`);
 const elements:CabPrimitive[]=[{id:'background',type:'image',image:background,position:[0,layout.offsetY],layer:-1000},{id:'speed-screen',type:'image',image:add('speed-screen',screenFace,'.svg'),position:[screen.x,screen.y+layout.offsetY],layer:1}];
 for(const digit of [1,0])elements.push({id:'speed-digit-'+digit,type:'number-strip',image:digits,position:[layout.speed[0]+(1-digit)*25,layout.speed[1]+layout.offsetY],layer:2,frameHeight:34,subject:{kind:'speed',unit:'mph',digit}});
 const closed=add('doors-closed',doorLamp(120,26,true),'.svg'),open=add('doors-open',doorLamp(120,26,false),'.svg');
 for(const state of ['closed','left-open','right-open'] as const)elements.push({id:'doors-'+state,type:'lamp',image:state==='closed'?closed:open,position:[layout.door[0],layout.door[1]+layout.offsetY],layer:3,subject:{kind:'doors',state}});
 return {schemaVersion:1,viewport:{width:layout.width,height:layout.height},projection:'width-bottom',fit:'width-bottom',elements,limitations:['Photographic interpretation informed by LRV4 reference photos, not a measured replica.','Physical controller/switch/wiper artwork is static. Live speed and door status use existing typed simulation bindings.','Blank display area is replaced by deliberately authored readable simulator information, not a full reproduction of the Siemens display software.']};
}
