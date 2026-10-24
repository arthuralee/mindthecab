# Local train content audit — 24 October 2026

Recommend **mtr_A246** paired with the Island Line for the first M2 reference. It is the smallest supplied train, explicitly names that line, and contains no custom native plugin. The supplied package is a legacy BVE2 representation with modest cab graphics and questionable physical dimensions; choosing it does not establish real-train fidelity or permission to redistribute/remaster its assets. Route completeness is audited separately.

## Method and evidence locations

Read-only inspection used `bsdtar -tf` and `bsdtar -xOf` on the three original archives, followed by the extracted staging tree. The current extracted library is `/Users/arthur/Downloads/bve/Trains`, also available through the ignored `reference-content/library/Trains` symlink; evidence roots below are relative to `/Users/arthur/Downloads/bve`. Original archives and helper executables now reside in `/Users/arthur/Downloads/bve-original-backup-2026-10-24`; descriptions of those files below record the original audit, not their presence in the cleaned library. No EXE, DLL, object file, static library, or bundled converter was executed. Native executables were only listed/read as archive data. No web sources were needed. WAV headers were inspected with Python's standard `wave` module; unsupported format tags are reported, not interpreted as corrupt audio. Filenames/text were read as UTF-8 or Big5/CP950 as appropriate.

| Archive | Compressed size | Train variants | Train format and presentation | Custom-plugin evidence |
| --- | ---: | --- | --- | --- |
| `mtr_A246.exe` | 7,178,839 bytes | A246 Phase2B, Island Line | `BVE2060000`, legacy `Panel.cfg`, BMP/WAV | No DLL, `ats.cfg`, source, or plugin-state expressions in all 42 archive entries (41 regular files) |
| `mtr_p2c_3d_KTL(A279-262).rar` | 21,067,326 bytes | A279–A262 Phase2C, Kwun Tong Line | `OPENBVE`, `panel.animated`, animated exteriors, CSV geometry, PNG/BMP/WAV | `OS_Ats1.dll`, `TKL_K.dll`, `OS_Ats1.cfg`, partial build artifacts; no activation `ats.cfg` or corresponding source |
| `K Train Gift Pack.rar` | 290,690,133 bytes | TCL and five TKL sets | `OPENBVE`, animated cabs/exteriors, B3D/CSV, textures, WAV | TCL `Plugin.dll`; all six have active destination plugin-state expression; no activation `ats.cfg` or source found |

Extracted sizes: A246 8,810,446 bytes/41 files; A279–A262 59,820,563 bytes/308 files. Gift variants each occupy roughly 138–170MB, including redundant resources and editor/backup files.

## A246: preferred first reference

Evidence root: `Trains/Island Line A246/`.

`Train.txt` calls this “MTR Phase 2B Train Coach A246 for the Island Line”, gives formation `A231-C231-D725-B471-C471-D727-C246-A246`, credits editing to Wesley Tan / 2014 Productions Limited, and says “For BVE2 only.” It carries “Copyright 2003-2007 Pochi Web. All rights reserved”. No permissive license, modification grant, or publishing/commercial grant is present. The audit records that statement; it makes no legal determination. Keep attribution/provenance, and resolve asset modernization/redistribution permission before a public release.

`Train.dat` starts `BVE2060000`. Literal relevant sections:

