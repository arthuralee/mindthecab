/** Immutable browser delivery contract. Logical IDs survive byte changes. */
export interface DeliveryResource {
  id: string; url: string; sha256: string; bytes: number;
  kind: 'gltf' | 'buffer' | 'texture' | 'audio' | 'metadata'; dependencies: string[];
}
export interface DeliveryChunk {
  id: string; startMeters: number; endMeters: number; resourceId: string;
  placementIds?: string[]; presentation?: 'original' | 'remastered';
}
/** Legacy saved scenery migration input. Playback uses standard placements and CabDeliveryManifest. */
export interface SavedDeliveryManifest {
  schemaVersion: 3; id: string; buildId: string; serviceUrl: string; trainUrl: string;
  resources: Record<string, DeliveryResource>; chunks: DeliveryChunk[]; originalChunks: DeliveryChunk[];
  cab: { resourceId: string; bindings: Record<string, string>; controls?: SavedCabControl[]; maxBrakeNotch?: number };
  worldBindings?: { scenery?: import('./scenery').ScenerySettings; audioEnvironment?: import('./audio').AudioEnvironment; imageTreatment?: {name:string;anisotropy:number;fxaa:boolean}; stations?: { id:string;name:string;startMeters:number;endMeters:number;stopMeters:number;accent:string;side?:number }[]; platformDoors: { bayMeters:number;leftNode:string;rightNode:string;slideVector:number[];travelMeters:number;stopMeters:number }[] };
  sampleBounds: { startMeters: number; endMeters: number; platformEndMeters: number };
  provenance: { sourceBuildId: string; tool: string; approvedStudy: string; sourceHashes: Record<string,string> };
}
export type CabDeliveryManifest = Pick<SavedDeliveryManifest, 'schemaVersion' | 'id' | 'buildId' | 'resources' | 'cab' | 'provenance'>;

/** Source-calibrated instruments for saved dimensional cabs; no executable expressions. */
export type SavedCabSubject = import('./cab').CabSubject | { kind: 'controller' | 'emergency' };
export type SavedCabControl =
  | { kind: 'rotation'; node: string; subject: SavedCabSubject; axis: 'x' | 'y' | 'z'; minimum: number; maximum: number; initialRadians: number; finalRadians: number; clamp?: boolean; stops?: { value:number; radians:number }[] }
  | { kind: 'material'; node: string; subject: SavedCabSubject; active: [number,number,number]; inactive: [number,number,number]; emissiveScale: number }
  | { kind: 'viewport-position'; node: string; side: -1 | 1; depthMeters: number; insetMeters: number }
  | { kind: 'visibility'; node: string; subject: SavedCabSubject; equals: number };
