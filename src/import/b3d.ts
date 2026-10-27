// OpenBVE semantics adapted; source attribution and applicable BSD-2 notice:
// docs/licenses/OpenBVE-BSD-2-Clause.txt
import { parseVb6Number } from "./text";
export interface MeshVertex {
  position: [number, number, number];
  uv: [number, number];
  normal?: [number, number, number];
}
export interface MeshMaterial {
  color: [number, number, number, number];
  texture?: string;
  nightTexture?: string;
  transparent?: [number, number, number];
  alphaMode?: "MASK" | "BLEND";
  emissive?: [number, number, number];
  blendMode?: "normal" | "additive";
  glow?: { halfDistanceMeters: number; exponent: 2 | 4 };
}
export interface MeshFace {
  indices: number[];
  doubleSided: boolean;
  flatShaded?: boolean;
  material: MeshMaterial;
}
export interface LegacyMesh {
  vertices: MeshVertex[];
  faces: MeshFace[];
}
const material = (): MeshMaterial => ({ color: [1, 1, 1, 1] });
export function parseB3d(
  text: string,
  sourceName = "object.b3d",
  onCoercion?: (line: number, value: string, parsed: number) => void,
  onInvalidVertexCoordinate?: (line: number, argument: number, value: string) => void,
): LegacyMesh[] {
  const meshes: LegacyMesh[] = [];
  let mesh: LegacyMesh = { vertices: [], faces: [] };
  let materials = [material()];
  for (const [line, raw] of text.split(/\r?\n/).entries()) {
    const s = raw.replace(/^\uFEFF/, "").replace(/;.*/, "").trim();
    if (!s || (/\.csv$/i.test(sourceName) && /^[,\s]+$/.test(s))) continue;
    if (/^\[meshbuilder\]$/i.test(s)) {
      if (mesh.vertices.length || mesh.faces.length) meshes.push(mesh);
      mesh = { vertices: [], faces: [] };
      materials = [material()];
      continue;
    }
    if (/^\[texture\]$/i.test(s)) continue;
    const m = s.match(/^(\w+)\s*(.*)$/);
    if (!m)
      throw new Error(`${sourceName}:${line + 1}: invalid B3D syntax ${s}`);
    const aliases: Record<string, string> = {
      createmeshbuilder: "meshbuilder", addvertex: "vertex", addface: "face", addface2: "face2",
      settexturecoordinates: "coordinates", setcolor: "color", loadtexture: "load",
      setdecaltransparentcolor: "transparent", setemissivecolor: "emissivecolor", setblendmode: "blendmode",
    };
    const sourceCommand = m[1].toLowerCase();
    const command = aliases[sourceCommand] ?? sourceCommand;
    const argumentText = /\.csv$/i.test(sourceName) || aliases[sourceCommand] ? m[2].replace(/^\s*,/, "") : m[2];
    const args = argumentText.split(",").map((x) => x.trim());
    if (/\.csv$/i.test(sourceName)) while (args.length && args.at(-1) === "") args.pop();
    const targets = command.endsWith("all") ? [...meshes, mesh] : [mesh];
    const n = (i: number, fallback = 0) => {
      let x: number;
      try { x =
        args[i] === "" || args[i] === undefined
          ? fallback
          : parseVb6Number(args[i]);
      } catch (error) {
        // Native CSVB3DFile.GetVector3 retains zero for invalid vertex/normal
        // components. Optional mesh recovery reports this without dropping the
        // builder or changing vertex indices; operational numbers stay strict.
        if (command !== 'vertex' || i >= 6 || !onInvalidVertexCoordinate) throw error;
        onInvalidVertexCoordinate(line + 1, i + 1, args[i]);
        x = 0;
      }
      if (args[i] && Number(args[i]) !== x) onCoercion?.(line + 1, args[i], x);
      if (!Number.isFinite(x))
        throw new Error(
          `${sourceName}:${line + 1}: ${command} argument ${i + 1} invalid`,
        );
      return x;
    };
    const face = (
      indices: number[],
      doubleSided = false,
      flatShaded = false,
    ) => {
      if (
        indices.length < 3 ||
        indices.some(
          (i) => !Number.isInteger(i) || i < 0 || i >= mesh.vertices.length,
        )
      )
        throw new Error(`${sourceName}:${line + 1}: face vertex out of range`);
      mesh.faces.push({
        indices,
        doubleSided,
        flatShaded,
        material: materials.at(-1)!,
      });
    };
    switch (command) {
      case "meshbuilder":
        if (mesh.vertices.length || mesh.faces.length) meshes.push(mesh);
        mesh = { vertices: [], faces: [] };
        materials = [material()];
        break;
      case "generatenormals":
        // The common glTF exporter computes face normals for vertices without authored normals.
        for (const vertex of mesh.vertices) delete vertex.normal;
        break;
      case "cube": {
        const x = n(0, 1), y = n(1, 1), z = n(2, 1), base = mesh.vertices.length;
        for (const position of [[-x,-y,-z],[-x,y,-z],[x,y,-z],[x,-y,-z],[-x,-y,z],[-x,y,z],[x,y,z],[x,-y,z]])
          mesh.vertices.push({position: position as [number,number,number], uv:[0,0]});
        for(const indices of [[0,1,2,3],[4,7,6,5],[0,4,5,1],[3,2,6,7],[1,5,6,2],[0,3,7,4]])
          face(indices.map(index=>base+index));
        break;
      }
      case "scale":
      case "scaleall": {
        const scale: [number,number,number] = [n(0,1),n(1,1),n(2,1)];
        if(scale.some(value=>value===0)) throw new Error(`${sourceName}:${line+1}: zero object scale`);
        for(const target of targets) {
          for(const vertex of target.vertices) {
            vertex.position=vertex.position.map((value,index)=>value*scale[index]) as [number,number,number];
            if(vertex.normal) {
              const normal=vertex.normal.map((value,index)=>value/scale[index]);
              const length=Math.hypot(...normal);
              vertex.normal=normal.map(value=>length?value/length:0) as [number,number,number];
            }
          }
          if(scale[0]*scale[1]*scale[2]<0) for(const item of target.faces) item.indices.reverse();
        }
        break;
      }
      case "vertex":
        mesh.vertices.push({
          position: [n(0), n(1), n(2)],
          uv: [0, 0],
          ...(args.length >= 6
            ? { normal: [n(3), n(4), n(5)] as [number, number, number] }
            : {}),
        });
        break;
      case "face":
      case "face2":
        face(
          args.map((_, i) => n(i)),
          command === "face2",
        );
        break;
      case "coordinates": {
        const v = mesh.vertices[n(0)];
        if (!v)
          throw new Error(
            `${sourceName}:${line + 1}: UV references missing vertex`,
          );
        v.uv = [n(1), n(2)];
        break;
      }
      case "color":
        for (const mat of materials)
          mat.color = [
            n(0, 255) / 255,
            n(1, 255) / 255,
            n(2, 255) / 255,
            n(3, 255) / 255,
          ];
        materials.push(material());
        break;
      case "emissivecolor":
        for (const mat of materials) mat.emissive = [n(0)/255,n(1)/255,n(2)/255];
        break;
      case "blendmode": {
        const mode=args[0]?.toLowerCase();
        if(mode !== "normal" && mode !== "additive") throw new Error(`${sourceName}:${line+1}: unsupported blend mode ${args[0]}`);
        for(const mat of materials) {
          mat.blendMode=mode;
          if(n(1)>0) {
            const exponent=/^(?:divide|division)exponent([24])$/i.exec(args[2]||"DivideExponent4");
            if(!exponent)throw new Error(`${sourceName}:${line+1}: unsupported glow attenuation ${args[2]}`);
            const clamped=Math.max(1,Math.min(4095,n(1))),floor=Math.floor(clamped);
            const halfDistanceMeters=clamped-floor===.5?floor+floor%2:Math.round(clamped);
            mat.glow={halfDistanceMeters,exponent:Number(exponent[1]) as 2|4};
          }
        }
        break;
      }
      case "load":
        for (const mat of materials) {mat.texture=args[0];if(args[1])mat.nightTexture=args[1];else delete mat.nightTexture;}
        break;
      case "transparent":
        for (const mat of materials) mat.transparent = [n(0), n(1), n(2)];
        break;
      case "translate":
      case "translateall":
        for (const v of targets.flatMap(target => target.vertices))
          v.position = [
            v.position[0] + n(0),
            v.position[1] + n(1),
            v.position[2] + n(2),
          ];
        break;
      case "rotate":
      case "rotateall": {
        const norm = Math.hypot(n(0), n(1), n(2)),
          axis = norm ? [n(0) / norm, n(1) / norm, n(2) / norm] : [1, 0, 0],
          a = (n(3) * Math.PI) / 180,
          c = Math.cos(a),
          sin = Math.sin(a);
        const rotate = (
          v: [number, number, number],
        ): [number, number, number] => {
          const [x, y, z] = v,
            [u, w, t] = axis,
            d = u * x + w * y + t * z;
          return [
            x * c + (w * z - t * y) * sin + u * d * (1 - c),
            y * c + (t * x - u * z) * sin + w * d * (1 - c),
            z * c + (u * y - w * x) * sin + t * d * (1 - c),
          ];
        };
        for (const v of targets.flatMap(target => target.vertices)) {
          v.position = rotate(v.position);
          if (v.normal) v.normal = rotate(v.normal);
        }
        break;
      }
      case "cylinder": {
        const count = n(0, 8),
          top = n(1, 1),
          bottom = n(2, 1),
          height = n(3, 1),
          base = mesh.vertices.length;
        if (!Number.isInteger(count) || count < 2)
          throw new Error(
            `${sourceName}:${line + 1}: cylinder needs >=2 faces`,
          );
        for (let i = 0; i < count; i++) {
          const a = (i * 2 * Math.PI) / count,
            co = Math.cos(a),
            si = Math.sin(a),
            dy = height ? (Math.abs(bottom) - Math.abs(top)) / height : 0,
            den = Math.hypot(1, dy);
          const normal: [number, number, number] = [
            co / den,
            dy / den,
            si / den,
          ];
          mesh.vertices.push(
            {
              position: [Math.abs(top) * co, height / 2, Math.abs(top) * si],
              uv: [0, 0],
              normal,
            },
            {
              position: [
                Math.abs(bottom) * co,
                -height / 2,
                Math.abs(bottom) * si,
              ],
              uv: [0, 0],
              normal,
            },
          );
        }
        for (let i = 0; i < count; i++)
          face([
            base + ((2 * i + 2) % (2 * count)),
            base + ((2 * i + 3) % (2 * count)),
            base + 2 * i + 1,
            base + 2 * i,
          ]);
        if (bottom > 0)
          face(
            Array.from({ length: count }, (_, i) => base + 2 * i + 1),
            false,
            true,
          );
        if (top > 0)
          face(
            Array.from({ length: count }, (_, i) => base + 2 * (count - i - 1)),
            false,
            true,
          );
        break;
      }
      default:
        throw new Error(
          `${sourceName}:${line + 1}: unsupported required B3D command ${command}`,
        );
    }
  }
  if (mesh.vertices.length || mesh.faces.length) meshes.push(mesh);
  return meshes;
}

