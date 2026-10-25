import { Color3, HemisphericLight, Mesh, PBRMaterial, PointLight, RawTexture, Scene, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';
import type { TrackSample } from '../../../src/core/contracts';

/** A deliberately bounded visual study. Positions remain in the imported route's frame. */
export const ART_WORLD_BOUNDS = { start: 390, platformStart: 400, platformEnd: 520, end: 870 } as const;
type Surface = 'concrete' | 'slab' | 'tile' | 'orange' | 'dark' | 'steel' | 'rail' | 'rust' | 'rubber' | 'yellow' | 'glass' | 'glint' | 'warm' | 'cool' | 'sign';
type Batch = { positions: number[]; normals: number[]; colors: number[]; uvs: number[]; indices: number[]; surface: Surface; section: number; leafId?: string };
const CHUNK = 24;
const BOX = VertexData.CreateBox({ size: 1 });

function seeded(seed: number) {
    let state = seed;
    return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}

/** Small repeatable material maps; no remote assets or canvas/browser dependency. */
function surfaceTexture(scene: Scene, kind: 'concrete' | 'tile' | 'orange') {
    const size = 256, pixels = new Uint8Array(size * size * 4), random = seeded(kind === 'concrete' ? 827 : 153);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const grain = (random() - .5) * (kind === 'concrete' ? 24 : 7);
        const cloud = Math.sin(x * .061 + Math.sin(y * .024) * 2) * Math.cos(y * .043) * 7;
        const joint = kind === 'tile' && (x < 2 || y < 2) ? -45 : 0;
        const drip = kind === 'concrete' && x % 57 < 3 ? -10 * Math.max(0, Math.sin(y * .014)) : 0;
        const base = kind === 'orange' ? [190, 96, 35] : kind === 'tile' ? [179, 168, 142] : [112, 109, 98];
        for (let c = 0; c < 3; c++) pixels[i + c] = Math.max(0, Math.min(255, base[c] + grain + cloud + joint + drip));
        pixels[i + 3] = 255;
    }
    const texture = RawTexture.CreateRGBATexture(pixels, size, size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    texture.name = `art/${kind}-256`; texture.wrapU = Texture.WRAP_ADDRESSMODE; texture.wrapV = Texture.WRAP_ADDRESSMODE;
    return texture;
}

export function createArtWorld(scene: Scene, sample: (distance: number) => TrackSample, options: { offlineMovingDoors?: boolean } = {}) {
    const root = new TransformNode('art/station-and-tunnel', scene);
    const textures: Texture[] = [surfaceTexture(scene, 'concrete'), surfaceTexture(scene, 'tile'), surfaceTexture(scene, 'orange')];
    const materials = new Map<Surface, PBRMaterial>();
    function material(name: Surface, color: string, roughness: number, metallic = 0, glow = 0) {
        const m = new PBRMaterial(`art/${name}`, scene);
        // Authored swatches are sRGB. PBR albedo uniforms are linear; omitting this conversion washes dark metal to grey.
        m.albedoColor = Color3.FromHexString(color).toLinearSpace(); m.roughness = roughness; m.metallic = metallic;
        m.emissiveColor = m.albedoColor.scale(glow); m.environmentIntensity = .2; m.maxSimultaneousLights = 4;
        materials.set(name, m); return m;
    }
    material('concrete', '#aaa99e', .96).albedoTexture = textures[0];
    material('slab', '#484941', .95).albedoTexture = textures[0];
    material('tile', '#e3dbc5', .58, .04, .22).albedoTexture = textures[1];
    material('orange', '#ff9c36', .57, .07, .24).albedoTexture = textures[2];
    material('dark', '#232824', .74, .22, .015);
    material('steel', '#707770', .38, .35, .045);
    material('rail', '#9aa7a5', .24, .48, .025);
    material('rust', '#61503e', .81, .24);
    material('rubber', '#171d1d', .92);
    material('yellow', '#d7b34a', .63, .05, .09);
    const glass = material('glass', '#a8b9ae', .18, .05, .11);
    glass.alpha = .13; glass.backFaceCulling = false; glass.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    const glint = material('glint', '#c6d0c5', .4, .05, .6); glint.alpha = .13;
    material('warm', '#fff1c6', .7, 0, 2.4);
    material('cool', '#d5e5dc', .7, 0, 2.3);
    material('sign', '#dedbc2', .9, 0, .35);
    // Generated bitmap is color only. Procedural concrete remains a complete load-failure fallback.
    let concreteBitmap: Texture | undefined;
    if (typeof document !== 'undefined') {
        concreteBitmap = new Texture('/content/art-study/materials/concrete-v1.png', scene, false, false, Texture.TRILINEAR_SAMPLINGMODE, () => {
            materials.get('concrete')!.albedoTexture = concreteBitmap!;
            materials.get('slab')!.albedoTexture = concreteBitmap!;
        });
        concreteBitmap.name = 'art/generated-concrete-color';
        textures.push(concreteBitmap);
    }
    const batches = new Map<string, Batch>();
    const doorLeaves = new Map<string, TransformNode>();
    let activeLeaf: string | undefined;
    function batch(surface: Surface, distance: number) {
        const section = Math.floor((distance - ART_WORLD_BOUNDS.start) / CHUNK), key = `${activeLeaf ?? surface}/${surface}/${section}`;
        let b = batches.get(key);
        if (!b) { b = { positions: [], normals: [], colors: [], uvs: [], indices: [], surface, section, leafId: activeLeaf }; batches.set(key, b); }
        return b;
    }
    function frame(distance: number) {
        const pose = sample(distance), heading = pose.headingRadians, pitch = pose.pitchRadians;
        const right = new Vector3(Math.cos(heading), 0, -Math.sin(heading));
        const forward = new Vector3(Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), Math.cos(heading) * Math.cos(pitch));
        const up = Vector3.Cross(forward, right);
        return { origin: new Vector3(pose.position.x, pose.position.y, pose.position.z), right, forward, up };
    }
    function box(surface: Surface, d: number, x: number, y: number, width: number, height: number, depth: number) {
        const b = batch(surface, d), offset = b.positions.length / 3, f = frame(d);
        const positions = BOX.positions!, normals = BOX.normals!, uvs = BOX.uvs!;
        for (let i = 0; i < positions.length; i += 3) {
            const px = x + (activeLeaf ? .13 : 0) + positions[i] * width, py = y + positions[i + 1] * height, pz = positions[i + 2] * depth;
            b.positions.push(f.origin.x + f.right.x * px + f.up.x * py + f.forward.x * pz, f.origin.y + f.up.y * py + f.forward.y * pz, f.origin.z + f.right.z * px + f.up.z * py + f.forward.z * pz);
            const nx = normals[i], ny = normals[i + 1], nz = normals[i + 2];
            b.normals.push(f.right.x * nx + f.up.x * ny + f.forward.x * nz, f.up.y * ny + f.forward.y * nz, f.right.z * nx + f.up.z * ny + f.forward.z * nz);
            const practical = surface === 'warm' || surface === 'cool' || surface === 'glint' || surface === 'glass';
            const cavity = surface === 'concrete' ? (x < -2.2 ? .48 : y < 0 ? .56 : y > 4 && x < 2 ? .7 : 1) : 1;
            const ao = practical ? 1 : cavity * (ny < -.5 ? .43 : ny > .5 ? 1 : .83);
            b.colors.push(ao, ao, ao, 1);
            const face = i / 12 | 0;
            // Material texels correspond to metres; long surfaces retain useful close detail.
            const uScale = face < 2 ? width : face < 4 ? depth : width;
            const vScale = face < 4 ? height : depth;
            b.uvs.push(uvs[i / 3 * 2] * uScale, uvs[i / 3 * 2 + 1] * vScale);
        }
        for (const index of BOX.indices!) b.indices.push(offset + index);
    }
    /** Faceted cross section extruded along the actual sampled route. */
    function strip(surface: Surface, d0: number, d1: number, ax: number, ay: number, bx: number, by: number) {
        const b = batch(surface, (d0 + d1) / 2), offset = b.positions.length / 3;
        const point = (d: number, x: number, y: number) => { const f = frame(d); return f.origin.add(f.right.scale(x)).add(f.up.scale(y)); };
        const pts = [point(d0, ax, ay), point(d0, bx, by), point(d1, bx, by), point(d1, ax, ay)];
        const normal = Vector3.Cross(pts[1].subtract(pts[0]), pts[3].subtract(pts[0])).normalize();
        for (const p of pts) { b.positions.push(p.x, p.y, p.z); b.normals.push(normal.x, normal.y, normal.z); b.colors.push(.72, .72, .72, 1); }
        const w = Math.hypot(bx - ax, by - ay), length = d1 - d0;
        // LH front-face winding must oppose the cross product used for the inward lighting normal.
        b.uvs.push(0, 0, w, 0, w, length, 0, length); b.indices.push(offset, offset + 2, offset + 1, offset, offset + 3, offset + 2);
    }
    // Track: separate rail foot, web and polished crown with positively modelled fasteners.
    for (let d = 390; d < 870; d += 3) {
        const c = d + 1.5;
        box('slab', c, 0, -.43, 5.5, .34, 3.02);
        box('dark', c, 0, -.244, .42, .012, 3.02); // drainage channel
        for (const x of [-.7175, .7175]) {
            box('rust', c, x, -.08, .15, .04, 3.025);
            box('rust', c, x, -.015, .047, .12, 3.025);
            box('rail', c, x, .058, .073, .032, 3.025);
            box('glint', c, x - .02, .075, .013, .006, 3.025);
        }
        box('concrete', c, -2.27, -.02, .6, .28, 3.02);
        box('dark', c, -2.04, .125, .035, .016, 3.02);
    }
    for (let d = 390; d < 870; d += .66) {
        box('concrete', d, 0, -.23, 2.22, .18, .24);
        for (const x of [-.7175, .7175]) {
            box('rubber', d, x, -.12, .3, .045, .29);
            for (const side of [-1, 1]) box('steel', d, x + side * .099, -.072, .055, .047, .10);
        }
    }
    // Platform walls and plenum. A narrow track box opens into a much wider lit room on the right.
    for (let d = 390; d < 520; d += 4) {
        const c = Math.min(d + 2, 519), length = Math.min(4.02, 520 - d);
        box('concrete', c, -2.87, 2.03, .42, 4.65, length);
        box('concrete', c, 1.9, 4.35, 10.2, .3, length);
        box('slab', c, 4.65, .42, 5.65, 1.1, length);
        box('tile', c, 4.65, 1.005, 5.65, .07, length);
        box('dark', c, 1.87, .9, .09, .3, length);
        box('yellow', c, 2.12, 1.048, .2, .012, length);
        box('concrete', c, 7.35, 2.65, .26, 3.3, length);
        box('orange', c, 7.2, 2.48, .08, 2.82, length - .045);
        box('steel', c, 7.14, 1.15, .08, .15, length);
        // Long cable runs, with shadowed structural ribs, read clearly in peripheral vision.
        for (let n = 0; n < 7; n++) box('rubber', c, -2.62, .8 + n * .36, .065, .055, length);
        for (const x of [-1.4, -.35]) {
            box('dark', c, x, 4.05, .38, .12, length);
            box('steel', c, x - .17, 4.12, .025, .12, length);
            box('steel', c, x + .17, 4.12, .025, .12, length);
        }
        box('dark', c, 1.92, 4.07, .28, .20, length);
        box('steel', c, 2.04, 3.91, .035, .028, length);
        box('dark', c, 1.94, 1.13, .2, .16, length);
    }
    // Modular platform screen doors: clear glazing, deep black frames, fine yellow safety edges.
    for (let d = 390; d + 3 <= 520; d += 3) {
        box('dark', d, 1.94, 2.56, .14, 2.9, .11);
        box('yellow', d + .07, 1.856, 2.45, .012, 2.2, .026);
        const pocketRail = options.offlineMovingDoors && d >= 423 && d <= 441;
        box('steel', d + 1.5, 1.94, 1.18, pocketRail ? .4 : .12, .08, 2.94);
        box('dark', d + 1.5, 1.94, 3.95, pocketRail ? .4 : .16, .12, 2.94);
        if (options.offlineMovingDoors && [426, 432, 438].includes(d)) {
            // Representative authored sliding bays, not surveyed platform hardware.
            // Alternate fixed bays provide pockets; leaf geometry sits 130 mm
            // platformward so all plates/stiles clear fixed glazing and posts.
            // Deepened fixed rails continue across the moving bays and their pockets.
            // Every leaf carries its own bars/trim.
            for (const [side, sign] of [['left', -1], ['right', 1]] as const) {
                const id = `art/psd/${d}/${side}`;
                const leaf = new TransformNode(id, scene); leaf.parent = root;
                const forward = frame(d + 1.5).forward;
                leaf.metadata = { remasterDoor: { bayMeters: d + 1.5, travelMeters: 1.38, slideVector: [forward.x * sign * 1.38, forward.y * sign * 1.38, forward.z * sign * 1.38] } };
                doorLeaves.set(id, leaf); activeLeaf = id;
                const center = d + 1.5 + sign * .705;
                box('glass', center, 1.97, 2.57, .018, 2.72, 1.39);
                box('steel', center, 1.95, 2.32, .045, .035, 1.39);
                box('dark', d + 1.5 + sign * .014, 1.94, 2.57, .065, 2.72, .025);
                box('glint', center + sign * .4, 1.954, 2.7, .012, 2.32, .026);
                box('steel', d + 1.5 + sign * .11, 1.899, 2.30, .018, .105, .13);
                box('yellow', d + 1.5 + sign * .11, 1.887, 2.31, .006, .055, .04);
                activeLeaf = undefined;
            }
        } else {
            box('glass', d + 1.48, 1.97, 2.57, .018, 2.72, 2.82);
            box('steel', d + 1.48, 1.95, 2.32, .045, .035, 2.8);
            box('glint', d + .36, 1.954, 2.7, .012, 2.32, .026);
            box('glint', d + 2.1, 1.953, 3.2, .012, .035, .58);
            // Small silver door plates, without invented operating indications.
            box('steel', d + 1.53, 1.899, 2.30, .018, .105, .13);
            box('yellow', d + 1.52, 1.887, 2.31, .006, .055, .04);
        }
    }
    for (let d = 391; d < 520; d += 6) {
        box('dark', d, -2.58, 2.02, .09, 2.95, .045);
        for (let n = 0; n < 7; n++) box('steel', d, -2.54, .8 + n * .36, .08, .035, .12);
        for (const x of [-1.4, -.35]) for (const z of [-.37, 0, .37]) box('steel', d + z, x, 3.98, .37, .025, .035);
        box('dark', d, -.7, 4.14, 3.7, .11, .13);
        // Warm practical fittings on platform and service strip on the left.
        box('dark', d, 3.8, 4.04, .45, .12, 2.3);
        box('warm', d, 3.8, 3.968, .30, .025, 2.15);
        box('steel', d, -2.58, 2.93, .12, .22, .48);
        box('cool', d, -2.50, 2.93, .055, .13, .35);
        box('steel', d, 5.8, 4.07, .10, .08, 5.9);
    }
    for (let d = 396; d < 520; d += 12) {
        box('dark', d, 4.9, 2.66, .7, 3.25, .7);
        box('orange', d, 4.9, 2.65, .74, 3.08, .74);
        box('steel', d, 4.9, 1.19, .76, .16, .76);
        for (const y of [1.65, 2.35, 3.05]) box('dark', d, 4.514, y, .008, .012, .72);
        // Benches, ceiling baffles and black wayfinding boards give the room real depth.
        box('steel', d + 3.5, 6.25, 1.51, .62, .10, 2.1);
        box('steel', d + 3.5, 6.48, 1.78, .07, .48, 2.1);
        for (const z of [-.72, .72]) box('dark', d + 3.5 + z, 6.25, 1.27, .09, .45, .1);
        box('dark', d + 3, 3.6, 3.48, 2.5, .40, .08);
        // Modest non-operational directional marks, deliberately not railway signals.
        box('sign', d + 2.949, 3.0, 3.48, .18, .10, .012);
        box('sign', d + 2.949, 3.31, 3.48, .34, .07, .012);
        box('sign', d + 2.949, 3.92, 3.48, .46, .07, .012);
        for (let z = 0; z < 10; z += .7) box('steel', d + z, 5.0, 4.11, 4.4, .15, .05);
    }
    // The station ends at a substantial portal rather than a thin cut plane.
    box('concrete', 520, 5.05, 2.65, 4.5, 3.3, .65);
    box('dark', 520, 1.93, 2.58, .32, 3.12, .3);
    box('concrete', 520, 0, 4.34, 5.8, .42, .8);
    // Segmented horseshoe tunnel, built from route samples so curves and gradient stay coherent.
    const arch = [[-2.75, -.3], [-2.75, 2.7], [-2.36, 3.69], [-1.42, 4.32], [0, 4.55], [1.42, 4.32], [2.36, 3.69], [2.75, 2.7], [2.75, -.3]];
    for (let d = 520; d < 870; d += 3) {
        const end = Math.min(870, d + 3);
        for (let i = 0; i < arch.length - 1; i++) strip('concrete', d, end, ...arch[i] as [number, number], ...arch[i + 1] as [number, number]);
        for (let n = 0; n < 7; n++) box('rubber', d + 1.5, -2.57, .75 + n * .30, .066, .055, 3.02);
        for (let n = 0; n < 3; n++) box('rubber', d + 1.5, 2.57, .72 + n * .24, .065, .055, 3.02);
        box('concrete', d + 1.5, 2.32, .03, .66, .30, 3.02);
        box('dark', d + 1.5, -1.1, 4.2, .3, .12, 3.02);
    }
    for (let d = 523; d < 870; d += 6) {
        // Thin transverse lining joints are strips, not a flat corridor texture.
        for (let i = 0; i < arch.length - 1; i++) strip('dark', d, d + .027, ...arch[i] as [number, number], ...arch[i + 1] as [number, number]);
        for (const side of [-1, 1]) {
            box('dark', d, side * 2.58, 2.55, .20, .23, .25);
            box('cool', d, side * 2.455, 2.56, .075, .12, .15);
            box('dark', d, side * 2.55, 1.47, .10, 1.9, .05);
        }
        // Cable tray mounting rung on left overhead.
        box('steel', d, -1.1, 4.13, .38, .035, .09);
    }
    for (let d = 535; d < 860; d += 42) {
        box('dark', d, 2.62, 1.49, .25, 1.5, .9);
        box('steel', d, 2.466, 1.49, .035, 1.38, .79);
        box('rubber', d, 2.441, 1.49, .012, 1.25, .66);
        box('yellow', d, 2.43, 2.14, .015, .04, .4);
    }
    const meshes: Mesh[] = [];
    let vertices = 0, triangles = 0;
    for (const b of batches.values()) {
        const mesh = new Mesh(b.leafId ? `${b.leafId}/${b.surface}/section-${b.section}` : `art/${b.surface}/section-${b.section}`, scene), data = new VertexData();
        data.positions = b.positions; data.normals = b.normals; data.colors = b.colors; data.uvs = b.uvs; data.indices = b.indices;
        data.applyToMesh(mesh); mesh.material = materials.get(b.surface)!; mesh.parent = b.leafId ? doorLeaves.get(b.leafId)! : root;
        mesh.isPickable = false; if (!b.leafId) mesh.freezeWorldMatrix(); meshes.push(mesh);
        vertices += b.positions.length / 3; triangles += b.indices.length / 3;
    }
    const ambient = new HemisphericLight('art/soft architectural fill', new Vector3(.3, 1, -.2), scene);
    ambient.parent = root; ambient.diffuse = new Color3(.82, .79, .68); ambient.groundColor = new Color3(.06, .065, .06); ambient.intensity = .22;
    ambient.includedOnlyMeshes = meshes;
    const lamps = [0, 1, 2].map(i => {
        const light = new PointLight(`art/local practical ${i}`, Vector3.Zero(), scene);
        light.parent = root; light.diffuse = new Color3(1, .88, .65); light.intensity = 16; light.range = 22;
        light.includedOnlyMeshes = meshes; light.falloffType = PointLight.FALLOFF_PHYSICAL; return light;
    });
    const lights = [ambient, ...lamps];
    const lightOffsets = [0, 13, 34];
    let enabled = true;
    function render(distance: number) {
        if (!enabled) return;
        const station = distance < 520;
        ambient.intensity = station ? .22 : .085;
        for (let i = 0; i < lamps.length; i++) {
            const d = Math.max(392, Math.min(866, distance + lightOffsets[i]));
            const pose = sample(d), platform = d < 520, x = platform ? 2.2 : 0;
            const sh = Math.sin(pose.headingRadians), ch = Math.cos(pose.headingRadians), sp = Math.sin(pose.pitchRadians), cp = Math.cos(pose.pitchRadians);
            lamps[i].position.set(pose.position.x + ch * x - sh * sp * 3.7, pose.position.y + cp * 3.7, pose.position.z - sh * x - ch * sp * 3.7);
            lamps[i].intensity = platform ? 17 : 5;
            lamps[i].diffuse.set(1, platform ? .87 : .94, platform ? .66 : .85);
        }
    }
    render(445);
    return {
        setEnabled(value: boolean) { if (enabled === value) return; enabled = value; root.setEnabled(value); for (const light of lights) light.setEnabled(value); },
        render,
        resources: () => ({ enabled, activeMeshes: enabled ? scene.getActiveMeshes().data.filter((mesh, i) => i < scene.getActiveMeshes().length && mesh.name.startsWith('art/')).length : 0, meshes: meshes.length, vertices, triangles, materials: materials.size, textures: textures.length, decodedTextureBytes: 3 * 256 * 256 * 4 + (concreteBitmap?.isReady() ? concreteBitmap.getSize().width * concreteBitmap.getSize().height * 4 : 0), lights: lights.length, platformStartMeters: 400, platformEndMeters: 520, studyEndMeters: 850 }),
        dispose() { root.dispose(); for (const light of lights) light.dispose(); for (const m of materials.values()) m.dispose(); for (const t of textures) t.dispose(); },
    };
}
