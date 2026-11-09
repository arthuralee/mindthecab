/** Move saved visual assets into an existing canonical route identity. */
import assert from 'node:assert/strict';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {localRead, pinIndex, pinnedRead, savedName, sha256} from '../content/saved-inputs';
import type {ContentLibrary} from '../../src/content/library';

const json = (value: unknown) => Buffer.from(JSON.stringify(value, null, 2) + '\n');
type RoutePin = {family: string; variant: string; manifestSha256: string};
interface PromotionPlan {
    source: RoutePin;
    target: RoutePin;
    launchId: string;
    archivedFamilies: Record<string, string>;
    title: string;
    description: string;
    review: {date: string; by: string; evidence: string};
}

function openOwner(root: string, selected: RoutePin) {
    assert(/^[a-z0-9][a-z0-9_-]*$/.test(selected.family), 'Invalid route family');
    const prefix = `/content/routes/${selected.family}/`;
    const bytes = localRead(root, prefix.slice(1) + 'manifest.json');
    assert.equal(sha256(bytes), selected.manifestSha256, 'Route owner changed');
    const manifest = JSON.parse(bytes.toString());
    assert(manifest.schemaVersion === 2 && manifest.kind === 'route' && manifest.id === selected.family);
    const variant = manifest.variants[selected.variant];
    assert.equal(variant?.id, selected.variant, 'Missing selected route');
    const pins = pinIndex(manifest.files, 'url', url => {
        assert(typeof url === 'string' && url.startsWith(prefix), 'Cross-owner route pin');
        savedName(url.slice(1));
    });
    const read = (url: string) => pinnedRead(root, url.slice(1), pins.get(url));
    return {prefix, manifest, variant, pins, read, service: JSON.parse(read(variant.serviceUrl).toString())};
}

