/** Check every saved benchmark candidate through the game's browser decoding API. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium, firefox, webkit } from '@playwright/test';

const [reportFile, outputFile, ...requested] = process.argv.slice(2);
if (!reportFile || !outputFile || process.argv.includes('--help')) {
  console.log('Usage: node tests/browser/check-audio-decode.mjs <benchmark-report.json> <new-result.json> [chrome firefox webkit]');
  process.exit(process.argv.includes('--help') ? 0 : 1);
}
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = JSON.parse(await readFile(reportFile, 'utf8'));
assert.deepEqual(report.failures, [], 'Use a completed, unchanged-input benchmark');
const candidates = [];
for (const row of report.files) {
  const root = path.resolve(row.candidate ? path.dirname(reportFile) : report.input);
  const file = path.resolve(root, row.candidate ?? row.file);
  assert.ok(file.startsWith(root + path.sep), 'Candidate escapes benchmark input/output');
  const bytes = await readFile(file);
  assert.equal(sha(bytes), row.candidateSha256 ?? row.sourceSha256, `Changed audio: ${file}`);
  candidates.push({ row, bytes });
}
// Reserve a fresh output before starting browsers; failed runs still save diagnostics.
await mkdir(path.dirname(path.resolve(outputFile)), { recursive: true });
await writeFile(outputFile, JSON.stringify({ status: 'running' }) + '\n', { flag: 'wx' });
const server = createServer((request, response) => {
  if (request.url === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html' });
    response.end('<!doctype html><title>Saved audio codec compatibility</title>');
    return;
  }
  const match = /^\/audio\/(\d+)$/.exec(request.url ?? '');
  const item = match && candidates[Number(match[1])];
  if (!item) { response.writeHead(404); response.end(); return; }
  response.writeHead(200, { 'Content-Type': 'audio/flac', 'Content-Length': item.bytes.length, 'Cache-Control': 'no-store' });
  response.end(item.bytes);
});
try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
} catch (error) {
  await writeFile(outputFile, JSON.stringify({ benchmarkReport: path.resolve(reportFile),
    error: String(error), browsers: [] }, null, 2) + '\n');
  throw error;
}
const base = `http://127.0.0.1:${server.address().port}`;
const results = [];
const names = requested.length ? requested : ['chrome', 'firefox', 'webkit'];
try {
  for (const name of names) {
    const type = { chrome: chromium, firefox, webkit }[name];
    assert.ok(type, `Unknown browser ${name}`);
    let browser;
    try {
      browser = await type.launch({ headless: true, ...(name === 'chrome' ? {
        executablePath: process.env.BROWSER_EXECUTABLE ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      } : {}) });
      const page = await browser.newPage();
      await page.goto(base);
      const rows = [];
      for (let index = 0; index < candidates.length; index++) {
        const row = candidates[index].row;
        const decoded = await page.evaluate(async ({ index, rate, frames, channels }) => {
          const data = await (await fetch(`/audio/${index}`)).arrayBuffer();
          const outcomes = [];
          for (const targetRate of [...new Set([rate, 48000])]) {
            try {
              const context = new OfflineAudioContext(1, 1, targetRate);
              const start = performance.now();
              const buffer = await context.decodeAudioData(data.slice(0));
              const milliseconds = performance.now() - start;
              let nonfinite = 0;
              for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
                for (const value of buffer.getChannelData(channel)) if (!Number.isFinite(value)) nonfinite++;
              }
              const durationErrorFrames = Math.abs(buffer.duration - frames / rate) * targetRate;
              const pass = buffer.numberOfChannels === channels && buffer.sampleRate === targetRate &&
                nonfinite === 0 && (targetRate === rate ? buffer.length === frames : durationErrorFrames <= 1.01);
              outcomes.push({ targetRate, length: buffer.length, channels: buffer.numberOfChannels,
                durationErrorFrames, nonfinite, milliseconds, pass });
            } catch (error) { outcomes.push({ targetRate, pass: false, error: String(error) }); }
          }
          return outcomes;
        }, { index, rate: row.sampleRateHz, frames: row.frames, channels: row.channels });
        rows.push({ file: row.file, outcomes: decoded, pass: decoded.every(item => item.pass) });
        if ((index + 1) % 100 === 0) console.log(`${name}: ${index + 1}/${candidates.length}`);
      }
      const result = { browser: name, version: browser.version(), userAgent: await page.evaluate(() => navigator.userAgent),
        files: rows.length, passed: rows.filter(row => row.pass).length, failures: rows.filter(row => !row.pass), results: rows };
      results.push(result);
      console.log(`${name} ${result.version}: ${result.passed}/${result.files} passed`);
    } catch (error) {
      results.push({ browser: name, error: String(error) });
      console.log(`${name}: ${String(error)}`);
    } finally { await browser?.close(); }
  }
} finally {
  await new Promise(resolve => server.close(resolve));
  await writeFile(outputFile, JSON.stringify({ benchmarkReport: path.resolve(reportFile),
    benchmarkReportSha256: sha(await readFile(reportFile)),
    method: 'Actual browser decodeAudioData on complete native FLAC fetched as audio/flac; native and 48 kHz contexts. Validate frame count, channels, duration within one resampled frame, finite samples. WebKit is a Playwright engine test, not a real Safari/iOS device test. No playback/listening or package activation.',
    browsers: results }, null, 2) + '\n');
}
assert.equal(results.length, names.length);
assert.ok(results.every(result => !result.error && result.passed === candidates.length), 'One or more browsers failed; inspect saved result');
