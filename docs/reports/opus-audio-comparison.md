# Opus 96/128 kbps comparison and listening samples

Recorded 27 October 2026. Arthur requested 96 versus 128 kbps samples before deciding on delivery conversion. He accepts iOS 18.4+ as an Ogg compatibility baseline, prefers one delivery format, and considers the existing recordings low quality. No runtime, package, catalog or production audio was changed by this work.

After the comparison work, Arthur raised sound-quality concerns and asked whether to return to FLAC. The recommendation is again the verified uniform 16-bit FLAC level-8 profile: retain its 38.1% saving and broad tested decoding rather than adopt Opus. These candidates and compatibility findings remain experimental evidence; no Opus migration was performed. FLAC avoids another lossy codec generation, although the previously documented bit-depth/headroom conversions remain explicit.

## Measured sizes

All 522 current audio files were encoded from the complete original saved recordings at both target rates, including the 112 existing FLACs. FFmpeg 7.1.1/libopus used audio mode, unconstrained VBR, complexity 10 and 20 ms frames. Output is Ogg Opus, 48 kHz, with original mono/stereo channels retained. Target bitrate is per stream, not per channel. No prior FLAC candidate, denoising, gain normalization or integer quantization was used as input.

| Delivery | Full-library bytes | Decimal MB | Smaller than current |
| --- | ---: | ---: | ---: |
| Current mixed audio | 204,726,229 | 204.726 | — |
| Previous uniform 16-bit FLAC candidate | 126,725,156 | 126.725 | 38.10% |
| Ogg Opus 128 kbps VBR | 59,909,258 | 59.909 | 70.74% |
| Ogg Opus 96 kbps VBR | 44,952,001 | 44.952 | 78.04% |

**96 saves 14,957,257 bytes / 24.9665% against 128.** The actual VBR results are smaller than the earlier simple 128 kbps duration estimate (about 65 MB), which did not encode these recordings. These are complete encoded-file sizes including container overhead, not a measured per-service CDN transfer. At 96, 464 files shrink and 58 grow; at 128, 385 shrink and 137 grow. Low-rate source WAV/MP3 files can grow despite the strong total reduction. The directly referenced 508-file union at 96 totals 44,337,153 bytes; pinned but unreferenced files are not used to inflate the saving.

Every candidate decodes through FFmpeg with finite samples, retained channels, and duration within one 48 kHz sample of the source. Five one-frame silent placeholders required explicit exact-zero resampling: FFmpeg otherwise emits an empty Ogg stream when resampling such a short input. They remain sub-millisecond silence with the nearest representable 48 kHz frame count; no 20 ms silence padding or audible substitution was introduced. Both complete output variants and all source pins/hashes were checked against unchanged inputs. The two-rate run took about 60 seconds with four workers, including probes and decode checks; this is not an isolated performance benchmark. Lossy samples are never claimed sample-exact.

## Listening set

The explicit saved plan selects two F announcements, R46 motor loops at normal and higher pitch, A246 rolling noise and a C341 door effect. Complete files were encoded before excerpts/repetitions. Original and both codec arms use identical excerpts, repeats, sample rates, channel layouts and pitch treatment. Mono is duplicated into stereo for the review montage. Two excerpts receive a shared linear gain across all three arms to prevent clipping after codec/resampling peaks; there is no independent loudness matching, denoising or second lossy encode.

| Start | Example | Treatment |
| --- | --- | --- |
| 0.00 s | F Line manual announcement | Full 5.6 s recording |
| 6.60 s | F Line automatic announcement | Full 2.42 s recording |
| 10.02 s | R46 motor | Six repetitions at normal pitch/speed |
| 17.02 s | R46 motor at 1.5× | Nine repetitions, higher pitch and speed, six seconds total |
| 24.02 s | A246 rolling sound | Two repetitions, 7.99 s total |
| 33.01 s | C341 door-close effect | Full 5.57 s recording |

