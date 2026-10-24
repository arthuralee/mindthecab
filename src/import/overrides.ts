import type { RouteCommand } from "./text";
/** Explicit source-bound repairs fail closed if reimported content changes. */
export interface CommandOverride {
  id: string;
  sourceSha256: string;
  line: number;
  command: string;
  expectedArguments: string[];
  replacementArguments: string[];
  reason: string;
}
export function applyCommandOverrides(
  commands: readonly RouteCommand[],
  sourceSha256: string,
  overrides: readonly CommandOverride[],
): RouteCommand[] {
  const result = structuredClone(commands) as RouteCommand[];
  const targets = new Set<RouteCommand>();
  for (const override of overrides) {
    if (override.sourceSha256 !== sourceSha256)
      throw new Error(
        `Override ${override.id}: source hash changed; review required`,
      );
    const matches = result.filter(
      (c) =>
        c.line === override.line &&
        c.name === override.command &&
        JSON.stringify(c.args) === JSON.stringify(override.expectedArguments),
    );
    if (matches.length !== 1 || targets.has(matches[0]))
      throw new Error(
        `Override ${override.id}: missing or ambiguous source target at line${override.line}`,
      );
    targets.add(matches[0]);
    matches[0].args = [...override.replacementArguments];
  }
  return result;
}
export const ISLAND_SOURCE_SHA256 =
  "6b95b40327fdc5163b1e04022bafce6f246077cec662a40922ea4617f5e70d2c";
export const ISLAND_COMMAND_OVERRIDES: readonly CommandOverride[] = [
  {
    id: "central-station-fields",
    sourceSha256: ISLAND_SOURCE_SHA256,
    line: 157,
    command: "station",
    expectedArguments: ["Central", "", "", "ATS", ""],
    replacementArguments: ["Central", "", "", "0", "ATS", ""],
    reason:
      "Insert absent forced-red0 before ATS. Native raw-source comparison logs the malformed field; original file remains untouched.",
  },
];
