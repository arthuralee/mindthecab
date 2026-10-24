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
  transparent?: [number, number, number];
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
): LegacyMesh[] {
  const meshes: LegacyMesh[] = [];
  let mesh: LegacyMesh = { vertices: [], faces: [] };
  let materials = [material()];
  for (const [line, raw] of text.split(/\r?\n/).entries()) {
    const s = raw.replace(/;.*/, "").trim();
    if (!s) continue;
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
    const command = m[1].toLowerCase(),
      args = m[2].split(",").map((x) => x.trim());
    const n = (i: number, fallback = 0) => {
      const x =
        args[i] === "" || args[i] === undefined
          ? fallback
          : parseVb6Number(args[i]);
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
      case "load":
        if (args[1])
          throw new Error(
            `${sourceName}:${line + 1}: nighttime texture unsupported`,
          );
        for (const mat of materials) mat.texture = args[0];
        break;
      case "transparent":
        for (const mat of materials) mat.transparent = [n(0), n(1), n(2)];
        break;
      case "translate":
        for (const v of mesh.vertices)
          v.position = [
            v.position[0] + n(0),
            v.position[1] + n(1),
            v.position[2] + n(2),
          ];
        break;
      case "rotate": {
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
        for (const v of mesh.vertices) {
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
