# HKHOS source support — 1 November 2026

Arthur requested adding the missing import support after the [source intake](hkhos-route-intake.md). This authorizes generic format/core work needed for the local imports, separately from content remastering. Downloads and derived content remain personal-use local-only; production publication is not authorized.

## Source text and expression parsing

The shared source decoder now recognizes authoritative UTF-16LE, UTF-16BE and UTF-8 byte-order marks. Malformed BOM-marked Unicode fails instead of being reinterpreted as Big5. Unmarked UTF-8/Big5 handling remains unchanged. Source bytes and hashes are not rewritten.

The generic CSV expression reader now distinguishes declaration indices from track arguments. It removes one complete argument wrapper from Hmmsim-style expressions while preserving literal parentheses in filenames and station names. Native `.Load(...)`, comma/semicolon pole indices and `$Chr(...)` are supported. Expressions split before character expansion, so an escaped comma cannot create another command. Damaged descriptive comments remain literal metadata; malformed operating expressions and unsupported macros still fail. No route identity or source filename controls this behavior.

`tests/csv-syntax.test.ts` covers both UTF-16 byte orders, malformed Unicode, source lines, indices, nested filenames, wrapped station arguments, escaped/literal commas, Unicode characters and rejection of unsupported or malformed expressions. The five-file focused parser/converter check passes 41 tests; application typechecking passes. The broader suite has 587 passing tests and the previously documented LT1973 saved-cab test expecting three pairings where six already exist.

The committed normal-player fixture check passes with installed Chrome, with evidence under `test-results/content-service-9JFg0D/`. `npm run test:fixture` in the shared working tree additionally runs pre-existing, uncommitted Settings-persistence assertions that currently time out at the Settings button after the terminal. A temporary copy of the committed check was run without changing that file and removed afterward. The missing bundled Chromium installation was avoided through the documented `BROWSER_EXECUTABLE` override. Preview/browser processes closed normally.

## Work remaining

The first restored text pass is a parser work area, not completed route conversion or a remaster. Offline random/include expansion, extended train headers/delays, missing signal definitions and native operations still need resolution and a fresh full import. Use new converted/report roots and preserve the first audited pass and the original archives. In particular, optional-resource omission approval does not justify dropping references that were merely wrapped incorrectly.
