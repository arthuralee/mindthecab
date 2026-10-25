// OpenBVE semantics adapted; source attribution and applicable BSD-2 notice:
// docs/licenses/OpenBVE-BSD-2-Clause.txt
import type { TrackSample, Vector3 } from "../core/contracts";
import type { ImportedTrackBlock } from "../content/imported";

/** Port of the prescribed 25m block geometry in CsvRw.ApplyRouteData and
 * OpenBveApi TrackFollower, pinned OpenBVE 1.14.1.2. No renderer dependencies. */
export function buildTrackBlocks(
  states: { radiusMeters: number; gradient: number; heightMeters: number; turnRatio?: number }[],
  lengthMeters = 25,
): ImportedTrackBlock[] {
  let position: Vector3 = { x: 0, y: 0, z: 0 };
  let heading = 0;
  return states.map((state, index) => {
    heading += Math.atan(state.turnRatio??0);
    const horizontal = lengthMeters / Math.hypot(1, state.gradient);
    const turn = state.radiusMeters === 0 ? 0 : horizontal / state.radiusMeters;
    const chord =
      state.radiusMeters === 0
        ? horizontal
        : 2 * Math.abs(state.radiusMeters) * Math.sin(Math.abs(turn) / 2);
    const chordHeading = heading + turn / 2;
    const block: ImportedTrackBlock = {
      startMeters: index * lengthMeters,
      lengthMeters,
      position: { ...position },
      headingRadians: chordHeading,
      entryHeadingRadians: heading,
      radiusMeters: state.radiusMeters,
      gradient: state.gradient,
      heightMeters: state.heightMeters,
    };
    position = {
      x: position.x + Math.sin(chordHeading) * chord,
      y: position.y + horizontal * state.gradient,
      z: position.z + Math.cos(chordHeading) * chord,
    };
    heading += turn;
    return block;
  });
}
export function sampleImportedTrack(
  blocks: readonly ImportedTrackBlock[],
  distanceMeters: number,
): TrackSample {
  const last = blocks.at(-1);
  const length = last ? last.startMeters + last.lengthMeters : 0;
  if (
    !last ||
    !Number.isFinite(distanceMeters) ||
    distanceMeters < 0 ||
    distanceMeters > length
  )
    throw new RangeError(
      `Imported track distance ${distanceMeters} outside [0,${length}]`,
    );
  const block =
    blocks[
      Math.min(
        blocks.length - 1,
        Math.floor(distanceMeters / blocks[0].lengthMeters),
      )
    ];
  const local = distanceMeters - block.startMeters;
  const horizontal = local / Math.hypot(1, block.gradient);
  const turn = block.radiusMeters === 0 ? 0 : horizontal / block.radiusMeters;
  const chord =
    block.radiusMeters === 0
      ? horizontal
      : 2 * Math.abs(block.radiusMeters) * Math.sin(Math.abs(turn) / 2);
  const angle = block.entryHeadingRadians + turn / 2;
  const headingRadians = block.entryHeadingRadians + turn;
  const pitchRadians = Math.atan(block.gradient);
  return {
    distanceMeters,
    segmentId: `block-${block.startMeters}`,
    position: {
      x: block.position.x + Math.sin(angle) * chord,
      y: block.position.y + horizontal * block.gradient,
      z: block.position.z + Math.cos(angle) * chord,
    },
    tangent: {
      x: Math.sin(headingRadians) * Math.cos(pitchRadians),
      y: Math.sin(pitchRadians),
      z: Math.cos(headingRadians) * Math.cos(pitchRadians),
    },
    gradient: block.gradient,
    headingRadians,
    pitchRadians,
  };
}
