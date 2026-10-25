import type {ImportedService} from '../../src/content/imported';
import type {RouteAppearance} from './islandLine';
/** Source station mesh ranges and platform sides, checked against the converted floor vertices.
 * glTF reflects BVE X: positive source X is the left platform in the driving view.
 * Keep the source's station IDs/names, including its Fortress Hill spelling, for semantic parity.
 */
export function fullIslandAppearance(service:ImportedService):RouteAppearance {
 const codes=['shw','cen','adm','wac','cab','tih','foh','nop','qub'];
 const sides=[-1,-1,-1,1,-1,-1,1,1,1];
 const stops=service.serviceStops.filter(stop=>stop.positionMeters>0);
 if(stops.length!==codes.length)throw Error('Full Island source station inventory changed; review mappings');
 const stations=stops.map((stop,i)=>{
  const placements=service.placements.filter(p=>new RegExp(`/${codes[i]}_00[1-5]\\.b3d$`).test(service.assets[p.assetId].sourcePath));
  if(!placements.length)throw Error(`Missing source station meshes for ${stop.id}`);
  const startMeters=Math.min(...placements.map(p=>p.positionMeters)),endMeters=Math.max(...placements.map(p=>p.positionMeters))+25;
  if(stop.positionMeters<startMeters||stop.positionMeters>endMeters)throw Error(`Station stop outside source envelope: ${stop.id}`);
  return {id:stop.id,name:stop.name,startMeters,endMeters,stopMeters:stop.positionMeters,accent:'source artwork',side:sides[i]};
 });
 return {startMeters:0,endMeters:service.route.segments.reduce((sum,segment)=>sum+segment.lengthMeters,0),stations};
}
