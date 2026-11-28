import {createSceneEnvironment} from './sceneEnvironment';
import {createRouteRendering} from './routeRendering';
import {createCameraPitchDamping} from './cameraPitch';
import {advanceDoorFraction,platformDoorTarget} from './platformDoors';
import { sourcePanelCamera } from './cabLayout';
import type { NormalizedCab } from '../content/cab';
import {backgroundAtDistance} from '../content/background';
import {createGenericSignalHead} from './genericSignal';
import {SceneryWindow} from './sceneryWindow';
import {configureSceneryLightLayers, markSavedScenery} from './sceneryLighting';
import {RuntimePerformance} from './runtimePerformance';
import {cloneSceneryGlowMaterial, freezeSceneryPlacement} from './sceneryPlacement';
import {loadGltfContainer} from './gltfLoader';
import {createRouteEngine} from './routeEngine';
import { Engine, Scene, SceneInstrumentation, FreeCamera, Vector3, Color3, Color4, HemisphericLight, TransformNode, PBRMaterial, Constants, AbstractMesh, MeshBuilder, Mesh, StandardMaterial, Texture, DirectionalLight, RawCubeTexture, InstancedMesh, Matrix } from '@babylonjs/core';
import type { ImportedService } from '../content/imported';
import type { TrackSample } from '../core/contracts';
import { contentDependencyUrl, contentUrl } from './contentTransport';
/** Asset placement is owned by the importer. The renderer only applies its poses. */
export async function createImportedWorld(canvas: HTMLCanvasElement, service: ImportedService, sample: (distance: number) => TrackSample, eye: {
    xMeters: number;
    yMeters: number;
    zMeters: number;
}, cameraPitchRadians = .191986217719376, sourceBackground?: {repeatX: number; keepAspectRatio: boolean}, sceneryLighting?: "daylight", panelCab?: NormalizedCab, timings = new RuntimePerformance()) {
    // Imported coordinates can be tens of kilometres from the origin. Keep CPU
    // matrices precise and submit camera-relative transforms/lights to the GPU.
    const engine = createRouteEngine(canvas);
    const scene = new Scene(engine);
    let instrumentation:SceneInstrumentation|null=null;
    scene.clearColor = new Color4(.015, .02, .025, 1);
    const genericSignals=new Map((service.routeSignals??[]).filter(signal=>!signal.placementId).map(signal=>[signal.id,createGenericSignalHead(scene,signal,sample(signal.positionMeters))]));
    const camera = new FreeCamera('Imported train driver', new Vector3(0, 2.5, 0), scene);
    const dampPitch = createCameraPitchDamping();
    camera.minZ = .08;
    camera.maxZ = 800;
    camera.fov = Math.PI / 4;
    let panelYaw = 0, panelPitch = 0;
    let panelProjection: ReturnType<typeof sourcePanelCamera>;
    function updatePanelProjection() {
      if (!panelCab?.sourcePanel) return;
      const width = engine.getRenderWidth(), height = engine.getRenderHeight();
      if (!width || !height) return;
      const lens = sourcePanelCamera(panelCab, width, height)!;
      panelProjection = lens;
      camera.fov = lens.verticalFov;
      panelYaw = lens.yaw; panelPitch = lens.pitch;
      const projection = Matrix.PerspectiveFovLH(camera.fov, width / height, camera.minZ, camera.maxZ);
      // Clip-space translation moves the principal point without tilting the track.
      projection.setRowFromFloats(2, lens.offsetX, lens.offsetY, projection.m[10], projection.m[11]);
      camera.freezeProjectionMatrix(projection);
    }
    updatePanelProjection();
    let background: Mesh | undefined;
    const backgroundTextures = new Map<string, Texture>();
    let backgroundMaterial: StandardMaterial | undefined;
    let activeBackgroundAssetId: string | undefined;
    if (sourceBackground && (service.backgroundAssetId || service.backgroundEvents?.length)) {
        for (const assetId of new Set([service.backgroundAssetId, ...(service.backgroundEvents ?? []).map(event => event.assetId)])) {
            if (!assetId) continue;
            const asset = service.assets[assetId];
            if (!asset) throw new Error('Source background asset is absent');
            const texture = new Texture(contentUrl(asset.url), scene);
            texture.uScale = sourceBackground.repeatX;
            backgroundTextures.set(assetId, texture);
        }
        backgroundMaterial = new StandardMaterial('source background', scene);
        backgroundMaterial.disableLighting = true;
        backgroundMaterial.diffuseColor = Color3.Black();
        backgroundMaterial.disableDepthWrite = true;
        background = MeshBuilder.CreateCylinder('source panorama', {diameter:1200,height:800,tessellation:64,cap:Mesh.NO_CAP,sideOrientation:Mesh.BACKSIDE}, scene);
        background.material = backgroundMaterial;
        background.isPickable = false;
        background.infiniteDistance = true;
    }
    function updateBackground(distance: number) {
        if (!backgroundMaterial) return;
        const assetId = backgroundAtDistance(service, distance);
        if (assetId !== activeBackgroundAssetId) {
            backgroundMaterial.emissiveTexture = assetId ? backgroundTextures.get(assetId)! : null;
            activeBackgroundAssetId = assetId;
        }
    }
    updateBackground(service.scenario.startPositionMeters);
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
    configureSceneryLightLayers(light, [skyFill, sun].filter((value): value is HemisphericLight | DirectionalLight => value !== null));
    // Analytic sky/ground radiance, owned by this renderer; no authoring viewer dependency.
    const environment = daylight ? createSceneryEnvironment(scene) : null;
    const authoredRendering=createRouteRendering(scene,camera,service.scenery?.rendering);
    const authoredLighting=service.scenery?.lighting;
    // Install the saved environment's antialiasing after the optional finish passes.
    const environmentRig=service.scenery?createSceneEnvironment(scene,camera,service.scenery,sample):null;
    const platformLeaves=new Map<string,{node:TransformNode;closed:Vector3}>();
    const doorStates=new Map((service.platformDoors??[]).map(door=>[door.stopMeters,{fraction:0,target:0}]));
    let lastDoorFrame=performance.now();
    const sourcePlacements=new Map(service.placements.map(placement=>[placement.id,placement]));

    const signalStateById=new Map<string,number>();
    const signalPlacementStates=new Map<string,{signalId:string;state:number}>();
    for(const binding of service.signalVisualBindings??[])for(const state of binding.states)for(const id of state.placementIds)signalPlacementStates.set(id,{signalId:binding.signalId,state:state.visualState});
    const placementNodes = new Map<string, TransformNode>();
    let loadedAssets = 0;
    let additiveMaterials = 0;
    const glowMaterials: { material: PBRMaterial; node: AbstractMesh; halfDistanceMeters: number; exponent: number }[] = [];
    const textureUrls = new Set<string>();
    let geometryBytes = 0;
    const loadAsset=(id:string)=>timings.measureAsync('assetLoad',async()=>{
        const asset = service.assets[id];
        if (!asset)
            throw new Error(`Missing placed mesh ${id}`);
        const response = await fetch(contentUrl(asset.url));
        if (!response.ok)
            throw new Error(`Mesh ${response.status}: ${asset.url}`);
        const bytes=await response.arrayBuffer();
        if(asset.sha256){const digest=await crypto.subtle.digest('SHA-256',bytes);const actual=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');if(actual!==asset.sha256)throw new Error(`Pinned scenery hash mismatch: ${asset.url}`);}
        const document = timings.measure('assetJson', () => JSON.parse(new TextDecoder().decode(bytes)), id);
        // Resolve standard glTF URIs before passing an in-memory document to Babylon.
        // This preserves root-relative manifest URLs and avoids loader root concatenation.
        for (const resource of [...(document.images ?? []), ...(document.buffers ?? [])])
            if (resource.uri)
                resource.uri = contentDependencyUrl(resource.uri, asset.url);
        for (const image of document.images ?? [])
            if (image.uri)
                textureUrls.add(image.uri);
        geometryBytes += (document.buffers ?? []).reduce((sum: number, buffer: {
            byteLength: number;
        }) => sum + buffer.byteLength, 0);
        const container = await timings.measureAsync('assetImport', () => loadGltfContainer(document, scene), id);
        const preservePbr = asset.materialMode === 'pbr';
        if (preservePbr) pbrAssetIds.push(id);
        for (const material of container.materials) {
            if (material instanceof PBRMaterial) {
                if (!preservePbr) material.unlit = true;
                else {
                    savedPbrMaterials.push(material);
                    if (environment) { material.reflectionTexture = environment; material.environmentIntensity = .85; }
                    authoredRendering?.prepare(material);
                    if (authoredLighting?.fixtures || authoredLighting?.headlight) {
                        const routeLights = 1 + authoredLighting.rig.offsetsMeters.length + (authoredLighting.fixtures?.maxActive ?? 0);
                        material.maxSimultaneousLights = authoredLighting.headlight
                            ? Math.max(material.maxSimultaneousLights, routeLights + 1 + (daylight ? 2 : 0))
                            : routeLights;
                    }
                }
                if (material.metadata?.gltf?.extras?.sourceBlendMode === 'additive') {
                    additiveMaterials++;
                    material.alphaMode = Constants.ALPHA_ADD;
                    material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
                    material.disableDepthWrite = true;
                }
            }
        }
        environmentRig?.filter(container.textures);
        loadedAssets++;
        return {id,container,preservePbr};
    },id);
    const place=(placement:ImportedService['placements'][number],loaded:Awaited<ReturnType<typeof loadAsset>>)=>{
            const {container,preservePbr}=loaded;
            const parent = new TransformNode(placement.id, scene);
            placementNodes.set(placement.id, parent);
            parent.position.set(placement.position.x, placement.position.y, placement.position.z);
            parent.rotation.set(placement.pitchRadians, placement.yawRadians, placement.rollRadians);
            const instance = container.instantiateModelsToScene(name => `${placement.id}/${name}`, false, { doNotInstantiate: node => node instanceof AbstractMesh && !!node.material?.metadata?.gltf?.extras?.sourceGlow });
            for (const root of instance.rootNodes) {
                root.parent = parent;
                for (const mesh of root.getChildMeshes(false)) {
                    if (preservePbr) { markSavedScenery(mesh); pbrMeshes.push(mesh); if (mesh instanceof InstancedMesh && !pbrMeshes.includes(mesh.sourceMesh)) { markSavedScenery(mesh.sourceMesh); pbrMeshes.push(mesh.sourceMesh); } }
                    const original = mesh.material;
                    const glow = original?.metadata?.gltf?.extras?.sourceGlow;
                    if (original instanceof PBRMaterial && glow && glow.halfDistanceMeters > 0 && (glow.exponent === 2 || glow.exponent === 4)) {
                        const material = cloneSceneryGlowMaterial(original, `${placement.id}/${original.name}/glow`);
                        if(preservePbr)authoredRendering?.prepare(material);
                        mesh.material = material;
                        if (mesh.material !== material) throw new Error('Source glow material requires an independent mesh');
                        glowMaterials.push({material, node: mesh, halfDistanceMeters: glow.halfDistanceMeters, exponent: glow.exponent});
                    }
                }
            }
            const movingNodes=new Set<TransformNode>();
            for(const door of service.platformDoors??[])if(door.placementId===placement.id)for(const name of [door.leftNode,door.rightNode]){
                const node=[parent,...parent.getDescendants()].find(node=>node.name===`${placement.id}/${name}`);
                if(!(node instanceof TransformNode))throw new Error(`Missing platform door node: ${name}`);
                platformLeaves.set(`${placement.id}/${name}`,{node,closed:node.position.clone()});
                movingNodes.add(node);
            }
            freezeSceneryPlacement(parent,movingNodes);
    };
    const updatePlacementVisibility=(id:string)=>{
        const binding=signalPlacementStates.get(id);
        placementNodes.get(id)?.setEnabled((!binding||binding.state===(signalStateById.get(binding.signalId)??0)));
    };
    const windowed=new SceneryWindow(service.placements,{
        load:loadAsset,
        place:(placement,loaded)=>timings.measure('sceneryPlace',()=>{place(sourcePlacements.get(placement.id)!,loaded);updatePlacementVisibility(placement.id);},placement.assetId),
        remove:id=>timings.measure('sceneryRemove',()=>{for(const [name,leaf]of platformLeaves)if(name.startsWith(id+'/'))platformLeaves.delete(name);const node=placementNodes.get(id);node?.dispose();placementNodes.delete(id);for(let index=pbrMeshes.length-1;index>=0;index--)if(pbrMeshes[index].isDisposed())pbrMeshes.splice(index,1);for(let index=glowMaterials.length-1;index>=0;index--)if(glowMaterials[index].node.isDisposed()){glowMaterials[index].material.dispose();glowMaterials.splice(index,1);}},id),
        unload:loaded=>timings.measure('sceneryUnload',()=>{
            const ownedMaterials=new Set(loaded.container.materials);
            loaded.container.dispose();
            for(let index=savedPbrMaterials.length-1;index>=0;index--)if(ownedMaterials.has(savedPbrMaterials[index]))savedPbrMaterials.splice(index,1);
            for(let index=pbrMeshes.length-1;index>=0;index--)if(pbrMeshes[index].isDisposed())pbrMeshes.splice(index,1);
            const idIndex=pbrAssetIds.indexOf(loaded.id);if(idIndex>=0)pbrAssetIds.splice(idIndex,1);
        },loaded.id),
    },service.sceneryWindow?.concurrency??4,service.sceneryWindow);
    await windowed.ready(service.scenario.startPositionMeters);
    await scene.whenReadyAsync();
    if(environmentRig)light.setEnabled(false);
    return { engine, scene, camera,
        measureRendering(enabled:boolean){
            instrumentation?.dispose();instrumentation=null;
            if(enabled){instrumentation=new SceneInstrumentation(scene);instrumentation.captureActiveMeshesEvaluationTime=true;instrumentation.captureRenderTime=true;}
        },
        renderStats:()=>({drawCalls:instrumentation?.drawCallsCounter.current??0,activeMeshEvaluationMs:instrumentation?.activeMeshesEvaluationTimeCounter.current??0,drawMs:instrumentation?.renderTimeCounter.current??0,activeMeshes:scene.getActiveMeshes().length,activeIndices:scene.getActiveIndices(),sceneMeshes:scene.meshes.length}),
        updatePresentation(state:{doorsOpen:boolean;positionMeters:number;speedMps:number}){
            const now=performance.now(),dt=(now-lastDoorFrame)/1000;lastDoorFrame=now;
            for(const [stop,door]of doorStates){door.target=platformDoorTarget(state,stop);door.fraction=advanceDoorFraction(door.fraction,door.target,dt);}
            for(const door of service.platformDoors??[])for(const [name,sign]of [[door.leftNode,-1],[door.rightNode,1]] as const){const leaf=platformLeaves.get(`${door.placementId}/${name}`);if(leaf){leaf.node.position.copyFrom(leaf.closed);leaf.node.position.addInPlace(Vector3.FromArray(door.slideVector).scale(sign*door.travelMeters*(doorStates.get(door.stopMeters)?.fraction??0)));}}
        },
        update(distance:number,_speed=0){return timings.measure('sceneryUpdate',()=>windowed.update(distance));},
        deliveryStatus(){return windowed.status();},
        retryDelivery(){windowed.retry();},
        getDeliveryErrors(){return Object.values(windowed.resources().failures);},
        setSignalStates(states: readonly {id: string; visualState: number;aspect?:'stop'|'clear';sourceAspect?:number}[]) {
            for(const state of states){signalStateById.set(state.id,state.visualState);genericSignals.get(state.id)?.update({aspect:state.aspect??'stop',sourceAspect:state.sourceAspect??0},true);}
            for(const id of placementNodes.keys())if(signalPlacementStates.has(id))updatePlacementVisibility(id);
        },
        render(distance: number, beforeSceneRender?: () => void, deltaSeconds?: number) { updateBackground(distance); environmentRig?.render(distance); authoredRendering?.render(distance); const pose = sample(Math.max(0, distance + eye.zMeters)); camera.position.set(pose.position.x + Math.cos(pose.headingRadians) * eye.xMeters, pose.position.y + eye.yMeters, pose.position.z - Math.sin(pose.headingRadians) * eye.xMeters); camera.rotation.set(cameraPitchRadians + panelPitch - dampPitch(pose.pitchRadians, deltaSeconds), pose.headingRadians + panelYaw, 0); beforeSceneRender?.();
            for(let index=glowMaterials.length-1;index>=0;index--)if(glowMaterials[index].node.isDisposed()){glowMaterials[index].material.dispose();glowMaterials.splice(index,1);}
            for (const glow of glowMaterials) {
                const distance = Vector3.Distance(camera.position, glow.node.getBoundingInfo().boundingSphere.centerWorld);
                const value = distance ** glow.exponent;
                glow.material.alpha = value / (value + glow.halfDistanceMeters ** glow.exponent);
            }
            scene.render(); }, resize: () => { engine.resize(); updatePanelProjection(); }, resources: () => ({ renderer:'shared-route', authoredRendering:authoredRendering?.resources()??null, lighting:environmentRig?.resources()??null,platformDoors:{stations:[...doorStates].map(([stopMeters,state])=>({stopMeters,...state})),leaves:[...platformLeaves].map(([name,leaf])=>({name,position:leaf.node.position.asArray(),closed:leaf.closed.asArray()}))}, sourcePanelProjection: panelProjection, genericNativeSignalHeads:genericSignals.size, delivery:windowed.resources(), sceneryLighting: sceneryLighting ?? "legacy", pbrAssetIds, savedPbrMaterials: savedPbrMaterials.map(material => ({name: material.name, unlit: material.unlit, metallic: material.metallic, roughness: material.roughness, alpha: material.alpha, environment: !!material.reflectionTexture})), pbrPlacementMeshes: pbrMeshes.length, sourceBackground: !!background, activeBackgroundAssetId, additiveMaterials, attenuatedGlowMaterials: glowMaterials.length, glowMaterialAssignmentsValid: glowMaterials.every(glow => glow.node.material === glow.material), glowAlphaRange: glowMaterials.length ? [Math.min(...glowMaterials.map(glow => glow.material.alpha)), Math.max(...glowMaterials.map(glow => glow.material.alpha))] : [], signalVisuals: service.signalVisualBindings?.map(binding => ({signalId: binding.signalId, enabledPlacementIds: binding.states.flatMap(variant => variant.placementIds.filter(id => placementNodes.get(id)?.isEnabled()))})), meshAssets: loadedAssets, placements: service.placements.length, sceneMeshes: scene.meshes.length, meshTextureUrls: textureUrls.size, estimatedGeometryBytes: geometryBytes, estimatedTextureDecodedBytes: Object.values(service.assets).filter(a => a.kind === 'texture' && a.width && a.height).reduce((sum, a) => sum + a.width! * a.height! * 4, 0), activeMeshes: scene.getActiveMeshes().length, fog: { mode: scene.fogMode, density: scene.fogDensity, color: scene.fogColor.asArray() } }) };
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
