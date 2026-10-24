import {
    Color3, DynamicTexture, FreeCamera, Mesh, MeshBuilder, PointLight, Scene,
    StandardMaterial, Texture, TransformNode, Vector3, VertexData,
} from '@babylonjs/core';
import type { CabState } from './cab';

const DEG = Math.PI / 180;
const clamp = (value: number, max: number) => Math.max(0, Math.min(max, Number.isFinite(value) ? value : 0));

/** Clockwise dial sweep, expressed as the rotation of a physical, upward-pointing needle. */
export function artCabNeedleRadians(value: number, maximum: number): number {
    return (130 - 260 * clamp(value, maximum) / maximum) * DEG;
}

/** These are the only illuminated indications supported by the simulation. */
export function artCabReadings(state: CabState) {
    return {
        speedKmh: Math.max(0, state.speedMps * 3.6),
        brakeCylinderKpa: Math.max(0, state.brakeCylinderPressurePa / 1000),
        mainReservoirKpa: Math.max(0, state.mainReservoirPressurePa / 1000),
        doorsClosed: !state.doorsOpen,
        emergencyBrake: state.emergencyBrake,
        // Centre is coast; brake takes precedence, with a separate emergency detent.
        handleRadians: (state.emergencyBrake ? -68 : state.brakeNotch > 0
            ? -clamp(state.brakeNotch, 3) * 18 : clamp(state.powerNotch, 3) * 18) * DEG,
    };
}

