# C341 acceleration audit

26 October 2026. Arthur reported that Taipei accelerates excessively quickly after its production publication. The production train JSON is byte-identical to the locally measured saved train: SHA-256 `24fb536d10aff6c7fc97f7e860096229fb78bdd74fff1591e4527a29e044f9fc`, owner build `12a7ce85c45b1cad0b9ddc37`, R2 version `v-24835c1a6edc2766f58a`. No source, train, runtime or production data was changed by this audit.

The four active source acceleration rows are:

```text
3.6,0,130,22,1
4,0,130,45,1
5,0,130,67,1
6.2,0,130,90,1
```

They yield starting traction accelerations of 1.000, 1.111, 1.389 and **1.722 m/s²**. As previously authorized, the malformed zero stage-one acceleration uses OpenBVE's 1 m/s² default; every row's stage-two speed is raised to its 130 km/h stage-one speed. This produces sustained acceleration in every notch: first notch supplies 1 m/s² traction up to 130 km/h, while fourth notch still supplies about 1.278 m/s² at 80 km/h before resistance. The rows' fourth-column 22/45/67/90 values are invalid breakpoints in this ordering; they are not implemented notch speed governors. They cannot be reinterpreted as such without an explicit authored physics change.

Native evidence was rechecked against saved OpenBVE source `Plugins/Train.OpenBve/Train/BVE/TrainDatParser.cs` and `TrainManager/Power/BVE/BVEAccelerationCurve.cs`. Units are converted from km/h/s to m/s² once; the saved curves and evaluator match the native recovery/formula. OpenBVE compensates individual motor-car acceleration for trailer mass and then combines car forces; the aggregate curve does not need a second motor/trailer multiplier. Native `CarBase.cs` also applies the same minimum 10 m/s³ traction-response ramp used by the current port, contributing a sharp response. This is source/native compatibility behavior, not evidence of realistic C341 handling.

Deterministic ordinary-command trials fully release the brakes for ten seconds at rest, then measure elapsed simulated time from the power command. Normal source handle delay, native jerk behavior, train mass and resistance remain active. Stops for the isolated measurement are at 0 and 10,000 m; no state mutation, assisted controller or scanner speed is used.

| Notch | Peak net acceleration (m/s²) | 0–40 km/h | 0–80 km/h | Distance to 80 km/h |
| --- | ---: | ---: | ---: | ---: |
| P1 | 0.975 | 11.97 s | 23.50 s | 256.07 m |
| P2 | 1.086 | 10.97 s | 21.83 s | 240.00 m |
| P3 | 1.363 | 9.10 s | 18.60 s | 207.64 m |
| P4 | 1.695 | 7.62 s | **15.85 s** | **178.82 m** |

Repeating P4 with the actual Nankang route gradients gives the same initial milestones. The source route's first acceleration interval is level. A diagnostic-only flat 1 m/s² traction-envelope comparison reaches 80 km/h in 23.50 s. That comparison is **not** a calibrated replacement or a measured real C341 0–80 time.

Taipei DORTS' [official high-capacity train reference](https://ebook.dorts.gov.taipei/ebook/no21/files/basic-html/page22.html), section “電聯車重要諸元（以臺北高運量為例）”, specifies a maximum starting acceleration of **1.0 m/s² on straight, level track**, with 80 km/h operating / 90 km/h design speed. This is a system-level reference, not an exact measured C341 speed/tractive-effort trace. The saved P4 starting traction is about 72% above that starting-acceleration reference. A realism correction should be separately documented and bound to the retained remastered train, preserving the raw import and archive. Choosing actual notch progression and higher-speed taper requires authored calibration; the native repair should not silently change its meaning for every imported train.

The currently open production URL also selects the internal route scanner at **100 m/s (360 km/h)**. Its displayed Ready state is stationary; starting Scan route advances an inspection camera with simulation paused. That speed is independent of the train's acceleration curves. Normal Play uses train physics.

Validation: 51 train-parser, independent OpenBVE-component and service-dynamics tests pass. Private audit scripts, full numeric tables/trials and production identity readback are saved under `reference-content/c341-acceleration-audit/{audit.ts,audit.json,production.ts,production.json}`. These are reproducible simulation measurements and source comparisons, not a new production driving benchmark or real-vehicle performance test.
