#!/bin/sh
set -eu
MTR_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
MTR_MONO="$MTR_ROOT/reference-content/mono-extracted/mono.pkg/Payload/Library/Frameworks/Mono.framework/Versions/6.12.0"
export MONO_CFG_DIR="$MTR_MONO/etc"
export DYLD_LIBRARY_PATH="$MTR_MONO/lib"
export DYLD_FALLBACK_LIBRARY_PATH="$MTR_MONO/lib:/usr/lib"
export FONTCONFIG_FILE="$MTR_MONO/etc/fonts/fonts.conf"
export FONTCONFIG_PATH="$MTR_MONO/etc/fonts"
MTR_ASSEMBLIES="$MTR_ROOT/reference-content/OpenBVE.app/Contents/Resources"
"$MTR_MONO/bin/mono" "$MTR_MONO/lib/mono/4.5/mcs.exe" -r:"$MTR_ASSEMBLIES/OpenBveApi.dll" -out:"$MTR_ROOT/reference-content/reference-trajectory.exe" "$MTR_ROOT/tools/reference/TrajectoryProbe.cs"
"$MTR_MONO/bin/mono" "$MTR_ROOT/reference-content/reference-trajectory.exe" "$MTR_ASSEMBLIES" "$MTR_ROOT/reference-content/library/Trains/Island Line A246/Train.dat"
