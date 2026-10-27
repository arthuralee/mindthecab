# FLAC audio benchmark

Recorded 26 October 2026. This work benchmarks saved candidates only; canonical packages, catalog data, runtime playback and production were not changed.

Arthur prefers a single audio format, accepts occasional larger files if a majority shrink, considers these inherited recordings low quality, and requires browser compatibility. The evidence supports **native 16-bit FLAC at compression level 8**, retaining original sample rates, channels and frame counts. Do not preserve native 8/32-bit output merely to preserve the source container precision: actual browser decoding found incompatibilities that uniform 16-bit output resolves.

## Size results

All 522 local audio files were inspected, including 112 existing 16-bit FLAC files, retained byte-for-byte. Of the 410 files converted, **388 became smaller (94.6%)** and 22 became larger. Decimal MB below are file payload sizes, not measured CDN traffic.

| Source format | Files | Current MB | Uniform 16-bit FLAC MB |
| --- | ---: | ---: | ---: |
| Integer PCM WAV | 377 | 140.459 | 61.293 |
| Floating-point WAV | 16 | 5.757 | 1.393 |
| ADPCM WAV | 14 | 8.555 | 11.481 |
| MP3 | 3 | 0.996 | 3.599 |
| Existing FLAC | 112 | 48.959 | 48.959 |
| **Total** | **522** | **204.726** | **126.725** |

Total saving: **78,001,073 bytes / 38.1002%**. This includes converting every ADPCM/MP3 despite their growth. The five integer PCM files that grow are one-frame silence files: 230 bytes combined become 492 bytes, a 262-byte increase.

Direct route/train asset references cover 508 files; another 14 pinned integer WAVs are not directly referenced by current variant assets. The referenced union alone shrinks from **202,119,117 to 125,470,554 bytes (37.9225%)**, with 374 of 396 conversions smaller. These are whole-library unions, not a per-service download estimate. Existing family-local duplication is retained; no cross-family dependencies or new deduplication policy were introduced.

Level 5 totals 127,711,550 bytes; level 8 saves a further 986,394 bytes. The final full benchmark, including both levels, probes, decoding and verification, took about 32 seconds on this machine with four workers. This is not an isolated encoder/decoder performance comparison.

## Fidelity and browser profile

The default, source-precision experiment produced 8-bit FLAC for 93 old 8-bit WAVs and 32-bit FLAC for one integer WAV. Chrome decoded all 522 files, Firefox rejected the 32-bit file, and Playwright WebKit rejected all 93 8-bit files plus the 32-bit file. Those are real `decodeAudioData` failures, not MIME/capability guesses.

The final profile normalizes all newly encoded output to 16-bit. Existing FLAC is retained only if already at the requested bit depth; all 112 existing files matched. Promoting 8-bit samples to 16-bit is exact. The 16 float WAVs, three MP3s and single 32-bit integer WAV require explicit rounding. The remaining 502 files are sample-exact against FFmpeg's source decode (including the 112 unchanged files). FLAC encoding itself is verified lossless against its supplied integer PCM.

No resampling, channel changes, filtering, loop editing or dither was applied. The maximum rounding error relative to the conversion target is half a 16-bit step, **−96.33 dBFS**. Four files (three distinct recordings; an A279 file is present in two families) have decoded over-full-scale peaks. Only those copies receive the minimum attenuation required to fit integer PCM, at most **0.48942 dB**. The final candidates have zero clipped samples. These conversion/gain changes are recorded explicitly; they are not described as lossless preservation of those source samples, and no perceptual listening acceptance is claimed.

| Browser/engine | Version tested | Native/48 kHz decode results |
| --- | --- | --- |
| Installed Google Chrome | 156.0.8078.48 | 522/522 files pass |
| Playwright Firefox | 157.0 | 522/522 files pass |
| Playwright WebKit | 27.2 | 522/522 files pass |

Each candidate was fetched as `audio/flac` and decoded with actual browser `decodeAudioData`, the game's current API. Both native-rate and 48 kHz contexts were tested (one test when already 48 kHz), validating native frame counts, channels, finite samples and resampled duration within one output frame. This includes odd source rates such as 11,024 Hz and the one-frame silence clips. Chrome used the installed app; Firefox/WebKit were downloaded into `/private/tmp/mtr-flac-browsers`. All test servers and browser processes closed.

Playwright WebKit is engine coverage, **not a real Safari/iOS-device test**. Real Safari/iPhone playback, ordinary game loading, loops, cues and pause/resume remain release checks before production migration. This benchmark does not establish support for historical browser versions or replace listening review. A custom JavaScript decoder or WAV fallback is not indicated by the tested uniform profile.

## Reproduction and evidence

```sh
python3 tools/audio/benchmark_audio.py public --output <new-evidence-directory> --jobs 4 --avoid-clipping --target-bits 16
PLAYWRIGHT_BROWSERS_PATH=/private/tmp/mtr-flac-browsers node tests/browser/check-audio-decode.mjs <new-evidence-directory>/report.json <new-result.json> chrome firefox webkit
python3 -B tests/test_flac_benchmark.py
```

The offline tool (originally `benchmark-flac.py`, now `benchmark_audio.py` with Opus support) requires `ffmpeg`, `ffprobe`, reference `flac` and Python `numpy`. It writes a new evidence directory containing the highest-level candidates and per-file JSON results. Intermediate raw PCM and lower-level encodes use automatically removed temporary directories. It verifies source package pins, source/candidate PCM roundtrips, unchanged audio bytes/inventory and package/catalog snapshots. A concurrent catalog edit correctly failed one exploratory run; the final runs passed against unchanged inputs. No generated binaries are committed.

Private evidence under `reference-content/evidence/`:

- `flac-benchmark-2026-10-26/report.json`: initial source-precision/24-bit float experiment, including detected clipping.
- `flac-benchmark-headroom-v3-2026-10-26/report.json`: passing source-precision profile with clipping avoidance.
- `flac-benchmark-16bit-2026-10-26/`: float/MP3-only 16-bit comparison; `chrome-decode-v2.json` and `firefox-webkit-decode.json` retain the native 8/32-bit compatibility failures.
- `flac-benchmark-uniform16-2026-10-26/report.json` and `browser-decode.json`: final recommended profile, complete candidate hashes, per-file error/gain/size records and successful browser checks.

The Python integration tests passed: exact 8/16/24/32-bit integer roundtrips, retained existing FLAC, explicit 16/24-bit float rounding and headroom, uniform 16-bit normalization, unchanged sources, overwrite refusal and saved invalid-input diagnostics. The complete final corpus passed both encoder verification and independent raw PCM decode checks at levels 5 and 8. Browser coverage is recorded above. No preview/activation launcher or other one-off script was retained.

The next implementation should make this a deterministic saved-package delivery policy after existing repairs/loop preparation, preserve source filenames/IDs/provenance and private masters, update package pins/byte counts/build identities, and serve native FLAC with `audio/flac`. Keep playback generic; source/container names must not trigger runtime format branches. The majority-size condition is met; package migration is the next work area.
