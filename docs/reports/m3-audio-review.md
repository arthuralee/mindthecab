# M3 representative audio and authoring workflow

The opt-in remastered mode retains the A246 recordings and four motor-table semantics. An authored station/tunnel envelope covers 390–870 m, transitions around the platform end at 520 m, and restores the baseline mix outside the sample. A quiet 73 ms low-pass early reflection applies only to motor and rolling/equipment buses. This is a reference-inspired acoustic interpretation, not a measured impulse response. No new recording or invented train sound was substituted.

Looping samples use cached, nondestructive copies with a 4 ms smoothstep overlap from the recording's tail into its beginning, then resume at the original adjacent sample. One-shots and original-mode buffers remain untouched. The overlap avoids an artificial fade to silence or an equal-power gain hump. Appearance/audio A/B changes crossfade the loop voices; scenery eviction never owns or destroys them. Original output headroom remains .75; remastered uses .6 for additional margin. Human listening must decide whether this balance and the short overlap preserve the desired train character.

Delivery waits suspend the audio clock itself. A running announcement keeps its playback offset throughout the wait and resumes with the same source; it cannot silently finish while the train is held. User pause/reset retain their existing stop-and-deduplicate behavior. Train and announcement buffers stay resident independently of visual chunks, including through pause, reset and delivery failure.

## Evidence

Run from the repository root with the development server available:

```sh
BASE_URL=http://127.0.0.1:4183 node tests/browser/m3-audio.mjs
BASE_URL=http://127.0.0.1:4183 node tests/browser/m3-audio-held.mjs
python3 tests/browser/m3-audio-analyze.py reference-content/evidence/m3-audio/original.webm reference-content/evidence/m3-audio/remastered.webm --output reference-content/evidence/m3-audio/objective-audio.json
npm test -- tests/audio-client.test.ts tests/audio-lifecycle.test.ts tests/audio-environment.test.ts tests/audio-loop.test.ts
npm run typecheck
```

Chrome captures use the actual browser `TrainAudio` with the same `createService` and `serviceDrivingCommands` as the game. Both modes replay precisely the same state, command and event sequence: SHA-256 `cec5ecf4f6fc5eceb8af1317482ec943aa847c82ee795ca30b5cf841d78994ee`. Each contains 128.95 seconds of fixed-tick state through Central arrival, doors and departure; the captured Opus files decode to 128.88 seconds. The dedicated audio harness samples presentation state every three simulation ticks and retains all intervening events. It intentionally excludes scenery/GPU work and is not frame-time evidence. The integrated delivery browser test separately exercises the real visual loader. Browser version and detailed cues are retained in ignored `reference-content/evidence/m3-audio/comparison.json` and the per-mode reports.

| Captured stereo output | Original | Remastered |
| --- | ---: | ---: |
| Absolute reconstructed PCM peak | .764729 | .595745 |
| RMS dBFS | -19.284 | -21.354 |
| Samples at/above full scale | 0 | 0 |
| Nonfinite samples | 0 | 0 |
| 100 ms windows below -70 dBFS | 0 | 0 |
| Longest exact-zero run | .020 s at capture start | 0 s |

An earlier mono-only screen returned a peak above full scale because FFmpeg's stereo-to-mono conversion added gain. That was a downmix artifact, not clipping in the actual stereo capture. The final figures above inspect both captured channels directly.

The source-loop screen compares endpoint jumps against ordinary adjacent-sample differences, before and after the same overlap algorithm at a common 48 kHz mono screening rate. For example Motor1 falls from 24.98 to .69 times adjacent-difference RMS; Run4 falls from 22.04 to 2.67. This measures a reduced discontinuity risk, not proof that no click is audible. Native-rate/channel processing occurs in the browser and the pure overlap invariant has a regression test. Full captured output has no detected 100 ms silence gap; listening is still required to judge joins, balance and source character.

The final remastered replay retains 29 original decoded buffers and 10 cached processed loop buffers. Total decoded PCM is 43,798,864 bytes (41.77 MiB), including 8,634,216 bytes of processed copies, below the recorded 64 MiB audio budget. The tests verify processed-buffer reuse, source/event identity, bounded crossfades, original-mode envelopes, lifecycle cleanup and rapid hold/reset races. Eleven audio tests pass and TypeScript passes.

The actual held-announcement browser test preserved context time exactly at .313469387755102 seconds through the 1.4-second wait, with one active announcement and four active loops. After release, context time advanced to 1.0042630385487528 with the same event counts and source identities. `delivery-held.webm` contains the intentional wait; this is separate from the uninterrupted A/B recordings.

## Listening review and skill

Ignored evidence contains `original-review.wav` and `remastered-review.wav`, matched 37-second excerpts: acceleration, platform-to-tunnel transition, coast, brake, station doors and departure. Full `original.webm` and `remastered.webm`, cue reports and held-announcement capture remain available. No perceptual listening claim is made by the agent: Arthur's listening acceptance remains pending.

The versioned [remaster-route skill](../../skills/remaster-route/SKILL.md) describes the creative reference → candidate → in-game motion/performance review → iteration → saved approved-package workflow. It distinguishes authoritative reviewed assets from nondeterministic prompts and links the repository's actual exporter, overrides, runtime schema and builder. It does not require regenerating approved art deterministically. Bundled skill validation passes with cached PyYAML supplied through `PYTHONPATH`; no skill assets were added to Git.
