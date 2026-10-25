import '@babylonjs/loaders/glTF';
import { Engine, Scene, SceneLoader, FreeCamera, Vector3, Color3, Color4, HemisphericLight, TransformNode, PBRMaterial, Constants, AbstractMesh, MeshBuilder, Mesh, StandardMaterial, Texture, DirectionalLight, RawCubeTexture, InstancedMesh } from '@babylonjs/core';
import type { ImportedService } from '../content/imported';
import type { TrackSample } from '../core/contracts';
/** Asset placement is owned by the importer. The renderer only applies its poses. */
export async function createImportedWorld(canvas: HTMLCanvasElement, service: ImportedService, sample: (distance: number) => TrackSample, eye: {
    xMeters: number;
    yMeters: number;
    zMeters: number;
}, cameraPitchRadians = .191986217719376, sourceBackground?: {repeatX: number; keepAspectRatio: boolean}, sceneryLighting?: "daylight") {
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, disableWebGL2Support: false });
    const scene = new Scene(engine);
    scene.clearColor = new Color4(.015, .02, .025, 1);
    const camera = new FreeCamera('Imported train driver', new Vector3(0, 2.5, 0), scene);
    camera.minZ = .08;
    camera.maxZ = 800;
    camera.fov = Math.PI / 4;
    let background: Mesh | undefined;
    if (sourceBackground && service.backgroundAssetId) {
        const asset = service.assets[service.backgroundAssetId];
        if (!asset) throw new Error('Source background asset is absent');
        const texture = new Texture(asset.url, scene);
        texture.uScale = sourceBackground.repeatX;
        const material = new StandardMaterial('source background', scene);
        material.disableLighting = true;
        material.emissiveTexture = texture;
        material.diffuseColor = Color3.Black();
        material.disableDepthWrite = true;
        background = MeshBuilder.CreateCylinder('source panorama', {diameter:1200,height:800,tessellation:64,cap:Mesh.NO_CAP,sideOrientation:Mesh.BACKSIDE}, scene);
        background.material = material;
        background.isPickable = false;
        background.infiniteDistance = true;
    }
    const light = new HemisphericLight('legacy diffuse', new Vector3(0, 1, 0), scene);
    light.intensity = 1;
    // The daylight rig is restricted to saved PBR assets. Source materials, signals,
    // panorama and all existing routes keep their original unlit appearance.
    const pbrMeshes: AbstractMesh[] = [];
    const pbrAssetIds: string[] = [];
    const savedPbrMaterials: PBRMaterial[] = [];
    const daylight = sceneryLighting === 'daylight';
    const skyFill = daylight ? new HemisphericLight('saved scenery sky fill', new Vector3(0, 1, 0), scene) : null;
    const sun = daylight ? new DirectionalLight('saved scenery daylight', new Vector3(-.4, -1, .3), scene) : null;
    if (skyFill) { skyFill.intensity = .6; skyFill.groundColor = new Color3(.2, .21, .21); }
    if (sun) sun.intensity = 2;
    // Analytic sky/ground radiance, owned by this renderer; no authoring viewer dependency.
    const environment = daylight ? createSceneryEnvironment(scene) : null;
    const meshIds = [...new Set(service.placements.map(p => p.assetId))];
    const placementNodes = new Map<string, TransformNode>();
    let loadedAssets = 0;
    let additiveMaterials = 0;
    const glowMaterials: { material: PBRMaterial; node: AbstractMesh; halfDistanceMeters: number; exponent: number }[] = [];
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
        const preservePbr = asset.materialMode === 'pbr';
        if (preservePbr) pbrAssetIds.push(id);
        for (const material of container.materials) {
            if (material instanceof PBRMaterial) {
                if (!preservePbr) material.unlit = true;
                else { savedPbrMaterials.push(material); if (environment) { material.reflectionTexture = environment; material.environmentIntensity = .85; } }
                if (material.metadata?.gltf?.extras?.sourceBlendMode === 'additive') {
                    additiveMaterials++;
                    material.alphaMode = Constants.ALPHA_ADD;
                    material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
                    material.disableDepthWrite = true;
                }
            }
        }
        for (const placement of service.placements.filter(p => p.assetId === id)) {
            const parent = new TransformNode(placement.id, scene);
            placementNodes.set(placement.id, parent);
            parent.position.set(placement.position.x, placement.position.y, placement.position.z);
            parent.rotation.set(placement.pitchRadians, placement.yawRadians, placement.rollRadians);
            const instance = container.instantiateModelsToScene(name => `${placement.id}/${name}`, false, { doNotInstantiate: node => node instanceof AbstractMesh && !!node.material?.metadata?.gltf?.extras?.sourceGlow });
            for (const root of instance.rootNodes) {
                root.parent = parent;
                for (const mesh of root.getChildMeshes(false)) {
                    if (preservePbr) { pbrMeshes.push(mesh); if (mesh instanceof InstancedMesh && !pbrMeshes.includes(mesh.sourceMesh)) pbrMeshes.push(mesh.sourceMesh); }
                    const original = mesh.material;
                    const glow = original?.metadata?.gltf?.extras?.sourceGlow;
                    if (original instanceof PBRMaterial && glow && glow.halfDistanceMeters > 0 && (glow.exponent === 2 || glow.exponent === 4)) {
                        const material = original.clone(`${placement.id}/${original.name}/glow`)!;
                        mesh.material = material;
                        if (mesh.material !== material) throw new Error('Source glow material requires an independent mesh');
                        glowMaterials.push({material, node: mesh, halfDistanceMeters: glow.halfDistanceMeters, exponent: glow.exponent});
                    }
                }
            }
            parent.computeWorldMatrix(true);
            parent.freezeWorldMatrix();
        }
        loadedAssets++;
    }
    await scene.whenReadyAsync();
    light.includedOnlyMeshes = scene.meshes.filter(mesh => !pbrMeshes.includes(mesh));
    if (skyFill) skyFill.includedOnlyMeshes = pbrMeshes;
    if (sun) sun.includedOnlyMeshes = pbrMeshes;
    // Capture only the imported roots before optional visual studies add any nodes.
    const baselineRoots = scene.rootNodes.filter(node => node !== camera && node !== light && node !== skyFill && node !== sun);
    const baselineRootEnabled = baselineRoots.map(node => node.isEnabled());
    let baselineEnabled = true;
    const baselineFog = { mode: scene.fogMode, density: scene.fogDensity, color: scene.fogColor.clone() };
    const studyFogColor = new Color3(.025, .033, .028);
    let studyAtmosphere = false;
    return { engine, scene, camera, baselineRoots,
        setSignalStates(states: readonly {id: string; visualState: number}[]) {
            for (const binding of service.signalVisualBindings ?? []) {
                const state = states.find(item => item.id === binding.signalId);
                for (const variant of binding.states) for (const id of variant.placementIds) {
                    placementNodes.get(id)?.setEnabled(baselineEnabled && variant.visualState === (state?.visualState ?? 0));
                }
            }
        },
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
        }, render(distance: number, beforeSceneRender?: () => void) { const pose = sample(Math.max(0, distance + eye.zMeters)); camera.position.set(pose.position.x + Math.cos(pose.headingRadians) * eye.xMeters, pose.position.y + eye.yMeters, pose.position.z - Math.sin(pose.headingRadians) * eye.xMeters); camera.rotation.set(cameraPitchRadians - pose.pitchRadians, pose.headingRadians, 0); beforeSceneRender?.();
            for (const glow of glowMaterials) {
                const distance = Vector3.Distance(camera.position, glow.node.getBoundingInfo().boundingSphere.centerWorld);
                const value = distance ** glow.exponent;
                glow.material.alpha = value / (value + glow.halfDistanceMeters ** glow.exponent);
            }
            scene.render(); }, resize: () => engine.resize(), resources: () => ({ sceneryLighting: sceneryLighting ?? "legacy", pbrAssetIds, savedPbrMaterials: savedPbrMaterials.map(material => ({name: material.name, unlit: material.unlit, metallic: material.metallic, roughness: material.roughness, alpha: material.alpha, environment: !!material.reflectionTexture})), pbrPlacementMeshes: pbrMeshes.length, sourceBackground: !!background, additiveMaterials, attenuatedGlowMaterials: glowMaterials.length, glowMaterialAssignmentsValid: glowMaterials.every(glow => glow.node.material === glow.material), glowAlphaRange: glowMaterials.length ? [Math.min(...glowMaterials.map(glow => glow.material.alpha)), Math.max(...glowMaterials.map(glow => glow.material.alpha))] : [], signalVisuals: service.signalVisualBindings?.map(binding => ({signalId: binding.signalId, enabledPlacementIds: binding.states.flatMap(variant => variant.placementIds.filter(id => placementNodes.get(id)?.isEnabled()))})), meshAssets: loadedAssets, placements: service.placements.length, sceneMeshes: scene.meshes.length, meshTextureUrls: textureUrls.size, estimatedGeometryBytes: geometryBytes, estimatedTextureDecodedBytes: Object.values(service.assets).filter(a => a.kind === 'texture' && a.width && a.height).reduce((sum, a) => sum + a.width! * a.height! * 4, 0), activeMeshes: scene.getActiveMeshes().length, fog: { mode: scene.fogMode, density: scene.fogDensity, color: scene.fogColor.asArray() } }) };
}

/** A tiny analytic daylight cube, applied per saved material rather than globally. */
function createSceneryEnvironment(scene: Scene) {
    const size = 32;
    const faces = Array.from({length: 6}, (_, face) => {
        const data = new Uint8Array(size * size * 3);
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const u = 2 * (x + .5) / size - 1, v = 2 * (y + .5) / size - 1;
            const direction = [[1,-v,-u],[-1,-v,u],[u,1,v],[u,-1,-v],[u,-v,1],[-u,-v,-1]][face];
            const h = direction[1] / Math.hypot(...direction);
            const blend = Math.max(0, Math.min(1, h * .7 + .4));
            data.set([.24 + .35 * blend, .25 + .42 * blend, .25 + .52 * blend].map(c => Math.round(c * 255)), 3 * (y * size + x));
        }
        return data;
    });
    const environment = new RawCubeTexture(scene, faces, size, Engine.TEXTUREFORMAT_RGB, Engine.TEXTURETYPE_UNSIGNED_BYTE, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    environment.gammaSpace = true;
    return environment;
}
