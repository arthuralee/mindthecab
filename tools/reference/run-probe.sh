#!/bin/sh
set -eu
MTR_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
MTR_MONO="$MTR_ROOT/reference-content/mono-extracted/mono.pkg/Payload/Library/Frameworks/Mono.framework/Versions/6.12.0"
export MONO_CFG_DIR="$MTR_MONO/etc"
export DYLD_LIBRARY_PATH="$MTR_MONO/lib"
export DYLD_FALLBACK_LIBRARY_PATH="$MTR_MONO/lib:/usr/lib"
MTR_ASSEMBLIES="$MTR_ROOT/reference-content/OpenBVE.app/Contents/Resources"
"$MTR_MONO/bin/mono" "$MTR_MONO/lib/mono/4.5/mcs.exe" -out:"$MTR_ROOT/reference-content/reference-probe.exe" "$MTR_ROOT/tools/reference/Probe.cs"
"$MTR_MONO/bin/mono" "$MTR_ROOT/reference-content/reference-probe.exe" "$MTR_ASSEMBLIES"