export function authorRoutePromotion(publicRoot: string, planFile: string, destination: string) {
    assert(!existsSync(destination), 'Use a fresh saved candidate directory');
    const planBytes = readFileSync(planFile), plan = JSON.parse(planBytes.toString()) as PromotionPlan;
    assert(plan.title?.trim() && plan.description?.trim() && plan.review?.evidence?.trim(), 'Missing promotion scope');
    const source = openOwner(publicRoot, plan.source), target = openOwner(publicRoot, plan.target);
    assert.notEqual(source.prefix, target.prefix);
    assert.equal(plan.archivedFamilies[plan.source.family], plan.source.manifestSha256, 'Pin the retired source owner');
    assert(!Object.hasOwn(plan.archivedFamilies, plan.target.family), 'Cannot archive the destination');

    const {id, title, route, scenario, assets, scenery, brightnessEvents, ...operations} = source.service;
    const before = target.service;
    const {id: oldId, title: oldTitle, route: oldRoute, scenario: oldScenario, assets: oldAssets, scenery: oldScenery, brightnessEvents: oldBrightness, ...oldOperations} = before;
    assert.deepEqual(operations, oldOperations, 'Showcase operations differ from main route');
    assert.deepEqual({...route, id: oldRoute.id}, oldRoute, 'Showcase track differs');
    assert.deepEqual({...scenario, id: oldScenario.id, routeId: oldScenario.routeId}, oldScenario, 'Showcase scenario differs');
    assert.deepEqual(Object.keys(assets).sort(), Object.keys(oldAssets).sort(), 'Showcase asset identities differ');
    for (const [key, asset] of Object.entries(assets) as [string, any][]) {
        const original = oldAssets[key];
        const identity = ({url, sha256, bytes, dependencies, ...metadata}: any) => metadata;
        assert.deepEqual(identity(asset), identity(original), 'Changed asset metadata ' + key);
        const dependencies: string[] = asset.dependencies ?? [], previous: string[] = original.dependencies ?? [];
        assert.equal(dependencies.length, previous.length, 'Changed dependency count ' + key);
        dependencies.forEach((dependency, index) => {
            if (dependency.startsWith('/content/')) {
                assert(source.pins.has(dependency) && target.pins.has(previous[index]), 'Unpinned route dependency');
            } else assert.equal(dependency, previous[index], 'Changed logical dependency');
        });
        if (asset.kind !== 'mesh' && asset.kind !== 'texture') {
            assert(source.read(asset.url).equals(target.read(original.url)), 'Changed nonvisual asset ' + key);
        }
    }

    const outputs = new Map<string, {url: string; sha256: string; bytes: number}>();
    const put = (url: string, bytes: Buffer) => {
        assert(url.startsWith(target.prefix));
        savedName(url.slice(1));
        const file = path.join(destination, 'public', url);
        const digest = sha256(bytes);
        if (outputs.has(url)) assert.equal(outputs.get(url)!.sha256, digest, 'Immutable asset collision');
        else {
            mkdirSync(path.dirname(file), {recursive: true});
            writeFileSync(file, bytes);
            outputs.set(url, {url, sha256: digest, bytes: bytes.length});
        }
        return url;
    };
    const copied = new Map<string, string>();
    const visiting = new Set<string>();
    const copy = (url: string): string => {
        const existing = copied.get(url);
        if (existing) return existing;
        assert(!visiting.has(url), 'Cyclic saved visual dependency');
        visiting.add(url);
        let bytes = source.read(url);
        if (url.endsWith('.gltf')) {
            const mesh = JSON.parse(bytes.toString());
            for (const resource of [...(mesh.images ?? []), ...(mesh.buffers ?? [])]) {
                if (!resource.uri || resource.uri.startsWith('data:')) continue;
                assert(!/^[a-z]+:/i.test(resource.uri), 'External glTF dependency');
                resource.uri = copy(path.posix.resolve(path.posix.dirname(url), resource.uri));
            }
            bytes = json(mesh);
        }
        const next = put(target.prefix + 'assets/' + sha256(bytes) + path.posix.extname(url), bytes);
        copied.set(url, next);
        visiting.delete(url);
        return next;
    };

    const service = structuredClone(before);
    service.title = plan.title;
    for (const [key, asset] of Object.entries(assets) as [string, any][]) {
        const url = copy(asset.url), pin = outputs.get(url)!;
        service.assets[key] = {
            ...asset, url, bytes: pin.bytes,
            ...('sha256' in asset ? {sha256: pin.sha256} : {}),
            ...(asset.dependencies ? {dependencies: asset.dependencies.map((dependency: string) => dependency.startsWith('/content/') ? copy(dependency) : dependency)} : {}),
        };
    }
    service.scenery = structuredClone(scenery);
    const rendering = service.scenery?.rendering;
    for (const environment of rendering?.environments ?? (rendering?.environment ? [rendering.environment] : [])) {
        environment.url = copy(environment.url);
    }
    if (brightnessEvents !== undefined) service.brightnessEvents = brightnessEvents;
    else delete service.brightnessEvents;
    const variant = structuredClone(target.variant);
    variant.title = plan.title;
    assert.deepEqual(source.variant.presentation, variant.presentation, 'Showcase camera differs');
    const metadataPrefix = target.prefix + `variants/${plan.target.variant}/`;
    const catalog = JSON.parse(localRead(publicRoot, 'content/catalog.json').toString()) as ContentLibrary;
    const preview = catalog.routes.find(item => item.id === plan.target.variant)?.presentation?.previewImage;
    for (const url of target.pins.keys()) {
        if ((url.startsWith(metadataPrefix) || url === preview) && url !== variant.serviceUrl) put(url, target.read(url));
    }
    put(variant.serviceUrl, json(service));
    const promotion = {schemaVersion: 1, planSha256: sha256(planBytes), ...plan, runtimeAssets: copied.size, operationsPreserved: true};
    const proofUrl = put(metadataPrefix + 'PROMOTION.json', json(promotion));
    const notes = Buffer.from(`# ${plan.title}\n\n${plan.description}\n\nSaved appearance from ${plan.source.manifestSha256}. The promotion evidence pins the reviewed source and the preceding main route. The complete showcase and earlier packages are retained in private archives.\n`);
    const notesUrl = put(target.prefix + 'REMASTER.md', notes);
    const previousNotes = variant.evidence?.['REMASTER.md'];
    variant.evidence = {...variant.evidence, ...(previousNotes ? {'PRE-PROMOTION-REMASTER.md': previousNotes} : {}), 'PROMOTION.json': proofUrl, 'REMASTER.md': notesUrl};
    if (outputs.has(metadataPrefix + 'approval.json')) variant.evidence['approval.json'] = metadataPrefix + 'approval.json';
    const manifest = {...target.manifest, title: plan.title, variants: {[variant.id]: variant}, files: [...outputs.values()].sort((a, b) => a.url.localeCompare(b.url))};
    manifest.buildId = sha256(json({variants: manifest.variants, files: manifest.files})).slice(0, 24);
    const manifestSha256 = sha256(json(manifest));
    put(target.prefix + 'manifest.json', json(manifest));
    const record = {
        schemaVersion: 1, sourceFamily: plan.source.family, sourceManifestSha256: plan.source.manifestSha256,
        targetFamily: plan.target.family, parentTargetManifestSha256: plan.target.manifestSha256,
        manifestSha256, coverage: [{sourceId: plan.source.variant, id: plan.target.variant}],
        sceneryOverrides: [{sourceId: plan.source.variant, id: plan.target.variant, sourceSha256: sha256(json(scenery)), targetSha256: sha256(json(service.scenery)), reason: plan.description}],
        outputs: [...outputs.values()], promotion,
    };
    writeFileSync(path.join(destination, 'candidate.json'), json(record));
    return {destination, manifestSha256, runtimeAssets: copied.size, files: outputs.size};
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    const [publicRoot, planFile, destination] = process.argv.slice(2);
    assert(publicRoot && planFile && destination, 'Use <public-root> <pinned-promotion-plan> <fresh-candidate>');
    console.log(JSON.stringify(authorRoutePromotion(publicRoot, planFile, destination)));
}
