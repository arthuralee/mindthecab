import { expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { previewFile } from '../tools/content/preview';
import { benchmarkTrain } from '../tools/content/benchmark-train';
import { parseTrainDat } from '../src/import/train';
import { a246Characteristics } from './fixtures/a246-characteristics';
import { decodePng } from '../src/import/png';

it('previews only content files, ignoring queries and rejecting encoded escapes', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'content-preview-'));
  try {
    mkdirSync(path.join(root, 'content'));
    writeFileSync(path.join(root, 'content/catalog.json'), '{}');
    writeFileSync(path.join(root, 'secret.json'), '{}');
    expect(previewFile(root, '/content/catalog.json?fresh=1')).toBe(path.join(root, 'content/catalog.json'));
    for (const url of ['/secret.json', '/content/../secret.json', '/content/%2e%2e/%2e%2e/secret.json', '/content/%', '/content/%5csecret.json', '/content/missing.json', '/content/'])
      expect(previewFile(root, url)).toBeUndefined();
  } finally { rmSync(root, { recursive: true }); }
});

it('benchmarks every notch without changing source handling and reports unreachable speeds', () => {
  const train = parseTrainDat(a246Characteristics), before = structuredClone(train);
  const report = benchmarkTrain(train, 20, 90);
  expect(train).toEqual(before);
  expect(report.acceleration).toHaveLength(train.definition.maxPowerNotch);
  expect(report.acceleration.every(t => t.reachedTarget)).toBe(true);
  expect(report.braking).toHaveLength(train.definition.maxBrakeNotch + 1);
  expect(report.braking.every(t => t.stopped && t.distanceMeters! > 0)).toBe(true);
  expect(report.acceleration.at(-1)!.milestones[0].seconds).toBeLessThan(report.acceleration[0].milestones[0].seconds);
  const bounded = benchmarkTrain(train, 400, 10);
  expect(bounded.acceleration.every(t => !t.reachedTarget)).toBe(true);
  expect(bounded.braking.every(t => !t.reachedEntrySpeed && !t.stopped)).toBe(true);
});

it('authors selected periodic material maps into a fresh directory and preserves saved outputs', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'material-maps-')), out = path.join(root, 'maps');
  const run = () => execFileSync(process.execPath, ['tools/remaster/author-material-maps.mjs', out, '16', 'concrete'], { stdio: 'pipe' });
  try {
    run();
    const bytes = readFileSync(path.join(out, 'concrete-normal.png')), image = decodePng(bytes);
    expect([image.width, image.height]).toEqual([16, 16]);
    const record = JSON.parse(readFileSync(path.join(out, 'provenance.json'), 'utf8'));
    expect(record.maps.map((m: { file: string }) => m.file)).toEqual(['concrete-normal.png', 'concrete-orm.png']);
    expect(() => run()).toThrow();
    expect(readFileSync(path.join(out, 'concrete-normal.png'))).toEqual(bytes);
  } finally { rmSync(root, { recursive: true }); }
});
