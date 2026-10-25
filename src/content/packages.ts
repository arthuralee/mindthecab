import type { ContentManifest, ImportedAsset, ImportedService, ImportedStop } from './imported';
import type { ScenarioDefinition } from '../core/contracts';
export interface PackageBase {
  schemaVersion: 1; id: string; buildId: string;
  files: ContentManifest['files']; sources: ContentManifest['sources']; referenceCommit: string;
  presentation?: ContentManifest['presentation'];
}
export interface RoutePackage extends PackageBase {
  kind: 'route'; serviceUrl: string; deliveryManifestUrl?: string;
}
export interface TrainPackage extends PackageBase {
  kind: 'train'; trainUrl: string; panelUrl?: string;
  assets: Record<string, ImportedAsset>; cabDeliveryManifestUrl?: string;
}
export interface ScenarioOverride { scenario?: ScenarioDefinition; serviceStops?: ImportedStop[] }
export type RouteService = Omit<ImportedService, 'trainUrl' | 'panelUrl'> & { trainUrl?: string; panelUrl?: string };
