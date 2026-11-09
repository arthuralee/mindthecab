# Saved tunnel continuation

Use this content-only layer after a reviewed station batch when the user authorizes the treatment across the supplied route. It does not import, generate images, activate, upload or change renderer capabilities.

The [Island continuation plan](plans/island-route-continuation.json) selects 31 exact nonstation mesh hashes from the accepted baseline. It pins the retained tunnel prototype mesh, its concrete/sleeper and fitting material names, selectors and track fitting profile. The earlier pilot and all nine station chunks remain unselected. The template is bound to the completed batch only when its accepted-source/publication-parent hashes match and every selected input remains byte-identical:

```sh
node --import tsx tools/remaster/author-route-continuation.ts bind \
  <completed-batch-candidate> <pinned-template-plan> <new-bound-plan.json>
node --import tsx tools/remaster/author-route-continuation.ts author \
  <completed-batch-candidate> <new-bound-plan.json> <fresh-final-candidate>
```

The author clones accepted materials, rebinding their owned texture references and samplers into each selected glTF. Original materials/meshes/buffers/accessors stay intact. Active wall/sleeper meshes receive separate tiled UVs and material copies; position, normal and index accessors remain exact. Fixed clips and source-profile cable supports are batched with the retained fitting materials under source world transforms. No bake target or moving node is edited. Saved station-lighting materials are excluded from the tunnel selector.

The layer verifies original storage, per-node poses/hierarchy and remapped primitive coordinates, and requires all unselected station assets, scenery and operating data to stay exact. It retains every historical input/evidence pin, saves mappings, tools/plan hashes, a new pending approval and the preceding approval pointer. Saved assets are authoritative; later publication consumes them without rerunning authoring.

Optional presentation data updates only the selected service/manifest display title and authored catalog labels to describe completed coverage. Launch/family identities and the default remain fixed. The final publication parent remains the accepted installed checkpoint declared by the batch; it is not silently substituted with an unrelated live owner. Use ordinary `route-sibling.ts stage|activate`, matching before/after tunnel/station views, a moving pass and foreground frame-time measurements before delivery. Existing caps, station geometry/art, approximate material response and fixed hardware remain disclosed limitations.
