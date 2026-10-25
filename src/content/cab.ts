/** Portable cab display primitives. Asset IDs are resolved by the content build. */
export type CabSubject =
  | { kind: 'speed'; unit: 'mph' | 'km/h'; digit?: number }
  | { kind: 'power' | 'brake' | 'reverser' }
  | { kind: 'pressure'; circuit: 'brake-cylinder' | 'main-reservoir' | 'straight-air-pipe' | 'brake-pipe' }
  | { kind: 'doors'; state: 'closed' | 'left-open' | 'right-open' };
export interface CabImage {
  assetId: string;
  nightAssetId?: string;
  transparentColor: [number, number, number];
}
interface CabPrimitiveBase {
  id: string;
  image: CabImage;
  position: [number, number];
  layer: number;
}
export type CabPrimitive =
  | (CabPrimitiveBase & { type: 'image' })
  | (CabPrimitiveBase & { type: 'lamp'; subject: CabSubject })
  | (CabPrimitiveBase & { type: 'number-strip'; subject: CabSubject; frameHeight: number })
  | (CabPrimitiveBase & {
    type: 'needle'; subject: CabSubject; origin: [number, number]; radius: number;
    minimum: number; maximum: number; initialRadians: number; finalRadians: number;
    color: [number, number, number];
  });
/** Source Panel2 coordinates; bounds restrict the visible panel, never rescale its art. */
export interface SourcePanelProjection {
  resolution: number;
  center: [number, number];
  origin: [number, number];
  bounds: { left: number; right: number; top: number; bottom: number };
}
export interface NormalizedCab {
  schemaVersion: 1;
  viewport: { width: number; height: number };
  projection: 'width-bottom';
  /** Default contain preserves legacy art; width-bottom fills width and crops only above the frame. */
  fit?: 'contain' | 'width-bottom';
  sourcePanel?: SourcePanelProjection;
  elements: CabPrimitive[];
  limitations: string[];
}

export type CabMotion = {kind:'constant';value:number}|{kind:'linear';subject:'speed'|'bc'|'mr';offset:number;factor:number}|{kind:'handle'};
export interface AnimatedCabPart {
 states:(string|null)[];
 position:[number,number,number];
 rotations:{axis:[number,number,number];motion:CabMotion}[];
 state:'constant'|'closed'|'left-open'|'right-open';
}
export interface AnimatedCab {schemaVersion:1;parts:AnimatedCabPart[];limitations:string[];driverEye?:{xMeters:number;yMeters:number;zMeters:number};carLengthMeters?:number}

/** Validate saved declarative cab data before any scene objects are created. */
export function validateAnimatedCab(cab:AnimatedCab,assets:Record<string,{kind:string}>):void{
 const vector=(value:unknown)=>Array.isArray(value)&&value.length===3&&value.every(Number.isFinite);
 if(cab.schemaVersion!==1||!Array.isArray(cab.parts)||!cab.parts.length)throw new Error('Invalid source cab schema');
 if(cab.driverEye&&![cab.driverEye.xMeters,cab.driverEye.yMeters,cab.driverEye.zMeters].every(Number.isFinite))throw new Error('Invalid source cab driver eye');
 if(cab.carLengthMeters!==undefined&&(!Number.isFinite(cab.carLengthMeters)||cab.carLengthMeters<=0))throw new Error('Invalid source cab car length');
 for(const part of cab.parts){
  if(!vector(part.position)||!['constant','closed','left-open','right-open'].includes(part.state)||!part.states.length||part.states.some(id=>id!==null&&assets[id]?.kind!=='mesh'))throw new Error('Invalid source cab mesh/state binding');
  for(const turn of part.rotations){
   if(!vector(turn.axis)||!turn.axis.some(value=>value!==0))throw new Error('Invalid source cab rotation axis');
   const motion=turn.motion;
   if(motion.kind==='constant'&&Number.isFinite(motion.value))continue;
   if(motion.kind==='handle')continue;
   if(motion.kind==='linear'&&['speed','bc','mr'].includes(motion.subject)&&Number.isFinite(motion.offset)&&Number.isFinite(motion.factor))continue;
   throw new Error('Invalid source cab motion binding');
  }
 }
}
