import { Color3, Color4, Engine, FreeCamera, HemisphericLight, MeshBuilder, Scene, StandardMaterial, Vector3, DynamicTexture, Mesh } from '@babylonjs/core';
import { syntheticRoute as route } from '../content/synthetic';
import { sampleTrack, routeLength } from '../core/track';
export function createWorld(canvas: HTMLCanvasElement) {
    // M1 deliberately establishes a WebGL2 baseline; no untested WebGPU path.
    const engine = new Engine(canvas, true, { disableWebGL2Support: false, preserveDrawingBuffer: true });
    const scene = new Scene(engine);
    scene.clearColor = new Color4(.65, .75, .78, 1);
    scene.fogMode = Scene.FOGMODE_LINEAR;
    scene.fogStart = 180;
    scene.fogEnd = 730;
    scene.fogColor = new Color3(.65, .75, .78);
    const camera = new FreeCamera('cab', new Vector3(0, 3, 40), scene);
    camera.minZ = .15;
    camera.maxZ = 1000;
    camera.fov = .9;
    new HemisphericLight('day', new Vector3(.3, 1, .1), scene).intensity = 1;
    function material(name: string, hex: string) { const m = new StandardMaterial(name, scene); m.diffuseColor = Color3.FromHexString(hex); m.specularColor = Color3.Black(); return m; }
    const grass = material('meadow', '#718571'), ballast = material('ballast', '#777970'), steel = material('rail', '#c2c6bf'), timber = material('sleepers', '#4f5149'), concrete = material('platform', '#b4b3a3'), amber = material('edge', '#e3c679'), leaf = material('trees', '#435f4a'), trunk = material('trunk', '#626252'), water = material('water', '#719caa');
    const ground = MeshBuilder.CreateGround('land', { width: 2400, height: 2600 }, scene);
    ground.position = new Vector3(100, -.5, 600);
    ground.material = grass;
    const harbour = MeshBuilder.CreateGround('harbour water', { width: 260, height: 460 }, scene);
    harbour.position = new Vector3(-170, -.35, 60);
    harbour.material = water;
    function box(name: string, w: number, h: number, l: number, s: number, offset: number, mat: StandardMaterial, y = 0) { const p = sampleTrack(route, Math.max(0, Math.min(routeLength(route), s))); const mesh = MeshBuilder.CreateBox(name, { width: w, height: h, depth: l }, scene); mesh.position = new Vector3(p.position.x + Math.cos(p.headingRadians) * offset, p.position.y + y, p.position.z - Math.sin(p.headingRadians) * offset); mesh.rotation.y = p.headingRadians; mesh.rotation.x = -p.pitchRadians; mesh.material = mat; return mesh; }
    for (let s = 0; s < routeLength(route); s += 5) {
        box('track bed', 4, .16, 5.1, s, 0, ballast);
        for (const offset of [-.72, .72])
            box('running rail', .09, .14, 5.1, s, offset, steel, .22);
    }
    for (let s = 0; s < routeLength(route); s += 1.5)
        box('sleeper', 2.4, .13, .25, s, 0, timber, .13);
    for (const station of route.stations) {
        box(station.name + ' platform', 6, .9, 110, station.stopPositionMeters - 12, -5, concrete, .35);
        box('yellow safety line', .18, .025, 109, station.stopPositionMeters - 12, -2.15, amber, .82);
        box('station shelter', 4, .2, 17, station.stopPositionMeters - 20, -5, steel, 3.7);
        for (const d of [-27, -13])
            box('shelter support', .14, 3, .14, station.stopPositionMeters + d, -6, steel, 2.1);
        const backing = box(station.name + ' nameboard', 4.6, 1, .12, station.stopPositionMeters + 12, -5, steel, 2.6);
        const sign = MeshBuilder.CreatePlane('station lettering', { width: 4.6, height: 1 }, scene);
        sign.position.copyFrom(backing.position);
        sign.position.z -= .07;
        sign.rotation.y = backing.rotation.y;
        const texture = new DynamicTexture('station lettering', { width: 1024, height: 256 }, scene, false);
        texture.drawText(station.name.toUpperCase(), null, 160, 'bold 65px sans-serif', '#f4f1df', '#244b4b', true);
        const signMat = material('station sign', '#ffffff');
        signMat.diffuseTexture = texture;
        sign.material = signMat;
        signMat.backFaceCulling = false;
        box('stop marker', .4, 1, .12, station.stopPositionMeters, -2.5, amber, 1.5);
    }
    for (let i = 0; i < 100; i++) {
        const s = 120 + i * 10;
        const p = sampleTrack(route, Math.min(1199, s));
        const off = (i % 2 ? 1 : -1) * (17 + (i * 37 % 70));
        const x = p.position.x + Math.cos(p.headingRadians) * off, z = p.position.z - Math.sin(p.headingRadians) * off;
        const t = MeshBuilder.CreateCylinder('tree', { height: 5, diameterTop: 0, diameterBottom: 4, tessellation: 6 }, scene);
        t.position = new Vector3(x, p.position.y + 3, z);
        t.material = leaf;
        const b = MeshBuilder.CreateCylinder('trunk', { height: 1.5, diameter: .3, tessellation: 5 }, scene);
        b.position = new Vector3(x, p.position.y + .5, z);
        b.material = trunk;
    }
    for (const mat of scene.materials) {
        const meshes = scene.meshes.filter(mesh => mesh.material === mat) as Mesh[];
        if (meshes.length > 1)
            Mesh.MergeMeshes(meshes, true, true);
    }
    for (const mesh of scene.meshes)
        mesh.freezeWorldMatrix();
    return { engine, scene, render(distance: number) { const p = sampleTrack(route, Math.max(0, Math.min(routeLength(route), distance))); camera.position.set(p.position.x, p.position.y + 2.7, p.position.z); const ahead = sampleTrack(route, Math.min(routeLength(route), distance + 65)); camera.setTarget(new Vector3(distance >= routeLength(route) - 1 ? p.position.x + Math.sin(p.headingRadians) * 65 : ahead.position.x, p.position.y + 2.55, distance >= routeLength(route) - 1 ? p.position.z + Math.cos(p.headingRadians) * 65 : ahead.position.z)); scene.render(); }, resize: () => engine.resize() };
}
