# Playable visual study: sources and scope

This is the small visual experiment requested before Milestone 3. It explores a dimensional cab and a short platform-to-tunnel scene using the existing Island Line service simulation. It does not implement the M3 override pipeline, route-wide remastering, streamed delivery, or public hosting.

## References

The user supplied a photograph of a similar train cab and two frames from a Hong Kong MTR driver's-view video. Local copies are retained under ignored `reference-content/art-study/` as `cab-photo.png`, `platform-frame.png`, and `tunnel-frame.png`. The original source URLs, dates and exact train/station identity were not supplied. These references guide appearance rather than establish a surveyed reconstruction of historical Sheung Wan.

The approved generated visual target is retained as `reference-content/art-study/visual-target.png`. It combines the reference cab and platform/tunnel atmosphere in a single conceptual view. It is not a game screenshot or a runtime backdrop. Exact markings, proportions, material response and physical detail in this image are not authoritative.

## Generated concrete material

- Tool: built-in `image_gen.imagegen`, not the CLI fallback.
- Original generated file: `/Users/arthur/.codex/generated_images/01a16f7e-d72b-7d43-9073-93758f78a9a7/exec-45f17d12-720b-40d2-ac31-94072063b026.png`.
- Runtime copy: `public/content/art-study/materials/concrete-v1.png`.
- SHA-256: `06e76829194452fda9fcc1efd501e3d97aebda6fc84cb9f32b44f21178aae003`.
- Actual dimensions: 1254 × 1254; encoded size 4,145,728 bytes; base RGBA pixel estimate 6,290,064 bytes, excluding mipmaps and driver copies.
- Intended role: repeating concrete color texture. This is synthesized appearance, not a measured material scan or recovered original BVE detail. No normal or roughness map is inferred from this file.

Exact generation prompt:

> Use case: photorealistic-natural. Asset type: square seamless game material base-color texture, bare old subway tunnel concrete. Create a flat orthographic 2D material scan filling the entire square edge to edge. Medium-dark warm neutral gray poured concrete with subtle mottled mineral variation, fine aggregate, small pores and faint age stains. Industrial Hong Kong underground railway reference feeling. Medium contrast, restrained dry rough surface, not dramatic, not shiny, not wet, no cracks larger than hairline. Base-color only with even diffuse illumination: no directional lighting, no cast shadows, no vignette, no perspective, no objects, no cables, no rails, no signs, no joints or slab borders, no labels. Uniform scale across image and balanced edge values for tiling, avoid distinctive repeated landmarks. Suitable for repeating on long low-poly tunnel walls at roughly two meters per tile. 1024x1024 square composition.

The tool returned 1254 × 1254 despite the requested 1024 square size. The build must account for the actual output. Tiling quality and scale are reviewed on the rendered geometry; the prompt alone does not prove seamlessness.

Original BVE content, user references, generated texture and concept art remain outside Git. Source code, provenance and verification reports may be committed. The current game audio and operating data are retained for this visual experiment.
