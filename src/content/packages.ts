import type { ContentManifest, ImportedAsset, ImportedService, ImportedStop } from './imported';
import type { ScenarioDefinition } from '../core/contracts';
export interface PackageBase {
  schemaVersion: 1; id: string; buildId: string;
  files: ContentManifest['files']; sources: ContentManifest['sources']; referenceCommit: string;
  presentation?: ContentManifest['presentation'];
  /** Offline transport transform; recording IDs/source provenance stay unchanged. */
  audioDelivery?: {profile:'flac16-v1';reportUrl:string};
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

/** Schema 2 owns one self-contained family and pins the union of all variant files. */
export interface FamilyPackageBase extends Omit<PackageBase, 'schemaVersion'> {
  schemaVersion: 2;
  title?: string;
  baseFamilyId: string;
  edition: 'original' | 'remastered';
}
export interface RouteVariant {
  id: string; title?: string; serviceUrl: string;
  presentation?: ContentManifest['presentation']; deliveryManifestUrl?: string;
}
export interface TrainVariant {
  id: string; title?: string; trainUrl: string; panelUrl?: string;
  assets: Record<string, ImportedAsset>;
  presentation?: ContentManifest['presentation']; cabDeliveryManifestUrl?: string;
}
export interface RouteFamilyPackage extends FamilyPackageBase {
  kind: 'route'; variants: Record<string, RouteVariant>;
}
export interface TrainFamilyPackage extends FamilyPackageBase {
  kind: 'train'; variants: Record<string, TrainVariant>;
}

export function selectFamilyVariant<K extends 'route' | 'train', V extends {id: string}>(
  owner: FamilyPackageBase & {kind: K; variants: Record<string, V>}, kind: K, familyId: string, id: string,
): V {
  if (owner.schemaVersion !== 2 || owner.kind !== kind || owner.id !== familyId ||
      !owner.baseFamilyId || !['original', 'remastered'].includes(owner.edition) || !Array.isArray(owner.files)) {
    throw new Error('Selected variant does not match its package family.');
  }
  const variant = owner.variants?.[id];
  if (!variant || variant.id !== id) throw new Error('Selected variant is absent from its package family.');
  return variant;
}
