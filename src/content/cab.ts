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
export interface NormalizedCab {
  schemaVersion: 1;
  viewport: { width: number; height: number };
  projection: 'width-bottom';
  elements: CabPrimitive[];
  limitations: string[];
}
