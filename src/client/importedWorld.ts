import '@babylonjs/loaders/glTF';
import { Engine, Scene, SceneLoader, FreeCamera, Vector3, Color3, Color4, HemisphericLight, TransformNode, PBRMaterial } from '@babylonjs/core';
import type { ImportedService } from '../content/imported';
import type { TrackSample } from '../core/contracts';
/** Asset placement is owned by the importer. The renderer only applies its poses. */
export async function createImportedWorld(canvas: HTMLCanvasElement, service: ImportedService, sample: (distance: number) => TrackSample, eye: {
    xMeters: number;
    yMeters: number;
    zMeters: number;
}, cameraPitchRadians = .191986217719376) {
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, disableWebGL2Support: false });
    const scene = new Scene(engine);
    scene.clearColor = new Color4(.015, .02, .025, 1);
    const camera = new FreeCamera('Imported train driver', new Vector3(0, 2.5, 0), scene);
    camera.minZ = .08;
    camera.maxZ = 800;
    camera.fov = Math.PI / 4;
    const light = new HemisphericLight('legacy diffuse', new Vector3(0, 1, 0), scene);
    light.intensity = 1;
    const meshIds = [...new Set(service.placements.map(p => p.assetId))];
    let loadedAssets = 0;
    const textureUrls = new Set<string>();
    let geometryBytes = 0;
    for (const id of meshIds) {
        const asset = service.assets[id];
        if (!asset)
            throw new Error(`Missing placed mesh ${id}`);
        const response = await fetch(asset.url);
        if (!response.ok)
            throw new Error(`Mesh ${response.status}: ${asset.url}`);
        const document = await response.json();
        // Resolve standard glTF URIs before passing an in-memory document to Babylon.
        // This preserves root-relative manifest URLs and avoids loader root concatenation.
        for (const resource of [...(document.images ?? []), ...(document.buffers ?? [])])
            if (resource.uri)
                resource.uri = new URL(resource.uri, new URL(asset.url, location.href)).href;
        for (const image of document.images ?? [])
            if (image.uri)
                textureUrls.add(image.uri);
        geometryBytes += (document.buffers ?? []).reduce((sum: number, buffer: {
            byteLength: number;
        }) => sum + buffer.byteLength, 0);
        const container = await SceneLoader.LoadAssetContainerAsync('', `data:${JSON.stringify(document)}`, scene, undefined, '.gltf');
        for (const material of container.materials) {
            if (material instanceof PBRMaterial)
                material.unlit = true;
        }
        for (const placement of service.placements.filter(p => p.assetId === id)) {
            const parent = new TransformNode(placement.id, scene);
            parent.position.set(placement.position.x, placement.position.y, placement.position.z);
            parent.rotation.set(placement.pitchRadians, placement.yawRadians, placement.rollRadians);
            const instance = container.instantiateModelsToScene(name => `${placement.id}/${name}`, false, { doNotInstantiate: false });
            for (const root of instance.rootNodes)
                root.parent = parent;
            parent.computeWorldMatrix(true);
            parent.freezeWorldMatrix();
        }
        loadedAssets++;
    }
    await scene.whenReadyAsync();
    light.includedOnlyMeshes = scene.meshes.slice();
    // Capture only the imported roots before optional visual studies add any nodes.
    const baselineRoots = scene.rootNodes.filter(node => node !== camera && node !== light);
    const baselineRootEnabled = baselineRoots.map(node => node.isEnabled());
    let baselineEnabled = true;
    const baselineFog = { mode: scene.fogMode, density: scene.fogDensity, color: scene.fogColor.clone() };
    const studyFogColor = new Color3(.025, .033, .028);
    let studyAtmosphere = false;
    return { engine, scene, camera, baselineRoots,
        setStudyAtmosphere(enabled: boolean) {
            if (studyAtmosphere === enabled) return;
            studyAtmosphere = enabled;
            scene.fogMode = enabled ? Scene.FOGMODE_EXP2 : baselineFog.mode;
            scene.fogDensity = enabled ? .011 : baselineFog.density;
            scene.fogColor.copyFrom(enabled ? studyFogColor : baselineFog.color);
        },
        setBaselineEnabled(enabled: boolean) {
            if (baselineEnabled === enabled) return;
            baselineEnabled = enabled;
            baselineRoots.forEach((node, index) => node.setEnabled(enabled && baselineRootEnabled[index]));
        }, render(distance: number, beforeSceneRender?: () => void) { const pose = sample(Math.max(0, distance + eye.zMeters)); camera.position.set(pose.position.x + Math.cos(pose.headingRadians) * eye.xMeters, pose.position.y + eye.yMeters, pose.position.z - Math.sin(pose.headingRadians) * eye.xMeters); camera.rotation.set(cameraPitchRadians - pose.pitchRadians, pose.headingRadians, 0); beforeSceneRender?.(); scene.render(); }, resize: () => engine.resize(), resources: () => ({ meshAssets: loadedAssets, placements: service.placements.length, sceneMeshes: scene.meshes.length, meshTextureUrls: textureUrls.size, estimatedGeometryBytes: geometryBytes, estimatedTextureDecodedBytes: Object.values(service.assets).filter(a => a.kind === 'texture' && a.width && a.height).reduce((sum, a) => sum + a.width! * a.height! * 4, 0), activeMeshes: scene.getActiveMeshes().length, fog: { mode: scene.fogMode, density: scene.fogDensity, color: scene.fogColor.asArray() } }) };
}
