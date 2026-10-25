/** Immutable browser delivery contract. Logical IDs survive byte changes. */
export interface RemasteredResource {
  id: string; url: string; sha256: string; bytes: number;
  kind: 'gltf' | 'buffer' | 'texture' | 'audio' | 'metadata'; dependencies: string[];
}
export interface DeliveryChunk {
  id: string; startMeters: number; endMeters: number; resourceId: string;
  placementIds?: string[]; presentation?: 'original' | 'remastered';
}
export interface RemasteredManifest {
  schemaVersion: 3; id: string; buildId: string; serviceUrl: string; trainUrl: string;
  resources: Record<string, RemasteredResource>; chunks: DeliveryChunk[]; originalChunks: DeliveryChunk[];
  cab: { resourceId: string; bindings: Record<string, string>; controls?: SavedCabControl[]; maxBrakeNotch?: number };
  worldBindings?: { imageTreatment?: {name:string;anisotropy:number;fxaa:boolean}; stations?: import('../remaster/islandLine').StationArea[]; platformDoors: { bayMeters:number;leftNode:string;rightNode:string;slideVector:number[];travelMeters:number;stopMeters:number }[] };
  sampleBounds: { startMeters: number; endMeters: number; platformEndMeters: number };
  provenance: { sourceBuildId: string; tool: string; approvedStudy: string; sourceHashes: Record<string,string> };
}
export const REMASTERED_MANIFEST_URL = '/content/remastered/manifest.json';
export type CabDeliveryManifest = Pick<RemasteredManifest, 'schemaVersion' | 'id' | 'buildId' | 'resources' | 'cab' | 'provenance'>;

/** Source-calibrated instruments for saved dimensional cabs; no executable expressions. */
export type SavedCabSubject = import('./cab').CabSubject | { kind: 'controller' };
export type SavedCabControl =
  | { kind: 'rotation'; node: string; subject: SavedCabSubject; axis: 'x' | 'y' | 'z'; minimum: number; maximum: number; initialRadians: number; finalRadians: number }
  | { kind: 'visibility'; node: string; subject: SavedCabSubject; equals: number };
