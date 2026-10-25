import {PBRMaterial, TransformNode} from '@babylonjs/core';

/** Keep Babylon's complete material/plugin clone, without repeatedly searching
 * the scene for a newly constructed material that is not bound to a mesh yet.
 * This synchronous scope cannot interleave another asset load or a render. */
export function cloneSceneryGlowMaterial(source: PBRMaterial, name: string) {
    const scene = source.getScene();
    const previous = scene.blockMaterialDirtyMechanism;
    // Babylon's normal unblock setter dirties every existing material. This
    // internal scoped setter restores the flag without recompiling the scene.
    scene._forceBlockMaterialDirtyMechanism(true);
    try { return source.clone(name)!; }
    finally { scene._forceBlockMaterialDirtyMechanism(previous); }
}

/** Saved scenery is static except for explicitly bound moving subtrees. */
export function freezeSceneryPlacement(root: TransformNode, moving: ReadonlySet<TransformNode>) {
    function visit(node: TransformNode) {
        if (moving.has(node)) return;
        node.freezeWorldMatrix();
        for (const child of node.getChildren()) if (child instanceof TransformNode) visit(child);
    }
    visit(root);
}
