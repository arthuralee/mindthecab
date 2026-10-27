/** Offline saved-candidate boundaries. No filesystem read may follow a content-provided path unchecked. */
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import type { SavedCabControl, SavedCabSubject } from '../../src/content/delivery';

export interface Pin { bytes: number; sha256: string }
export const sha256 = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
export function savedName(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !value || /[\\%?#:\x00-\x1f]/.test(value) || value.startsWith('/') || path.posix.normalize(value) !== value || value.split('/').some(part => !part || part === '.' || part === '..')) throw Error('Unsafe saved dependency ' + value);
}
export function localRead(root: string, name: string): Buffer {
  savedName(name);
  // Resolve only the caller-selected root; reject symlinks in every content-selected component.
  if (lstatSync(root).isSymbolicLink()) throw Error('Symlink content root ' + root);
  let file = realpathSync(root);
  for (const part of name.split('/')) {
    file = path.join(file, part);
    if (lstatSync(file).isSymbolicLink()) throw Error('Symlink content dependency ' + name);
  }
  if (!lstatSync(file).isFile()) throw Error('Non-file content dependency ' + name);
  return readFileSync(file);
}
export function pinIndex(files: unknown, key: 'name' | 'url', validate: (value: unknown) => void): Map<string, Pin> {
  if (!Array.isArray(files) || !files.length) throw Error('Missing content pins');
  const pins = new Map<string, Pin>();
  for (const file of files) {
    const name = file?.[key]; validate(name);
    if (pins.has(name)) throw Error('Duplicate content pin ' + name);
    if (!Number.isSafeInteger(file.bytes) || file.bytes < 0 || typeof file.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(file.sha256)) throw Error('Invalid content pin ' + name);
    pins.set(name, file);
  }
  return pins;
}
export function pinnedRead(root: string, name: string, pin: Pin | undefined): Buffer {
  if (!pin) throw Error('Unpinned content dependency ' + name);
  const bytes = localRead(root, name);
  if (pin.bytes !== bytes.length || pin.sha256 !== sha256(bytes)) throw Error('Content hash mismatch ' + name);
  return bytes;
}
function validSubject(subject: SavedCabSubject): boolean {
  if (!subject || typeof subject !== 'object') return false;
  switch (subject.kind) {
    case 'controller': case 'power': case 'brake': case 'reverser': return true;
    case 'speed': return ['mph', 'km/h'].includes(subject.unit) && (subject.digit === undefined || Number.isInteger(subject.digit) && subject.digit >= 0 && subject.digit <= 2);
    case 'pressure': return ['brake-cylinder', 'main-reservoir', 'straight-air-pipe', 'brake-pipe'].includes(subject.circuit);
    case 'doors': return ['closed', 'left-open', 'right-open'].includes(subject.state);
    default: return false;
  }
}
export function validateControls(controls: SavedCabControl[], gltf: { nodes?: { name?: string }[] }) {
  if (!Array.isArray(controls) || !controls.length || !Array.isArray(gltf.nodes)) throw Error('Missing saved cab controls/nodes');
  const targets = new Set<string>();
  for (const control of controls) {
    if (!control || typeof control.node !== 'string' || gltf.nodes.filter(node => node.name === control.node).length !== 1 || targets.has(control.node)) throw Error('Missing or ambiguous saved cab control node ' + control?.node);
    targets.add(control.node);
    if (!('subject' in control) || !validSubject(control.subject)) throw Error('Invalid saved cab control subject');
    if (control.kind === 'rotation') {
      if (!['x', 'y', 'z'].includes(control.axis) || ![control.minimum, control.maximum, control.initialRadians, control.finalRadians].every(Number.isFinite) || control.minimum >= control.maximum) throw Error('Invalid saved cab control range');
    } else if (control.kind !== 'visibility' || !Number.isFinite(control.equals)) throw Error('Invalid saved cab control kind/state');
  }
}
