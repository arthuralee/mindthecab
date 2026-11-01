# HKHOS route intake — 1 November 2026

Arthur requested downloading, converting and remastering the routes listed at [HKHOS downloads](https://www.hkhos.pp.ua/download.html).

## Source inspection

The live site was inspected in the in-app browser. HTTP retrieval through curl/search failed; the ordinary browser loaded the pages successfully. The index contains ten route-labelled entries, a Disneyland train entry whose Hmmsim package also includes a route, and an unrelated Shaoshan 8 AI-train add-on. The Kwun Tong trial and 2022 release cover the same named corridor but are separate source editions. These names do not imply identity with the older packages in the installed library.

| Source entry | Edition / stated coverage | Available controls / prerequisites |
| --- | --- | --- |
| [Kwun Tong DOWN](https://www.hkhos.pp.ua/download-ktl2.html) | 2022; v5.1; Choi Hung–Whampoa; 10.8 km | OpenBVE route; train explicitly excluded; M-Train or C-Train recommended |
| [Tuen Ma Phase 1 DOWN](https://www.hkhos.pp.ua/download-tmlp1.html) | 2021; Kai Tak–Wu Kai Sha; 17.1 km | Hmmsim marked coming soon; OpenBVE button points onward to HKRSC |
| [North Island UP](https://www.hkhos.pp.ua/download-nil.html) | 2020; Tamar reversing track–Po Lam; 14.1 km | Hmmsim and OpenBVE controls; hypothetical route |
| [Disneyland train / bundled route](https://www.hkhos.pp.ua/download-drl-train.html) | 2020; Disneyland–Sunny Bay/Siu Ho Wan depot; stated 9 km | OpenBVE train and Hmmsim route/train controls |
| [Tseung Kwan O UP](https://www.hkhos.pp.ua/download-tkl.html) | 2020; North Point reversing track–Po Lam/LOHAS Park; 12.3 km | Hmmsim package; C-Train/K-Train |
| [Tsuen Wan UP](https://www.hkhos.pp.ua/download-twl.html) | 2020; Central–Tsuen Wan depot reversing track; 16.6 km | Hmmsim package; C-Train/K-Train |
| [Island UP](https://www.hkhos.pp.ua/download-isl.html) | 2020; Kennedy Town reversing track–Chai Wan; 16.4 km | Hmmsim package; C-Train/K-Train |
| [Kwun Tong DOWN trial](https://www.hkhos.pp.ua/download-ktl.html) | 2018; v5.0; Choi Hung–Whampoa; 10.8 km | OpenBVE route; superseded by the separately listed v5.1 |
| [East Kowloon UP](https://www.hkhos.pp.ua/download-ekl.html) | 2017; Rumsey–Diamond Hill; 9.6 km | Hmmsim package; first-generation M-Stock |
| [East Rail DOWN](https://www.hkhos.pp.ua/download-eal.html) | 2017; Lo Wu–Hung Hom; 33.1 km | Original and lower-resolution Hmmsim controls; SP1900 |
| [West Rail DOWN](https://www.hkhos.pp.ua/download-wrl.html) | Index 2016 / details 2017; Tuen Mun–Hung Hom/Pat Heung depot; 15.6–35.6 km | Hmmsim and OpenBVE controls |

Distances, editions and suggested trains above are the source pages’ claims, not package verification. Download targets, source archive hashes, actual contents, train compatibility and conversion support remain unverified until download/extraction.

## Local download authorization and saved sources

Every inspected route download presents an agreement checkbox. The pages permit modification/conversion for personal play; modification followed by redistribution requires prior permission, direct rehosting for others is prohibited, and profit-making use is prohibited. No redistribution permission is established by this intake.

Arthur confirmed **“Accept terms; keep this work local.”** The HKHOS agreement controls were then accepted and the public download targets opened through the normal site. Public archive retrieval required no account credentials. Work is restricted to personal local use; no redistribution permission or production publication is established.

Thirteen source archives are saved privately: the ten initially available HKHOS packages, North Island and West Rail Hmmsim packages supplying player trains, and the Tuen Ma OpenBVE archive linked by HKRSC. All **3,725,458,286 bytes** were independently rehashed against the extraction pins. [Versioned source receipts](../../content/source-batches/hkhos-2026-11-01.json) retain exact source/download pages, archive sizes/hashes, local scope and library boundaries. No downloaded code was executed.

The checked safe extractor completed every archive, preserving legacy CP950 filename decisions and verifying entry/byte counts and confinement. The independent batch contains **47,463 source files**, **40 main route documents**, **53 Tuen Ma include fragments** and **23 supplied player-train configurations**. Included AI-train folders remain inside their source railway packages; they were not silently promoted to player trains. Archive and extracted sources remain recoverable under the private work root.

Tuen Ma’s linked publisher notes prohibit unauthorized redistribution and direct rehosting. Its additional linked Google usage document returned HTTP 410 when requested as text; this intake does not claim to have read that unavailable document. The publicly linked archive itself downloaded successfully.

Saved private evidence: `reference-content/hkhos-import-2026-11-01/`, including `download-terms.png`, `terms-accepted.png`, `kwun-tong-download-page.txt`, `browser-download-targets.json`, download receipts, extraction reports and `batch/source-layout.json`.

## First conversion audit and decision gate

The unmodified converter was run against this independent batch, leaving the installed source library and playable catalog untouched. Independent integrity verification passes: **47,463 source files**, **15,407 output files**, **93 route results** and **23 train results**, with source bytes unchanged. Thirty route definitions produced partial normalized geometry, and fourteen trains produced normalized train documents; these counts do not establish faithful playability. The saved-publication dry run reports **zero runnable services** and writes no owner/catalog. Saved output remains a diagnostic intermediate. The audit found:

- BOM-marked UTF-16 route files are rejected by the current UTF-8/Big5 decoder, including the Kwun Tong 2022 and trial route entrypoints.
- Hmmsim’s parenthesized arguments are misread as literal path/name characters. This breaks package references, required train-folder matching and station arguments; these are converter gaps, not proof of missing source media.
- East Kowloon, East Rail, Island and Tsuen Wan Hmmsim definitions reference signal model indexes without corresponding definitions. The importer rejects them; generic signal substitution has not been approved here.
- Tuen Ma uses weighted include macros for other trains, native destination commands and end-of-track buffer collision events. The first pass records rejected macros and unsupported behavior rather than establishing full support.
- Supplied Tuen Ma trains use extended `OPENBVE15311` headers; the Disneyland train uses per-notch delay lists. The current scalar-delay parser cannot faithfully import those configurations. No source physics was rewritten.

The user has been asked whether to add tested **offline** UTF-16 and parenthesized-syntax support, a moderate conversion-tooling work area requiring no player change. Arthur subsequently requested adding the missing support; [implementation and verification](hkhos-source-support.md) record that work. Existing OpenBVE source under `reference-content/OpenBVE/` confirms native parenthesized argument handling and identifies transponder/pattern commands as native ATS events, destination events as train display/selection behavior, and buffers as physical collision points. Further source-bound decisions may be needed after lexical conversion is correct. Implementing per-notch handling, moving other trains or buffer collisions in the player would be separate core work; the later support request separately authorizes the necessary generic support work.

Private audit: `batch/reports/source-feature-audit.json`, alongside the complete source inventory, source-before hash snapshot and individual route/train conversion results. Do not publish the partial normalization, treat syntactically broken references as accepted missing scenery, or begin creative remastering before the original can be meaningfully reviewed in the normal game. No new playable owner, catalog activation, remaster candidate or remote publication has occurred.

## Prepared workflow

Use the existing safe extractor and an independent batch library/conversion/report root. Do not run the whole-library converter, which clears its standard generated output, or reaggregate unrelated installed owners. Audit actual route/train features and package-scoped dependencies; reuse authorized optional-resource recovery categories and surface new operational blockers with their impact before selecting limitations. Verify actual train folder requirements rather than pairing by a similar route name.

For each playable original, inspect normal driving views before selecting material treatments. Save source-pinned remaster assets and mappings, retain original editions, and use the existing sibling staging/activation tools. New art stays pending user review. The later missing-support request separately authorizes the shared core work recorded in [the support report](hkhos-source-support.md); the initial intake alone did not. Production hosting remains unauthorized. Stop any newly started preview servers and remove one-off scripts before a completion commit.

No application files were changed by this intake. Existing session-loading edits in the shared checkout belong to other ongoing work and were left untouched. Application tests are not applicable to this source-only inventory; no playable-content verification has yet been claimed.
