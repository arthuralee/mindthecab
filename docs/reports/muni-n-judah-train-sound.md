# N Judah initial recorded train sound

28 October 2026. Following the first driving review, Arthur requested train sounds without station announcements. The sound-enabled isolated candidate is `reference-content/muni-n-judah/early-sound-v2/`, build `authored-d53ffe948e35dac44b23`. It contains 161 pinned files / 38,041,070 bytes, including seven mono 48 kHz, 16-bit FLAC clips (626,229 bytes). Application/runtime code is unchanged.

Start the saved candidate with:

```sh
node --import tsx tools/content/preview.ts reference-content/muni-n-judah/early-sound-v2 4197 --isolated --cache-dir reference-content/muni-n-judah/vite-cache-sound
```

Open `http://127.0.0.1:4197/?service=sf-n-judah-sunset-sf-siemens-lrv4` in the in-app browser. The user explicitly authorized retaining the review server. The earlier silent review on port 4196 remains separate. Concurrent previews need their own ignored Vite cache to prevent stale dynamic shader imports; `tools/content/preview.ts` now accepts this optional offline setting.

## Recording provenance and treatment

- [SOUNDS LIKE A TRAIN — Siemens S200 SF departure](https://www.youtube.com/watch?v=-eY84WrUr44): source SHA-256 `46b165409b9fe81558bb19bb4aa005f269c8b921c1db868367410dba2e25c5e6`. Modern Siemens vehicle verified in source imagery. Low/high traction, filtered running and approaching/braking textures are short selections from this platform recording.
- [SF Muni Transit Operations — LRV4 doors](https://www.youtube.com/shorts/JmaRr-ekggE): SHA-256 `2480b879f7aaf124726fd5039b233b33a153be4e3d5931cea09f7d0472882abb`. Frames identify the opening and closing events; the closing excerpt includes the warning tones.
- [K.K. — S200 horn](https://www.youtube.com/watch?v=6CFVLR8D8ag): SHA-256 `1f0f6486e0112adcd370547e61788d5f4847201371744dcb02e9eda29ab109e3`. Brief harmonic horn event; Muni Siemens visible in source thumbnail. Bound to H.

Exact excerpt times, filters, levels and limitations are in `content/authored/muni-n-judah/audio-clips.json`. Saved preparation: `reference-content/muni-n-judah/audio-v1/prepared.json`, hash `172443da583ad5d63293d21569c7fd7dbcc9d38abc163928fcd5ca62115e09eb`. The preparation command reuses existing loop conditioning and verified FLAC encoding. Assembly validates the saved report and every clip, owns them in the train package and does not regenerate audio.

The shared motor tables select low/high traction with restrained speed pitch and a braking layer fading to zero at rest. Running uses run0/run4; door opening/closing and horn use existing one-shot roles. Surface gain transitions into a modest 75 ms, low-passed tunnel reflection at the saved portal anchors. These are authored acoustic approximations from mixed platform/doorway recordings, not isolated components or a measured LRV4 cab model. The closing clip accompanies the existing instantaneous door state, not an enforced physical closing delay. There are no announcement bindings or speech assets.

Research also examined a magnetic-pickup inverter recording; it is not shipped as airborne train sound. A local Whisper screen found no segments in the departure recording, while door warning tones triggered repeated-word hallucinations, sometimes beyond the clip duration. Transcription is not listening acceptance or proof that a source is speech-free. Public source availability is not redistribution permission; any release clearance remains separate. No production hosting or installed-library publication occurred.

## Verification

- `npm run typecheck`: passed. Targeted authored-package, recorded-audio and audio lifecycle tests: 21 passed. Coverage includes pinned/escaped/missing inputs, motor selection, silence at rest, owner closure and absence of announcement bindings. Synthetic header fixtures test metadata guards; actual codec playback is checked separately.
- Exact final candidate canonical verification passed. Fixed-step driving served all four stops in 25,238 ticks / 420.63 seconds, none missed, no emergency, final alignment error 0.155 m. Route geometry/assets/placements/stops/scenario/speed limits/signals/announcements and train handling fields match the silent photographic candidate. Evidence: `reference-content/muni-n-judah/review-sound-v2/verification.json`.
- Clip analysis found zero full-scale or nonfinite samples; loop seam join/derivative ratios were 0.53, 1.78, 0.63 and 0.058 for low/high traction, braking and running. Evidence: `audio-v1/metrics.json`. These metrics do not establish subjective quality.
- First bounded browser audio capture reached the first arrival with zero audio errors. Output peak 0.302, RMS −30.35 dBFS, zero full-scale/nonfinite samples. This was `early-sound-v1`, before the final zero-speed braking fade refinement. Evidence: `review-sound-v1-capture/`.
- Final candidate capture also passed through the first arrival with no audio errors: 78.72 seconds, peak 0.324, RMS −30.37 dBFS, zero full-scale/nonfinite samples. Replay SHA-256 `6c7281b32746a9ac21cf98d907362543889eadd8771fac5947f4c3ebeb84698a`; evidence: `review-sound-v2-capture/{summary,metrics}.json` and `service.webm`. This dedicated real-time audio harness excludes scenery/performance measurement and makes no codec-comparison claim.
- In-app final candidate launched normally: seven decoded buffers, zero audio errors, horn and closing-door one-shots recorded; ordinary departure selected both traction and running loops. Pause suspended the audio context. Evidence: `review-sound-v2/in-app-audio.json` and `in-app-departure.json`. Final sound mix and tunnel perspective await the user's listening review.

The original photographic milestone report remains historical. Research media, prepared clips, captures and saved stages remain private ignored assets. Reusable preparation/binding tooling and authored policies are retained; no temporary launcher or authoring script is required.