/** Combine source builders before material grouping; all source vertex/face data is preserved. */
export function combineLegacyMeshes(meshes: readonly LegacyMesh[]): LegacyMesh[] {
  const combined: LegacyMesh={vertices:[],faces:[]};
  for(const mesh of meshes) {
    const base=combined.vertices.length;
    combined.vertices.push(...mesh.vertices.map(vertex=>({...vertex,position:[...vertex.position] as [number,number,number],uv:[...vertex.uv] as [number,number],...(vertex.normal?{normal:[...vertex.normal] as [number,number,number]}:{})})));
    combined.faces.push(...mesh.faces.map(face=>({...face,indices:face.indices.map(index=>index+base)})));
  }
  return combined.vertices.length||combined.faces.length?[combined]:[];
}

/** Optional scenery recovery: retain valid commands around isolated native-ignored source defects. */
export function parseB3dRecovering(text: string, sourceName: string, onRecovery: (message: string) => void): LegacyMesh[] {
  const lines = text.split(/\r?\n/);
  const reported = new Set<string>();
  const recover = (message: string) => { if (!reported.has(message)) { reported.add(message); onRecovery(message); } };
  // OpenBVE CSVB3DFile parses column zero as the command. Empty commands do
  // nothing; orphan vertex/face arguments are not an implicit previous command.
  // Restrict recovery to numeric/axis placeholders so embedded named commands
  // (including native multi-column syntax) still require explicit support.
  if (/\.csv$/i.test(sourceName)) for (const [index, raw] of lines.entries()) {
    const value = raw.replace(/^\uFEFF/, '').replace(/;.*/, '').trim();
    if (value.startsWith(',') && value.split(',').every(cell => /^(?:[xyz]|[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)?$/i.test(cell.trim())) && !/^[,\s]+$/.test(value)) {
      recover(`${sourceName}:${index + 1}: empty CSV command ignored: ${raw}`);
      lines[index] = '';
    }
  }
  for (let attempt = 0; attempt <= lines.length; attempt++) {
    try { return parseB3d(lines.join('\n'), sourceName, undefined, (line, argument, value) => recover(`${sourceName}:${line}: invalid vertex component ${argument} ${JSON.stringify(value)} defaulted to zero, matching native object parsing`)); }
    catch (error) {
      const match = /:(\d+): face vertex out of range/.exec(String(error));
      const index = match ? Number(match[1]) - 1 : -1;
      if (index < 0 || !/^\s*(?:addface2?|face2?)\b/i.test(lines[index])) throw error;
      onRecovery(`${sourceName}:${index + 1}: malformed face omitted: ${lines[index]}`);
      lines[index] = '';
    }
  }
  throw new Error(`${sourceName}: face recovery exhausted`);
}
