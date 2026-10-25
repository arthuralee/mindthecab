#!/bin/sh
set -eu
MINDTHECAB_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
MINDTHECAB_MONO="$MINDTHECAB_ROOT/reference-content/mono-extracted/mono.pkg/Payload/Library/Frameworks/Mono.framework/Versions/6.12.0"
export MONO_CFG_DIR="$MINDTHECAB_MONO/etc"
export DYLD_LIBRARY_PATH="$MINDTHECAB_MONO/lib"
export DYLD_FALLBACK_LIBRARY_PATH="$MINDTHECAB_MONO/lib:/usr/lib"
export FONTCONFIG_FILE="$MINDTHECAB_MONO/etc/fonts/fonts.conf"
export FONTCONFIG_PATH="$MINDTHECAB_MONO/etc/fonts"
MINDTHECAB_ASSEMBLIES="$MINDTHECAB_ROOT/reference-content/OpenBVE.app/Contents/Resources"
"$MINDTHECAB_MONO/bin/mono" "$MINDTHECAB_MONO/lib/mono/4.5/mcs.exe" -r:"$MINDTHECAB_ASSEMBLIES/OpenBveApi.dll" -out:"$MINDTHECAB_ROOT/reference-content/reference-trajectory.exe" "$MINDTHECAB_ROOT/tools/reference/TrajectoryProbe.cs"
"$MINDTHECAB_MONO/bin/mono" "$MINDTHECAB_ROOT/reference-content/reference-trajectory.exe" "$MINDTHECAB_ASSEMBLIES" "$MINDTHECAB_ROOT/reference-content/library/Trains/Island Line A246/Train.dat"
