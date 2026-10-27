# C341 authored realistic acceleration

26 October 2026. Arthur authorized the proposed remastered-only realism adjustment and production publication (“go for it”) after the [acceleration audit](c341-acceleration-audit.md). The retained `train-trt-c341-remastered` uses a saved source-bound profile through ordinary train fields. No shared runtime, schema or global source-import semantics changed.

## Saved calibration

`tools/c341-remaster/handling-profile.json` is the versioned authoring definition. The authoritative private candidate saves the same bytes as `reference-content/remaster/candidates/c341-photo-cab-v1/handling-profile-v1.json`, with its SHA-256 bound by `candidate.json.handlingProfile`. Publication packages this profile as pinned evidence. `handling.ts` rejects changed original train hashes/prior curves, invalid envelopes and absent authorization. The publisher refuses to reset an installed authored profile if its saved candidate loses the binding.

| Setting | Authored value |
| --- | --- |
| P1 / P2 / P3 / P4 starting traction | 0.25 / 0.50 / 0.75 / 1.00 m/s² |
| Constant-acceleration region | Through 40 km/h |
| Higher-speed region | Constant-power inverse-speed taper to 90 km/h |
| Above 90 km/h | Exponent-2 decay, continuous at the transition |
| Derived maximum traction force | 231,000 N for the retained 231,000 kg formation |

The 1.0 m/s² starting ceiling follows the [Taipei DORTS high-capacity train reference](https://ebook.dorts.gov.taipei/ebook/no21/files/basic-html/page22.html). Notch fractions, the 40 km/h transition and higher-speed taper are explicitly authored approximations; this is not a recovered or measured C341 traction trace. Operating limits remain route/driver controls; no new speed governor is introduced.

The raw source, archived original owner and native-recovered conversion remain unchanged. Only the remastered train's four acceleration curves, consistent maximum traction-force field and explicit diagnostic change. Source mass, formation, brakes, delays, jerk parameters, cockpit data, motor tables, recordings, photographic cab/panel, corrected −0.45 m eye x, route operations, 2,791 placements and all 44 brightness events remain intact. Existing native motor-brake blending derives its ceiling from the new lower maximum acceleration, so its response changes without editing brake fields. Saved review evidence remains distinct from authorization; final driving acceptance is pending.

## Measured behavior

Deterministic level-track trials use normal commands, fully released brakes, the same handle delays/resistance and the existing native response ramp. Time starts at the power command. These are simulator measurements, not real-vehicle timing claims.

| Notch | Peak net acceleration | 0–80 km/h | Distance to 80 km/h |
| --- | ---: | ---: | ---: |
| P1 | 0.225 m/s² | 139.28 s | 1,844.12 m |
| P2 | 0.475 m/s² | 62.02 s | 793.04 m |
| P3 | 0.725 m/s² | 40.10 s | 506.00 m |
| P4 | 0.975 m/s² | **29.72 s** | **371.59 m** |

The previous P4 profile reached 80 km/h in 15.85 s / 178.82 m with peak net 1.695 m/s². At 80 km/h, new P4 traction is 0.5 m/s² before resistance, compared with about 1.278 m/s² previously.

Braking trials accelerate normally to 80 km/h, coast for one second, then apply a brake command. With the corrected profile, the brake command starts at 80.78 km/h: B4 stops in 30.80 s / 345.39 m, B6 in 19.68 s / 221.79 m, and emergency in 17.93 s / 205.16 m. The old profile's coast/release transient starts the same procedure at 82.42 km/h; its B6 result is 17.63 s / 199.46 m. The lower motor-brake ceiling makes ordinary braking gentler and removes the old full-service/electric blend's unusually strong peak; source pneumatic/emergency fields are retained. Different initial speeds mean these are ordinary-command procedure comparisons, not matched-speed brake certification.

The conservative ordinary-control replay completes all 11 source stops with no misses in 112,058 ticks. It retains the earlier 8 m/s test-controller cap and does not establish full-speed timetable performance. Visible Codex normal-driving checks show gentle P1 motion, P4 progression through 80 km/h with live needles/digits, and a complete emergency stop with the cab, route scenery and brightness intact.

## Verification and preservation

All 58 focused handling, publication, train and service tests pass; typechecking passes. Checks cover continuous taper, ordered bounded notch output, source/profile conflicts, changed/missing profile guards, unchanged non-traction train fields, preserved cab/media/route pairings, package integrity and stale activation. The candidate is deterministic at build `8d1702f0154cf7e5ce79cd97`, with 44 pinned files / 5,489,101 bytes. Local canonical verification at activation covers 471 authored launches, 16 owners, 102 variants and 15,410 pinned files. Subsequent unrelated F Line work may change these library-wide counts.

Local activation changes only the C341 owner and its descriptive catalog note, retaining a recovery backup at `reference-content/c341-publication/backup-WLF89K/`. Private source comparisons, benchmarks, brake trials, replay, screenshots and activation records live under `reference-content/c341-handling/`. Saved image/panel/audio pins compare exactly; the original remains retired. No decoded geometry/image/audio resource cost is added.

The first R2 attempt verified immutable objects but refused the catalog switch because a concurrent unrelated local publication changed the source catalog. Production stayed unchanged. Selected Taipei records and owner manifests still matched the verified snapshot, so retry uses that frozen selected-family public root. The existing publisher reuses the unchanged route version and activates only the new train version, preserving unrelated remote listings/default with a conditional catalog write. Production verification and final version details are recorded with the completed upload below.

## Production activation

The completed retry activates train version **`v-df32715e37497299b2e3`**, retaining route version **`v-1044dc1b9907b6a82072`**. There are 52 objects in the new train version (45 original files including its manifest, plus seven Brotli sidecars); the 818 route objects are identical existing immutable objects. The selected publisher verifies 870 objects in total and does not overwrite their bytes. Both production services, all route/launch records, the Island/A246 package versions and production default are unchanged; only the C341 train version and its truthful handling-description note change.

Production R2 and Worker catalog readback match SHA-256 `8b96b0f53e26cff02d0da711e5ecd43160e6b58261b6114a0bef102b004e96c3`. Eighteen Worker-served files pass saved-hash checks, including the corrected train JSON, both owner manifests, cab documents, SVG instruments, scenery and audio. The production train curves match the saved profile and its maximum traction force is 231,000 N. Private `publish-log.json`, `remote-catalog-before.json`, `catalog-next.json` and `verification.json` retain exact versions and rollback inputs. The successful frozen uploader stage is `/var/folders/gh/4zs886pd5n12tks5phn9s0700000gn/T/mtr-hosting-stage-w9TSUY`.

A fresh normal-driving production session loads the corrected cab/train and initializes audio. Existing sessions retain the package version they loaded; reload or start a new service for the correction. No app/Worker deployment occurred. For rollback, reconcile the latest remote catalog and conditionally restore only the previous train pointer/description from the saved prior catalog; keep unrelated updates and all immutable versions.

Production normal-control follow-up shows sustained P1 acceleration with the new profile, live cab instruments, retained scenery/brightness and full-service B6 braking. Screenshots are saved as `evidence/production-p1.jpg` and `evidence/production-stopped.jpg`. Local rollback must likewise reconcile newer local work and restore only the prior C341 owner/handling note, not the archived whole catalog over concurrent F Line changes.
