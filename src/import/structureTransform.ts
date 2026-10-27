// Adapted from OpenBveApi StaticObject.TransformLeft/Right; see docs/licenses/OpenBVE-BSD-2-Clause.txt.
import type {LegacyMesh} from './b3d';
export interface LateralTransform {nearMeters:number;farMeters:number}
/** Stretch the back edge between adjacent rails using the source reference quad. */
export function transformStructure(meshes:LegacyMesh[],span:LateralTransform):void {
 const vertices=meshes.flatMap(mesh=>mesh.vertices),quad=vertices.slice(0,4);
 if(quad.length<4)return;
 const corners=[...quad].sort((a,b)=>a.position[2]-b.position[2]||a.position[0]-b.position[0]);
 const top=corners.slice(0,2).sort((a,b)=>a.position[0]-b.position[0]),bottom=corners.slice(2).sort((a,b)=>a.position[0]-b.position[0]);
 const [tl,tr]=top.map(v=>[...v.position]),[bl,br]=bottom.map(v=>[...v.position]);
 if(tl[2]!==tr[2]||bl[2]!==br[2]||bl[2]===tl[2])return;
 const left=span.nearMeters>=0,face0=left?tl[0]:tr[0],face1=left?bl[0]:br[0],back0=left?tr[0]:tl[0],back1=left?br[0]:bl[0];
 for(const vertex of vertices){const t=(vertex.position[2]-tl[2])/(bl[2]-tl[2]),face=face0+t*(face1-face0),originalBack=back0+t*(back1-back0),target=(span.nearMeters-face0)+t*((span.farMeters-face1)-(span.nearMeters-face0));if(Math.abs(originalBack-face)>.001)vertex.position[0]=face+(vertex.position[0]-face)/(originalBack-face)*(target-face);delete vertex.normal;}
}

/** Native mode-zero poles on the opposite side mirror geometry and preserve front-face winding. */
export function mirrorStructure(meshes:LegacyMesh[]):void {
 for(const mesh of meshes){
  for(const vertex of mesh.vertices){vertex.position[0]*=-1;if(vertex.normal)vertex.normal[0]*=-1;}
  for(const face of mesh.faces)face.indices.reverse();
 }
}
