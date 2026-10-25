import { parseB3d, type LegacyMesh } from '../../src/import/b3d';

/** Narrow static-object adapter; deliberately not a CSV route or animated-object interpreter. */
export function parseStaticObject(text: string, filename: string): LegacyMesh[] {
  const aliases: Record<string,string> = {addvertex:'vertex',addface:'face',addface2:'face2',settexturecoordinates:'coordinates',setcolor:'color',loadtexture:'load',setdecaltransparentcolor:'transparent'};
  let vertexCount=0;
  const lines: string[]=[];
  for (const [index,raw] of text.replace(/^\uFEFF/,'').split(/\r\n|\r|\n/).entries()) {
    const line=raw.replace(/;.*/,'').trim(); if(!line)continue;
    const match=/^([\w]+)\s*(,?)(.*)$/.exec(line);
    if(!match){lines.push(line);if(/^\[meshbuilder\]$/i.test(line))vertexCount=0;continue;}
    const command=match[1].toLowerCase(),args=match[3].replace(/,\s*$/,'').trim();
    if(command==='createmeshbuilder'){lines.push('[MeshBuilder]');vertexCount=0;continue;}
    if(command==='generatenormals')continue; // Exporter computes face normals.
    if(command==='cube'){
      const n=args.split(',').map(Number);const [x=1,y=x,z=x]=n;
      if(![x,y,z].every(Number.isFinite))throw Error(`${filename}:${index+1}: invalid cube`);
      const points=[[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z],[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z]];
      points.forEach(p=>lines.push(`Vertex ${p.join(',')}`));
      // BVE cube's outward source-LH winding.
      for(const f of [[0,1,2,3],[5,4,7,6],[4,0,3,7],[1,5,6,2],[3,2,6,7],[4,5,1,0]])lines.push(`Face ${[...f].reverse().map(v=>v+vertexCount).join(',')}`);
      vertexCount+=8;continue;
    }
    const canonical=aliases[command]??command;
    if(canonical==='vertex')vertexCount++;
    lines.push(`${canonical} ${args}`);
  }
  return parseB3d(lines.join('\n'),filename);
}
