import type {ImportedService} from './imported';

/** Source background commands apply at their normalized block chainage, including resets. */
export function backgroundAtDistance(service: Pick<ImportedService, 'backgroundAssetId' | 'backgroundEvents'>, distance: number): string | undefined {
  let assetId = service.backgroundAssetId;
  for (const event of service.backgroundEvents ?? []) {
    if (event.positionMeters > distance) break;
    assetId = event.assetId;
  }
  return assetId;
}