The three montages are exactly **38.57965 seconds**, separated internally by one-second gaps. They are decoded float WAV review wrappers to avoid another lossy generation and let the user listen without Opus support. Their equal 14.8 MB WAV sizes are not codec-size evidence; the table above measures actual Opus files. Individual per-excerpt WAVs are also saved. RMS levels differ by less than 0.014 dB across the complete arms, with no nonfinite/full-scale samples. These mechanical measurements do not establish perceptual equivalence; user listening is pending.

Private listening files: `reference-content/evidence/opus-listening-2026-10-27/comparison-original.wav`, `comparison-96.wav`, `comparison-128.wav`, with mappings/hashes/gain records in `samples.json` and analyzer output in `metrics.json`.

## Compatibility evidence and release blocker

Actual `decodeAudioData` tests used every 96 kbps candidate and Chrome/Firefox also checked every 128 kbps candidate. Results:

- Chrome 156.0.8078.48: 522/522 pass at both bitrates, including exact decoded frame counts/channels and finite samples.
- Firefox 157.0: all files decode, but only 514/522 pass the strict frame-count check at both bitrates. Eight short recordings have excess decoded frames; the one-frame placeholders show 312 excess frames (Opus pre-skip length). Do not silently accept timing/loop differences.
- Playwright WebKit 27.2: 0/522 decode at 96; every Ogg Opus candidate returns `EncodingError`. This is a result in this test build, not proof that every installed Safari/iOS version fails.
- Installed Safari 27.0 was attempted through SafariDriver, but session creation is unavailable because Safari's Allow Remote Automation setting is disabled. The tool did not change it. Real Safari/iPhone behavior remains unverified.

WebKit's [Safari 18.4 announcement](https://webkit.org/blog/16574/webkit-features-in-safari-18-4/) advertises Ogg Opus/Vorbis media playback on the relevant OS versions. That alone did not establish support for this game's buffer-decoding path in the tested WebKit engine. Playwright [documents platform/media differences and that its WebKit is not branded Safari](https://github.com/microsoft/playwright/blob/main/docs/src/browsers.md). The earlier iOS-baseline discussion should therefore not be treated as a completed compatibility sign-off. No custom decoder, fallback format, timing trim or container switch was added. Before choosing Opus for production, validate actual Safari/iOS `decodeAudioData`, resolve Firefox padding, and perform ordinary in-game cue/loop/pause review. These are release blockers for adoption, not blockers for comparing the saved samples.

## Reproduction and reusable tools

The former `tools/audio/benchmark-flac.py` was extended and renamed `benchmark_audio.py`, reusing its source pin/inventory/concurrency guards rather than duplicating the pipeline. `create-listening-samples.py` imports its shared command/hash functions and accepts an explicit saved JSON plan; task paths are data, not embedded scripts. The browser checker now selects bitrate candidates/MIME types and can optionally use installed Safari without altering system settings.

```sh
python3 tools/audio/benchmark_audio.py public --codec opus --bitrates 96,128 --output <new-benchmark-directory> --jobs 4
python3 -B tools/audio/create-listening-samples.py <benchmark>/report.json <plan.json> --output <new-listening-directory>
PLAYWRIGHT_BROWSERS_PATH=/private/tmp/mtr-flac-browsers node tests/browser/check-audio-decode.mjs <benchmark>/report.json <new-browser-result.json> chrome firefox webkit --variant=96
node tests/browser/check-audio-decode.mjs <benchmark>/report.json <new-safari-result.json> safari --variant=96
python3 -B tests/test_flac_benchmark.py
```

Private evidence: `reference-content/evidence/opus-benchmark-2026-10-27/report.json`, `listening-plan.json`, `browser-96.json`, `browser-128.json` and `safari-96.json`. The earlier failed ultra-short-silence experiment is retained under `opus-benchmark-2026-10-26/`. All generated encoded/review assets remain uncommitted. Integration tests cover FLAC preservation/rounding, Opus 96/128, odd-rate stereo and single-frame silence, matched repeated/pitched listening output, unchanged inputs, invalid input diagnostics and overwrite refusal. Review WAVs were also checked with the existing capture analyzer. Browser/SafariDriver/local-server processes and automatic raw-PCM temporary directories have been closed/removed; no one-off launcher was retained.