| Section | Values observed | Import/verification implication |
| --- | --- | --- |
| Acceleration | `1.6,1.6,55,55,4`; `3.2,3.2,55,55,4`; `4.8,4.8,65,65,4`, followed by five extra rows | Three powered notches from handle configuration; preserve source rows and verify legacy version semantics rather than flattening to constant force |
| Performance | `4`, `0.3` | Legacy deceleration/adhesion data; later fields absent, so version-specific defaults matter |
| Delay | `0.1, 0.1, 0.5, 0, 0.5, 0.5` on separate lines | Preserve legacy timing fields, including extra entries |
| Move | `100,100,300,300,300,300` | Jerk/pressure-change rates require actual legacy parser semantics |
| Brake | `1,2,2` | Resolve brake model/control system before claiming compatibility |
| Pressure | `320,350,700,780` | Source pressure units/defaults require conversion to internal SI |
| Handle | `1,3,3,3` | Combined handle configuration, three power and three brake notches |
| Car | `15,8,0,0,18,0` | Source describes 8 motor cars at15 tonnes and18m nominal length, zero trailers; do not silently replace with guessed real MTR figures |
| Device | `0,0,0,1,0,2,5,0` | Built-in devices still exist; plugin-free does not mean safety-system-free. Decode legacy flags and compare behavior in a reference runtime |

This yields nominal120t/144m if interpreted conventionally; that is source-content fidelity, not a validated real formation. Source cockpit is `730,2500,-700` in its native units. Four motor sound tables (`MOTOR_P1/P2/B1/B2`) are supplied. They require legacy speed/pitch/volume table interpretation rather than simply one looping motor sound.

`Panel.cfg` contains a static `panel` bitmap, BC and MR pressure needles (700/720kPa scale), speedometer (maximum102 native speed scale), an `ATC=limit` indicator, door pilot lamps, and brake indication. This is a complete small legacy 2D cab with no external object/exterior definition. It is suitable for an initial functional conversion; a modern 3D cab would need separately authored work and provenance. The ATC graphic alone does not establish the exact safety behavior; resolve `#DEVICE` and route signaling together.

There are26 WAV files: air/brake, door open/close, horn variants, departure/loop sounds, motor0–9, point and run0/4/5. Python identifies all26 as PCM16 at16–44.1kHz, mono or stereo. Eleven BMP files supply panel/instruments/preview. No `sound.cfg` exists; support legacy conventional filenames and motor tables. The full archive has no missing external plugin dependency declaration. Reference-runtime comparison remains required because the author targets BVE2, not explicitly modern openBVE.

## A279–A262: richer cab, unresolved native behavior

Evidence root: `Trains/Kwun Tong Line A279-A262/`.

`train.txt` names the Kwun Tong Line and formation `A279-C279-D739-B486-C486-D761-C262-A262`. Editing credit is Marcus Purwanto / 2016 MTRA155224 Productions, “For openBVE only”; copyright2009–2011 Windsome's Studio, all rights reserved. No permissive grant found.

`train.dat` is `OPENBVE`. Four acceleration rows are `0.6/1.5/2.7/3.6` initial acceleration with full five-value curves; performance deceleration2.05, static friction0.35, rolling coefficient0.0025 and drag1.2. Power delay0.7s; brake delay0.2s. Handle is combined,4 power/3 brake. Car data is6×30t motor plus2×28t trailer (nominal236t),22.5m length. Exterior extension data instead gives24.68m for all eight cars; this source discrepancy must be retained/reconciled by reference observation, not hidden. Device comments specify ATS1, ATC0, EB0, constant speed0, manual door mode2/2.

`panel.animated` references CSV 3D cab objects and uses built-in power/brake/speed/door/pressure expressions. Recursive scan found no active `pluginstate` expression. Nine animated files,70 CSVs,135 PNGs,44 BMPs and33 WAVs provide significantly richer assets than A246. One WAV has format tag3 (float), so audio conversion should normalize it; other audio is PCM8/16 at8–44.1kHz. No `sound.cfg` exists.

Two DLLs are present, plus `dllmain.o`, `libats.a`, `libats.def`, and `Makefile.win`. The Makefile declares `dllmain.cpp` as a required source, but **that source is absent**. Build artifacts are not source availability. `OS_Ats1.cfg` maps custom indicators13–15,10–12,7–9 into indices99–107. No `ats.cfg` selects a plugin, so actual loading/activation is unresolved. Do not execute native code or claim no plugin behavior merely because cab expressions are built-in. Investigate with an authorized reference runtime or obtain source/specifications before selecting this as the first fidelity target.