/** Camera-local, fully dimensional visual study. It never changes the route camera or world lighting. */
export function createArtCab(scene: Scene, camera: FreeCamera) {
    const root = new TransformNode('art cab / camera-local assembly', scene);
    root.parent = camera;
    const meshes: Mesh[] = [];
    const materials: StandardMaterial[] = [];
    const textures: DynamicTexture[] = [];
    const lights: PointLight[] = [];
    const groups: TransformNode[] = [];
    let enabled = true;
    let disposed = false;

    function material(name: string, hex: string, specular = .25, shine = 45) {
        const mat = new StandardMaterial(`art cab / ${name}`, scene);
        mat.diffuseColor = Color3.FromHexString(hex);
        mat.specularColor = new Color3(specular, specular, specular);
        mat.specularPower = shine;
        mat.ambientColor = new Color3(.08, .08, .075);
        materials.push(mat);
        return mat;
    }
    const paint = material('warm grey green enamel', '#74796b', .32, 65);
    const edge = material('enamel edge', '#8a8e7e', .38, 80);
    const sidePaint = material('side housing', '#62695e', .24);
    const rubber = material('black window rubber', '#141916', .12, 20);
    const black = material('instrument enamel', '#171c19', .3, 75);
    const recess = material('instrument recess', '#080d0b', .08);
    const silver = material('brushed steel', '#b1b5a9', .65, 90);
    const darkSteel = material('screw steel', '#565f58', .6, 90);
    const ivory = material('ivory needle', '#e1ddbe', .3);
    const amber = material('reservoir needle', '#c0a65e', .3);
    const yellow = material('horn and close caps', '#c8a52c', .42, 85);
    const blue = material('door open cap', '#2c5f7e', .4, 85);
    const red = material('emergency stop cap', '#9e2924', .5, 95);
    const glass = material('instrument glass', '#9cae9d', .9, 150);
    glass.alpha = .035;
    glass.backFaceCulling = true;
    const greenLamp = material('doors proved lens', '#324c30', .6, 100);
    const redLamp = material('emergency lens', '#4f1712', .6, 100);

    function group(name: string, x: number, y: number, z: number, parent: TransformNode = root) {
        const node = new TransformNode(`art cab / ${name}`, scene);
        node.parent = parent;
        node.position.set(x, y, z);
        groups.push(node);
        return node;
    }
    function finish(mesh: Mesh, mat: StandardMaterial, x: number, y: number, z: number, parent: TransformNode = root) {
        mesh.parent = parent;
        mesh.position.set(x, y, z);
        mesh.material = mat;
        mesh.isPickable = false;
        mesh.applyFog = false;
        meshes.push(mesh);
        return mesh;
    }
    function box(name: string, width: number, height: number, depth: number, x: number, y: number, z: number, mat: StandardMaterial, parent: TransformNode = root) {
        return finish(MeshBuilder.CreateBox(`art cab / ${name}`, { width, height, depth }, scene), mat, x, y, z, parent);
    }
    // Three rings make a real rolled/bevelled edge, including the surface that catches the cab light.
    function plate(name: string, width: number, height: number, depth: number, bevel: number, x: number, y: number, z: number, mat: StandardMaterial, parent: TransformNode = root) {
        const positions: number[] = [], indices: number[] = [], uvs: number[] = [];
        const ring = (w: number, h: number, cut: number, zz: number) => {
            for (const [xx, yy] of [[-w / 2 + cut, -h / 2], [w / 2 - cut, -h / 2], [w / 2, -h / 2 + cut], [w / 2, h / 2 - cut], [w / 2 - cut, h / 2], [-w / 2 + cut, h / 2], [-w / 2, h / 2 - cut], [-w / 2, -h / 2 + cut]]) {
                positions.push(xx, yy, zz); uvs.push(xx / width + .5, yy / height + .5);
            }
        };
        ring(width - 2 * bevel, height - 2 * bevel, bevel, -depth / 2);
        ring(width, height, bevel * 2, -depth / 2 + bevel);
        ring(width, height, bevel * 2, depth / 2);
        for (let i = 1; i < 7; i++) indices.push(0, i + 1, i, 16, 16 + i, 16 + i + 1);
        for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) {
            const a = r * 8 + i, b = r * 8 + (i + 1) % 8;
            indices.push(a, b, b + 8, a, b + 8, a + 8);
        }
        // Babylon's left-handed front face follows counter-clockwise XY winding.
        for (let i = 0; i < indices.length; i += 3) [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
        const mesh = new Mesh(`art cab / ${name}`, scene);
        const data = new VertexData();
        data.positions = positions; data.indices = indices; data.uvs = uvs;
        const normals: number[] = [];
        VertexData.ComputeNormals(positions, indices, normals); data.normals = normals; data.applyToMesh(mesh);
        mesh.convertToFlatShadedMesh();
        return finish(mesh, mat, x, y, z, parent);
    }
    function disc(name: string, diameter: number, depth: number, x: number, y: number, z: number, mat: StandardMaterial, parent: TransformNode = root, taper = 1) {
        const mesh = MeshBuilder.CreateCylinder(`art cab / ${name}`, { height: depth, diameterBottom: diameter, diameterTop: diameter * taper, tessellation: 64 }, scene);
        mesh.rotation.x = Math.PI / 2;
        return finish(mesh, mat, x, y, z, parent);
    }
    function screw(x: number, y: number, z: number, parent: TransformNode) {
        disc('countersunk fastener', .012, .003, x, y, z, silver, parent);
        const slot = box('screw slot', .007, .0015, .0006, x, y, z - .002, darkSteel, parent);
        slot.rotation.z = .6;
    }
    function canvasTexture(name: string, width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, invertY = true) {
        const texture = new DynamicTexture(`art cab / ${name}`, { width, height }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
        const ctx = texture.getContext() as unknown as CanvasRenderingContext2D;
        draw(ctx); texture.update(invertY); texture.anisotropicFilteringLevel = 8;
        textures.push(texture);
        return texture;
    }
    function textPlate(name: string, text: string, width: number, height: number, x: number, y: number, z: number, parent: TransformNode, options: { background?: string; ink?: string; font?: number } = {}) {
        const texture = canvasTexture(name, 1024, 256, ctx => {
            ctx.fillStyle = options.background ?? '#777c6e'; ctx.fillRect(0, 0, 1024, 256);
            ctx.fillStyle = options.ink ?? '#101a15'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            const lines = text.split('\n');
            ctx.font = `600 ${options.font ?? (lines.length > 1 ? 93 : 112)}px Arial, sans-serif`;
            lines.forEach((line, i) => ctx.fillText(line, 512, 128 + (i - (lines.length - 1) / 2) * 84, 980));
        });
        const mat = material(`${name} print`, '#ffffff', .08);
        mat.diffuseTexture = texture;
        const mesh = MeshBuilder.CreatePlane(`art cab / ${name}`, { width, height }, scene);
        return finish(mesh, mat, x, y, z, parent);
    }

    // A reproducible fine satin finish, rather than a photograph baked into the dashboard.
    // Large-scale shape and illumination still come exclusively from geometry and cab lights.
    const enamelGrain = canvasTexture('satin enamel micrograin', 256, 256, ctx => {
        ctx.fillStyle = '#f4f4ef'; ctx.fillRect(0, 0, 256, 256);
        let seed = 246;
        const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
        for (let i = 0; i < 5000; i++) {
            const tone = 205 + Math.floor(random() * 42);
            ctx.fillStyle = `rgba(${tone},${tone + 2},${tone - 4},.35)`;
            ctx.fillRect(Math.floor(random() * 256), Math.floor(random() * 256), 1, 1);
        }
        ctx.strokeStyle = 'rgba(177,183,167,.13)'; ctx.lineWidth = .6;
        for (let i = 0; i < 20; i++) {
            const x = random() * 256, y = random() * 256;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 2 + random() * 10, y + random() * .6); ctx.stroke();
        }
    });
    enamelGrain.uScale = 3; enamelGrain.vScale = 3;
    for (const mat of [paint, edge, sidePaint]) mat.diffuseTexture = enamelGrain;

    const fascia = group('sloping instrument fascia', 0, -.25, 1.015);
    fascia.scaling.setAll(.68);
    fascia.rotation.x = .18;
    plate('console lower shell', 1.75, .5, .24, .018, 0, -.465, 1.12, sidePaint);
    plate('rolled fascia perimeter', 1.19, .405, .07, .008, 0, 0, 0, edge, fascia);
    plate('instrument panel', 1.158, .375, .02, .004, 0, 0, -.043, paint, fascia);
    // The ledge, rear rim and small gaps give the silhouette depth without obscuring the track.
    plate('window ledge', 1.9, .037, .21, .008, 0, -.149, 1.155, edge);
    box('ledge dark reveal', 1.85, .009, .018, 0, -.159, 1.035, rubber);
    plate('left speaker cover', .208, .098, .012, .003, -.444, .112, -.062, black, fascia);
    for (let i = 0; i < 8; i++) box('speaker ventilation', .15, .0023, .002, -.444, .081 + i * .008, -.07, recess, fascia);
    textPlate('A246 builders plate', 'MTR   •   A246', .162, .021, -.442, .178, -.061, fascia, { background: '#a0a38f', font: 74 });
    for (const x of [-.561, .561]) for (const y of [-.163, .163]) screw(x, y, -.061, fascia);

    function dial(kind: 'speed' | 'pressure', x: number, y: number, radius: number) {
        const body = group(`${kind} instrument`, x, y, -.065, fascia);
        disc(`${kind} mounting flange`, radius * 2.2, .017, 0, 0, 0, black, body);
        for (const angle of [45, 135, 225, 315]) screw(Math.sin(angle * DEG) * radius * 1.04, Math.cos(angle * DEG) * radius * 1.04, -.014, body);
        disc(`${kind} bevel rim`, radius * 2.08, .025, 0, 0, -.012, darkSteel, body, .97);
        disc(`${kind} black bezel`, radius * 2, .022, 0, 0, -.026, black, body, .96);
        const maximum = kind === 'speed' ? 120 : 1000;
        const texture = canvasTexture(`${kind} engraved scale`, 1024, 1024, ctx => {
            const gradient = ctx.createRadialGradient(450, 390, 40, 512, 512, 520);
            gradient.addColorStop(0, '#232a24'); gradient.addColorStop(1, '#0c120f');
            ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1024, 1024);
            ctx.strokeStyle = '#bdbb9b'; ctx.fillStyle = '#d8d5b4'; ctx.lineCap = 'butt';
            const steps = kind === 'speed' ? 60 : 50;
            for (let i = 0; i <= steps; i++) {
                const a = (-130 + i / steps * 260) * DEG;
                const major = i % 5 === 0, inner = major ? 371 : i % 1 === 0 ? 398 : 407;
                ctx.lineWidth = major ? 5 : 2.5; ctx.beginPath();
                ctx.moveTo(512 + Math.sin(a) * inner, 512 - Math.cos(a) * inner);
                ctx.lineTo(512 + Math.sin(a) * 429, 512 - Math.cos(a) * 429); ctx.stroke();
                if (major) {
                    ctx.font = `${kind === 'speed' ? 62 : 53}px Arial, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                    ctx.fillText(String(i / steps * maximum), 512 + Math.sin(a) * 316, 512 - Math.cos(a) * 316);
                }
            }
            ctx.textAlign = 'center'; ctx.fillStyle = '#d6d1ab';
            ctx.font = '48px Arial, sans-serif'; ctx.fillText(kind === 'speed' ? 'km/h' : 'kPa', 512, 727);
            ctx.font = '25px Arial, sans-serif';
            if (kind === 'pressure') {
                ctx.fillStyle = '#dedbc1'; ctx.fillText('BRAKE CYLINDER', 512, 577);
                ctx.fillStyle = '#c0a65e'; ctx.fillText('MAIN RESERVOIR', 512, 623);
            } else {
                ctx.fillStyle = '#a7aa91'; ctx.fillText('SPEED', 512, 604);
                ctx.strokeStyle = '#a7aa91'; ctx.lineWidth = 2;
                ctx.strokeRect(477, 459, 70, 91);
                ctx.beginPath(); ctx.moveTo(483, 465); ctx.lineTo(541, 542); ctx.moveTo(541, 465); ctx.lineTo(483, 542); ctx.stroke();
            }
            ctx.font = '20px Arial, sans-serif'; ctx.fillStyle = '#7b846e'; ctx.fillText('A246  ·  INSTRUMENT', 512, 805);
        }, false); // Babylon discs use the opposite V convention to its planes.
        const faceMat = material(`${kind} dial face`, '#ffffff', .03);
        faceMat.diffuseTexture = texture;
        faceMat.emissiveColor = new Color3(.08, .085, .066);
        const face = MeshBuilder.CreateDisc(`art cab / ${kind} recessed face`, { radius: radius * .925, tessellation: 96 }, scene);
        finish(face, faceMat, 0, 0, -.039, body);
        function needle(name: string, mat: StandardMaterial, length: number) {
            const pivot = group(name, 0, 0, -.045, body);
            const needleMesh = new Mesh(`art cab / ${name} blade`, scene);
            const vertex = new VertexData();
            const outline = [-.002, -.019, .002, -.019, .0034, .025, .0009, length, -.0009, length, -.0034, .025];
            const positions: number[] = [];
            for (const z of [-.0008, .0008]) for (let i = 0; i < outline.length; i += 2) positions.push(outline[i], outline[i + 1], z);
            const front = [0, 1, 2, 0, 2, 5, 5, 2, 3, 5, 3, 4];
            const indices = [...front];
            for (let i = 0; i < front.length; i += 3) indices.push(front[i] + 6, front[i + 2] + 6, front[i + 1] + 6);
            for (let a = 0; a < 6; a++) { const b = (a + 1) % 6; indices.push(a, b + 6, b, a, a + 6, b + 6); }
            vertex.positions = positions; vertex.indices = indices;
            const normals: number[] = []; VertexData.ComputeNormals(vertex.positions, vertex.indices, normals); vertex.normals = normals;
            vertex.applyToMesh(needleMesh);
            finish(needleMesh, mat, 0, 0, 0, pivot);
            return pivot;
        }
        const primary = needle(`${kind} primary needle`, ivory, radius * .79);
        const secondary = kind === 'pressure' ? needle('main reservoir needle', amber, radius * .7) : undefined;
        if (secondary) secondary.position.z -= .002;
        disc(`${kind} needle boss`, .015, .006, 0, 0, -.052, silver, body);
        disc(`${kind} black hub`, .008, .007, 0, 0, -.056, black, body);
        disc(`${kind} protective glass`, radius * 1.86, .0008, 0, 0, -.06, glass, body);
        // Restrained geometric glint, kept outside the scale/needle reading area.
        const glintMat = material(`${kind} glass glint`, '#e2e7d8', .1); glintMat.alpha = .11; glintMat.disableLighting = true;
        const arc = MeshBuilder.CreateTube(`art cab / ${kind} glass edge glint`, { path: Array.from({ length: 18 }, (_, i) => {
            const a = (-68 + i * 4) * DEG; return new Vector3(Math.sin(a) * radius * .86, Math.cos(a) * radius * .86, -.061);
        }), radius: .0007, tessellation: 4 }, scene);
        finish(arc, glintMat, 0, 0, 0, body);
        return { primary, secondary };
    }
    const pressure = dial('pressure', -.185, -.031, .119);
    const speed = dial('speed', .135, -.031, .108);

    function roundButton(name: string, x: number, y: number, radius: number, cap: StandardMaterial, mushroom = false) {
        disc(`${name} mounting washer`, radius * 2.43, .008, x, y, -.066, silver, fascia);
        disc(`${name} black socket`, radius * 2.17, .012, x, y, -.073, rubber, fascia);
        disc(`${name} cap`, radius * 2, mushroom ? .028 : .014, x, y, mushroom ? -.092 : -.083, cap, fascia, mushroom ? 1.15 : .94);
    }
    roundButton('emergency stop', -.012, .113, .026, red, true);
    textPlate('emergency stop legend', 'EMERGENCY\nSTOP', .112, .033, .079, .129, -.062, fascia);
    roundButton('horn', -.012, -.033, .022, yellow);
    textPlate('horn legend', 'HORN', .062, .016, -.012, -.077, -.062, fascia);
    roundButton('doors closed', -.136, .114, .009, greenLamp);
    textPlate('doors closed legend', 'DOORS\nCLOSED', .083, .036, -.136, .151, -.062, fascia);
    roundButton('emergency brake indication', .252, -.137, .008, redLamp);
    textPlate('emergency brake legend', 'EMERGENCY BRAKE', .13, .016, .249, -.167, -.062, fascia);
    textPlate('pressure legend', 'BRAKE CYLINDER / MAIN RESERVOIR', .265, .018, -.186, -.173, -.062, fascia, { font: 64 });

    function doorPanel(side: 'LEFT' | 'RIGHT', x: number) {
        const panel = group(`${side.toLowerCase()} door station`, x, -.067, -.02, fascia);
        panel.rotation.y = side === 'LEFT' ? -.11 : .11;
        plate('door panel shadow gap', .218, .211, .025, .004, 0, 0, -.047, rubber, panel);
        plate('door switch panel', .209, .202, .023, .005, 0, 0, -.06, sidePaint, panel);
        textPlate(`${side} door open legend`, 'OPEN', .065, .018, -.045, .078, -.074, panel);
        textPlate(`${side} door close legend`, 'CLOSE', .065, .018, .045, .078, -.074, panel);
        for (const [xx, mat, name] of [[-.045, blue, 'open'], [.045, yellow, 'close']] as const) {
            plate(`${side} ${name} switch bezel`, .067, .059, .012, .004, xx, .031, -.078, silver, panel);
            plate(`${side} ${name} switch gasket`, .056, .048, .006, .003, xx, .031, -.087, rubber, panel);
            plate(`${side} ${name} pushbutton`, .046, .039, .009, .002, xx, .031, -.094, mat, panel);
        }
        textPlate(`${side} door station label`, `${side} HAND DOORS`, .162, .021, 0, -.03, -.074, panel, { background: '#a19f85', font: 65 });
        textPlate(`${side} door warning label`, 'Door P/B enabled', .16, .019, 0, -.063, -.074, panel, { background: '#a19f85', font: 61 });
        for (const xx of [-.09, .09]) for (const yy of [-.085, .085]) screw(xx, yy, -.075, panel);
    }
    doorPanel('LEFT', -.441);
    doorPanel('RIGHT', .421);

    // The combined controller is a real upright spindle and rotating handle on a cast housing.
    plate('controller housing', .32, .27, .25, .014, .65, -.326, .97, edge);
    const controller = group('power brake controller', .55, -.25, .9);
    const pedestal = finish(MeshBuilder.CreateCylinder('art cab / controller pedestal', { diameter: .115, height: .115, tessellation: 64 }, scene), silver, 0, 0, 0, controller);
    const band = textPlate('controller detent plate', 'B3  B2  B1   N   P1  P2  P3', .18, .035, 0, -.065, -.062, controller, { background: '#b8b9aa', font: 65 });
    band.rotation.x = -.08;
    const handle = group('combined power brake handle', 0, .065, 0, controller);
    finish(MeshBuilder.CreateCylinder('art cab / controller spindle cap', { diameter: .105, height: .018, tessellation: 48 }, scene), black, 0, 0, 0, handle);
    plate('controller red arm', .155, .028, .046, .006, -.066, .014, 0, red, handle);
    const grip = finish(MeshBuilder.CreateCylinder('art cab / handle grip', { height: .115, diameter: .047, tessellation: 32 }, scene), black, -.137, .038, 0, handle);
    grip.rotation.z = Math.PI / 2;
    for (let i = 0; i < 5; i++) {
        const rib = finish(MeshBuilder.CreateTorus('art cab / grip rib', { diameter: .046, thickness: .002, tessellation: 24 }, scene), rubber, -.174 + i * .019, .038, 0, handle);
        rib.rotation.z = Math.PI / 2;
    }
    textPlate('controller title', 'POWER / BRAKE', .17, .023, .65, -.346, .838, root, { background: '#8a8e7e', font: 100 });
    // Small physical black rubber seals and painted pillars follow the viewport edges.
    const leftFrame = group('left window jamb', 0, 0, 1.19);
    const rightFrame = group('right window jamb', 0, 0, 1.19);
    for (const [side, frame] of [[-1, leftFrame], [1, rightFrame]] as const) {
        plate('painted window pillar', .102, 1.2, .074, .012, side * .047, .2, .012, edge, frame);
        plate('window rubber seal', .028, 1.12, .036, .006, 0, .2, -.031, rubber, frame);
        box('seal fine inner bead', .004, 1.12, .003, -side * .013, .2, -.052, black, frame);
    }
    box('lower windscreen rubber', 2.7, .025, .035, 0, -.123, 1.185, rubber);
    box('lower windscreen inner bead', 2.7, .005, .006, 0, -.112, 1.16, black);

    for (const [name, position, color, intensity] of [
        ['soft cab daylight', new Vector3(-.36, .25, .45), new Color3(1, .94, .79), 1.6],
        ['instrument fill', new Vector3(.5, -.03, .38), new Color3(.72, .83, .86), .9],
    ] as const) {
        const light = new PointLight(`art cab / ${name}`, position, scene);
        light.parent = root; light.diffuse = color; light.intensity = intensity; light.range = 2.5;
        light.includedOnlyMeshes = meshes; lights.push(light);
    }
    const frameWidth = () => {
        const aspect = scene.getEngine().getAspectRatio(camera);
        const halfWidth = Math.tan(camera.fov / 2) * aspect * 1.19;
        leftFrame.position.x = -halfWidth + .018;
        rightFrame.position.x = halfWidth - .018;
    };
    frameWidth();
    return {
        setEnabled(value: boolean) { enabled = value; root.setEnabled(value); for (const light of lights) light.setEnabled(value); },
        render(state: CabState) {
            if (disposed) return;
            frameWidth();
            const reading = artCabReadings(state);
            speed.primary.rotation.z = artCabNeedleRadians(reading.speedKmh, 120);
            pressure.primary.rotation.z = artCabNeedleRadians(reading.brakeCylinderKpa, 1000);
            pressure.secondary!.rotation.z = artCabNeedleRadians(reading.mainReservoirKpa, 1000);
            handle.rotation.y = reading.handleRadians;
            greenLamp.emissiveColor.set(reading.doorsClosed ? .22 : 0, reading.doorsClosed ? .65 : 0, reading.doorsClosed ? .12 : 0);
            greenLamp.diffuseColor = Color3.FromHexString(reading.doorsClosed ? '#69a942' : '#263322');
            redLamp.emissiveColor.set(reading.emergencyBrake ? 1 : 0, reading.emergencyBrake ? .025 : 0, reading.emergencyBrake ? .006 : 0);
            redLamp.diffuseColor = Color3.FromHexString(reading.emergencyBrake ? '#ef3825' : '#4f1712');
        },
        resources: () => ({ meshes: meshes.length, materials: materials.length, textures: textures.length,
            estimatedTextureDecodedBytes: textures.reduce((sum, texture) => { const size = texture.getSize(); return sum + size.width * size.height * 4; }, 0), enabled: enabled && !disposed }),
        dispose() {
            if (disposed) return;
            disposed = true;
            for (const light of lights) light.dispose();
            root.dispose(false);
            for (const mat of materials) mat.dispose(false, false);
            for (const texture of textures) texture.dispose();
        },
    };
}
