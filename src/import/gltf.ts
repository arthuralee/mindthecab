import type { LegacyMesh, MeshMaterial } from "./b3d";
import {crossedQuadOrder} from './quad';
/** Export source LH coordinates into standard RH glTF2; renderer loaders restore LH.
 * UVs retain source v=0 at image top. Materials intentionally use legacy unlit
 * shading for this baseline; lighting upgrades are a separate remastering choice. */
export function toGltf(
  meshes: LegacyMesh[],
  resolveTexture: (material: MeshMaterial) => string | undefined,
  onQuadRepair?: () => void,
): {
  json: Record<string, unknown>;
  binary: Uint8Array;
  textureUrls: string[];
} {
  const chunks: Buffer[] = [];
  let byteLength = 0;
  const views: Record<string, unknown>[] = [],
    accessors: Record<string, unknown>[] = [],
    materials: Record<string, unknown>[] = [],
    primitives: Record<string, unknown>[] = [],
    images: { uri: string }[] = [],
    textures: { source: number; sampler: number }[] = [];
  const textureUrls: string[] = [];
  const materialIds = new Map<string, number>();
  const add = (values: number[], indices = false) => {
    const bytes = Buffer.alloc(values.length * 4);
    values.forEach((v, i) =>
      indices ? bytes.writeUInt32LE(v, i * 4) : bytes.writeFloatLE(v, i * 4),
    );
    const view = views.length;
    views.push({
      buffer: 0,
      byteOffset: byteLength,
      byteLength: bytes.length,
      target: indices ? 34963 : 34962,
    });
    chunks.push(bytes);
    byteLength += bytes.length;
    return view;
  };
  const accessor = (
    values: number[],
    size: number,
    type: string,
    indices = false,
    bounds = false,
  ) => {
    const a: Record<string, unknown> = {
      bufferView: add(values, indices),
      componentType: indices ? 5125 : 5126,
      count: values.length / size,
      type,
    };
    if (bounds) {
      a.min = Array.from({ length: size }, (_, k) =>
        Math.min(...values.filter((_, i) => i % size === k)),
      );
      a.max = Array.from({ length: size }, (_, k) =>
        Math.max(...values.filter((_, i) => i % size === k)),
      );
    }
    accessors.push(a);
    return accessors.length - 1;
  };
  for (const mesh of meshes) {
    const groups = new Map<
      string,
      { material: MeshMaterial; doubleSided: boolean; faces: typeof mesh.faces }
    >();
    for (const face of mesh.faces) {
      const key = JSON.stringify([face.material, face.doubleSided]);
      const group = groups.get(key) ?? {
        material: face.material,
        doubleSided: face.doubleSided,
        faces: [],
      };
      group.faces.push(face);
      groups.set(key, group);
    }
    for (const [key, group] of groups) {
      let materialIndex = materialIds.get(key);
      if (materialIndex === undefined) {
        const mat = group.material;
        const uri = resolveTexture(mat);
        const pbr: Record<string, unknown> = {
          baseColorFactor: mat.color.map((component, index) =>
            index === 3
              ? component
              : component <= 0.04045
                ? component / 12.92
                : ((component + 0.055) / 1.055) ** 2.4,
          ),
          metallicFactor: 0,
          roughnessFactor: 1,
        };
        if (uri) {
          let image = images.findIndex((x) => x.uri === uri);
          if (image < 0) {
            image = images.length;
            images.push({ uri });
            textures.push({ source: image, sampler: 0 });
            textureUrls.push(uri);
          }
          pbr.baseColorTexture = { index: image };
        }
        materialIndex = materials.length;
        materials.push({
          pbrMetallicRoughness: pbr,
          doubleSided: group.doubleSided,
          alphaMode:
            mat.alphaMode ?? (mat.color[3] < 1 ? "BLEND" : mat.transparent ? "MASK" : "OPAQUE"),
          ...(mat.transparent ? { alphaCutoff: 0.5 } : {}),
          extensions: { KHR_materials_unlit: {} },
          ...(mat.emissive ? {emissiveFactor: mat.emissive} : {}),
          ...(mat.blendMode ? {extras: {sourceBlendMode: mat.blendMode,...(mat.glow?{sourceGlow:mat.glow}:{})}} : {}),
        });
        materialIds.set(key, materialIndex);
      }
      const positions: number[] = [],
        normals: number[] = [],
        uvs: number[] = [],
        indices: number[] = [];
      for (const face of group.faces) {
        let vertices = face.indices.map((i) => mesh.vertices[i]);
        const order = crossedQuadOrder(vertices.map(vertex => vertex.position));
        if (order) { vertices = order.map(i => vertices[i]); onQuadRepair?.(); }
        for (let j = 1; j < vertices.length - 1; j++) {
          // Reflect X and reverse winding together to preserve front-face orientation.
          const triangle = [vertices[0], vertices[j + 1], vertices[j]],
            points = triangle.map((v) => [
              v.position[0] === 0 ? 0 : -v.position[0],
              v.position[1],
              v.position[2],
            ]);
          const a = points[1].map((v, k) => v - points[0][k]),
            b = points[2].map((v, k) => v - points[0][k]);
          const n = [
              a[1] * b[2] - a[2] * b[1],
              a[2] * b[0] - a[0] * b[2],
              a[0] * b[1] - a[1] * b[0],
            ],
            length = Math.hypot(...n) || 1;
          for (let k = 0; k < 3; k++) {
            indices.push(indices.length);
            positions.push(...points[k]);
            uvs.push(...triangle[k].uv);
            const author = triangle[k].normal;
            if (author && !face.flatShaded && Math.hypot(...author) > 0) {
              const l = Math.hypot(...author);
              normals.push(-author[0] / l, author[1] / l, author[2] / l);
            } else normals.push(...n.map((v) => v / length));
          }
        }
      }
      if (indices.length)
        primitives.push({
          attributes: {
            POSITION: accessor(positions, 3, "VEC3", false, true),
            NORMAL: accessor(normals, 3, "VEC3"),
            TEXCOORD_0: accessor(uvs, 2, "VEC2"),
          },
          indices: accessor(indices, 1, "SCALAR", true),
          material: materialIndex,
        });
    }
  }
  return {
    json: {
      asset: { version: "2.0", generator: "mindthecab-m2-b3d-1" },
      extensionsUsed: ["KHR_materials_unlit"],
      extensionsRequired: ["KHR_materials_unlit"],
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives }],
      buffers: [{ uri: "mesh.bin", byteLength }],
      bufferViews: views,
      accessors,
      materials,
      ...(images.length
        ? {
            images,
            textures,
            samplers: [
              { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 },
            ],
          }
        : {}),
    },
    binary: Buffer.concat(chunks),
    textureUrls,
  };
}
