import type {
  RouteDefinition,
  ScenarioDefinition,
  Vector3,
} from "../core/contracts";

export interface SourceLocation {
  file: string;
  line: number;
}
export interface ImportDiagnostic extends SourceLocation {
  severity: "info" | "warning" | "error";
  code: string;
  message: string;
  scope: "service" | "outside-service" | "source";
}
export interface ImportReport {
  importerVersion: string;
  sourceSha256: string;
  sourceEncoding: string;
  diagnostics: ImportDiagnostic[];
  supportedCommands: string[];
  overrides: { id: string; reason: string; source: SourceLocation }[];
}
export interface ImportedStop {
  id: string;
  name: string;
  positionMeters: number;
  arrivalSeconds: number;
  departureSeconds: number;
  dwellSeconds: number;
  doorSide: "left" | "right" | "both" | "none";
  sourceLine: number;
  arrivalAssetId?: string;
  departureAssetId?: string;
  departureSoundDurationSeconds?: number;
}
/** OpenBVE 25m construction block. position is block-start main-rail origin;
 * headingRadians is the chord heading used to place block-local structures. */
export interface ImportedTrackBlock {
  startMeters: number;
  lengthMeters: number;
  position: Vector3;
  headingRadians: number;
  entryHeadingRadians: number;
  radiusMeters: number;
  gradient: number;
  heightMeters: number;
  cantMeters?: number;
}
export interface ImportedPlacement {
  id: string;
  assetId: string;
  positionMeters: number;
  endMeters?: number;
  position: Vector3;
  yawRadians: number;
  pitchRadians: number;
  rollRadians: number;
  kind: "rail" | "wall" | "ground" | "free";
  sourceLine: number;
}
export interface ImportedAsset {
  id: string;
  url: string;
  kind: "mesh" | "texture" | "audio";
  sourcePath: string;
  sourceSha256: string;
  /** Selected owner pin, attached by the loader after validating ownership. */
  sha256?: string;
  bytes: number;
  dependencies: string[];
  /** Preserve saved glTF PBR materials instead of legacy source unlit rendering. */
  materialMode?: "pbr";
  width?: number;
  height?: number;
  conversion?: import("../import/audio").AudioConversion;
}
export interface ImportedAnnouncement {
  id: string;
  positionMeters: number;
  assetId: string;
  sourceLine: number;
}
export interface ImportedMarker {
  id: string;
  startMeters: number;
  endMeters: number;
  assetId: string;
  sourceLine: number;
}
export interface ImportedService {
  schemaVersion: 2;
  id: string;
  title: string;
  route: RouteDefinition;
  scenario: ScenarioDefinition;
  serviceStops: ImportedStop[];
  geometry: ImportedTrackBlock[];
  placements: ImportedPlacement[];
  assets: Record<string, ImportedAsset>;
  announcements: ImportedAnnouncement[];
  ambientSounds?: {id:string;positionMeters:number;xMeters:number;yMeters:number;radiusMeters:number;assetId:string;sourceLine:number}[];
  markers: ImportedMarker[];
  trainUrl: string;
  panelUrl?: string;
  report: ImportReport;
  adhesionEvents?: { positionMeters: number; multiplier: number }[];
  runSoundEvents?: { positionMeters: number; runIndex: number }[];
  backgroundAssetId?: string;
  backgroundEvents?: {positionMeters: number; assetId: string; sourceLine: number}[];
  brightnessEvents?: import('./brightness').BrightnessEvent[];
  speedLimitEvents?: {positionMeters: number; speedMps: number}[];
  scenery?: import('./scenery').ScenerySettings;
  sceneryWindow?: import('./scenery').SceneryWindowSettings;
  platformDoors?: import('./scenery').PlatformDoorBinding[];
  audioEnvironment?: import('./audio').AudioEnvironment;
  routeSignals?: import("../core/routeSignals").RouteSignalDefinition[];
  bufferStops?: {positionMeters:number;sourceLine:number}[];
  destinationEvents?: {id:string;positionMeters:number;appliesTo:'all'|'player'|'ai';forwardCode:number;backwardCode:number;triggerOnce:boolean;sourceLine:number}[];
  signalVisualBindings?: {signalId: string; states: {visualState: number; placementIds: string[]}[]}[];
}
export interface ContentManifest {
  schemaVersion: 2;
  id: string;
  buildId: string;
  serviceUrl: string;
  trainUrl: string;
  files: { url: string; sha256: string; bytes: number }[];
  sources: { path: string; sha256: string }[];
  referenceCommit: string;
  presentation?: { remasterCoverage?: {label:string;summary:string;candidateStatus:string;sourceBuildId:string;startMeters:number;endMeters:number;replacements:{id:string;targetId:string;placementCount:number;startMeters:number;endMeters:number;placementIds:string[]}[];referenceViews:{distanceMeters:number;label:string}[]}; sceneryLighting?: "daylight"; cabKind: "source" | "generic"; assetSourcePrefix: string; deliveryManifestUrl?: string; sourceBackground?: { repeatX: number; keepAspectRatio: boolean }; cameraPitchRadians?: number; cameraEye?: { xMeters: number; yMeters: number; zMeters: number } };
}