## K Train Gift Pack: six variants, poor first scope

Evidence roots: the six individual `Trains/Tung Chung Line K-Train 25m/` and `Trains/Tseung Kwan O Line K-Train 25m (A…)/` directories. The former gift-pack wrapper has been removed.

Variants are `HKMTR TCL K-Train 25M` and `HKMTR TKL K-Train 25M(A301-302)`, `(A307-308)`, `(A315-316)`, `(A319-320)`, `(A325-326)`. All have `OPENBVE` train.dat, `panel.animated`, `extensions.cfg`, eight-car exterior definitions, B3D/CSV objects, and native-name WAV sound sets without `sound.cfg`.

TKL Train.txt identifies urban K-Stock and, in the English variants, North Point / Po Lam / LOHAS Park directions. TCL Train.txt identifies Tung Chung Line, credits Ryan Law, describes three manual announcements, and states all rights reserved in Chinese and English. No license grant found. Other variant files identify manufacturing companies, which are not necessarily the asset authors; authorship/permissions remain incomplete.

All variants have4 power/7 brake notches and a combined handle, performance deceleration5.04, friction0.28, rolling0.0025, drag1.2, zero handle delays, nominal8×15t powered cars,24.7m car length. Device fields explicitly declare ATS1, ATC2, EB1, constant-speed1 and manual doors2/2. TKL traction rows have initial acceleration1.5/3.75/5/6 with unusually high curve exponents3/7/20/100; Train.txt advertises4.68km/h/s while source top-notch initial value is6. That discrepancy needs reference verification. TCL curves differ (1.2/2.4/3.6/5). Exterior car lengths vary23.2–26.1m and coupler data include an unusual `Distances=3,0.5`; do not normalize away without checking.

Only TCL contains `Plugin.dll`, and its panel uses `pluginstate[100]` for a target-speed needle at line63. Every variant has active `exterior/A321.animated` line297: `Statefunction = Mod[value + pluginstate[107], 16]` for destination selection. Other pluginstate220–223 expressions are commented out. The five TKL directories have no DLL or `ats.cfg`; this still leaves unresolved destination behavior and built-in safety systems. No plugin source was found. Automatic substitution of a fixed destination would be a declared limitation, not compatibility.

Audio adds conversion work: Python reports WAV format tags2 (ADPCM) and17 (IMA ADPCM) alongside PCM8/16/32, mono/stereo,8–48kHz; these tags require a suitable decoder/transcode step rather than ordinary browser assumptions. The pack includes redundant WAV copies, `.ufo`/`.psd` editing files, caches, nested destination-only archives and `exterior/converter2.0r.exe`. These are packaging artifacts, not required browser-runtime code. Nested destination archive listings contain image/CSV content, not plugin source. The converter was not executed.

## Selection and unresolved checks

A246 wins for first M2 because its declared line matches the Island route, the whole payload is8.81MB extracted, conventional audio is straightforward, cab scope is small, and custom plugin activation/source questions are absent. It still requires a faithful BVE2 parser for dynamics, motor tables and built-in safety; M1's generic model is not a compatible substitute. The proposed first service is Sheung Wan445m → Central1420m → Admiralty2270m (1825m total). The route declares absent `mtr_p1_rn`, so A246 is an explicit same-line substitution rather than the route author's specified train. Route asset references and signal expectations must be resolved for the slice. An authorized openBVE/BVE reference run or reference capture is still needed before claiming comparison acceptance.

A279–A262 is the most credible second choice for richer presentation if Kwun Tong is prioritized, but its unresolved plugin artifacts and mismatched train/exterior lengths add uncertainty. The K gift pack has the largest conversion surface and should follow smaller content, with target-speed/destination systems explicitly specified rather than silently dropped.

This audit changes no gameplay code and begins no importer implementation. Public modernization/commercial permissions remain separate unresolved items; having the archives locally is not evidence of those permissions.
