/** Check every saved benchmark candidate through the game's browser decoding API. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium, firefox, webkit } from '@playwright/test';

/** Optional installed Safari coverage; requires its existing Remote Automation setting. */
async function launchSafari() {
  const reservation = createServer();
  await new Promise(resolve => reservation.listen(0, '127.0.0.1', resolve));
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  const driver = spawn('/usr/bin/safaridriver', ['--port', String(port)], { stdio: ['ignore', 'ignore', 'pipe'] });
  let logs = '', session;
  driver.stderr.on('data', bytes => { logs += String(bytes); });
  driver.on('error', error => { logs += String(error); });
  const request = async (method, resource, value) => {
    const response = await fetch(`http://127.0.0.1:${port}${resource}`, { method,
      ...(value === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) }) });
    const result = (await response.json()).value;
    if (!response.ok || result?.error) throw Error(result?.message ?? JSON.stringify(result));
    return result;
  };
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40; attempt++) {
      try { await request('GET', '/status'); ready = true; break; } catch { await new Promise(resolve => setTimeout(resolve, 100)); }
    }
    if (!ready) throw Error(`Safari driver unavailable: ${logs}`);
    session = await request('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari' } } });
    const prefix = `/session/${session.sessionId}`;
    const page = {
      goto: url => request('POST', prefix + '/url', { url }),
      evaluate: async (fn, argument) => {
        const result = await request('POST', prefix + '/execute/async', {
          script: `const done = arguments[arguments.length - 1]; Promise.resolve((${fn.toString()})(arguments[0])).then(value => done({ok:true,value}), error => done({ok:false,error:String(error)}));`,
          args: [argument ?? null],
        });
        if (!result.ok) throw Error(result.error);
        return result.value;
      },
    };
    return { version: () => session.capabilities.browserVersion, newPage: async () => page,
      close: async () => { try { await request('DELETE', prefix); } finally { driver.kill(); } } };
  } catch (error) { driver.kill(); throw error; }
}

const [reportFile, outputFile, ...options] = process.argv.slice(2);
const variant = options.find(option => option.startsWith('--variant='))?.split('=')[1];
const requested = options.filter(option => !option.startsWith('--variant='));
if (!reportFile || !outputFile || process.argv.includes('--help')) {
  console.log('Usage: node tests/browser/check-audio-decode.mjs <benchmark-report.json> <new-result.json> [chrome firefox webkit safari] [--variant=96]');
  process.exit(process.argv.includes('--help') ? 0 : 1);
}
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = JSON.parse(await readFile(reportFile, 'utf8'));
// Delivery builds expose final package files rather than benchmark candidates.
if(report.profile==='flac16-v1'&&Array.isArray(report.owners)){
  const root=path.resolve(path.dirname(reportFile)),files=[];
  for(const owner of report.owners){
    const manifest=JSON.parse(await readFile(path.join(root,owner.manifestUrl),'utf8'));
    for(const pin of manifest.files){
      if(!pin.url.endsWith('.flac'))continue;
      const bytes=await readFile(path.join(root,pin.url)),packed=bytes.readBigUInt64BE(18);
      files.push({file:pin.url.slice(1),sourceSha256:pin.sha256,sourceBytes:pin.bytes,
        sampleRateHz:Number(packed>>44n),channels:Number((packed>>41n)&7n)+1,frames:Number(packed&0xfffffffffn)});
    }
  }
  Object.assign(report,{input:root,levels:[8],failures:[],files});
}
assert.deepEqual(report.failures, [], 'Use a completed, unchanged-input benchmark');
const candidates = [];
for (const row of report.files) {
  const encoded = row.levels?.[variant ?? String(Math.max(...report.levels))];
  if (variant) assert.ok(encoded, `Missing candidate variant ${variant}`);
  if (variant && !encoded.candidate) assert.equal(variant, String(Math.max(...report.levels)),
    'Lower FLAC levels were measured but not retained; select the highest saved candidate');
  const candidate = encoded?.candidate ?? row.candidate;
  const root = path.resolve(candidate ? path.dirname(reportFile) : report.input);
  const file = path.resolve(root, candidate ?? row.file);
  assert.ok(file.startsWith(root + path.sep), 'Candidate escapes benchmark input/output');
  const bytes = await readFile(file);
  assert.equal(sha(bytes), encoded?.candidateSha256 ?? row.candidateSha256 ?? row.sourceSha256, `Changed audio: ${file}`);
  candidates.push({ row: { ...row, sampleRateHz: encoded?.sampleRateHz ?? row.sampleRateHz,
    frames: encoded?.frames ?? row.frames }, bytes, mime: encoded?.mime ?? row.outputMime ?? 'audio/flac' });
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
  response.writeHead(200, { 'Content-Type': item.mime, 'Content-Length': item.bytes.length, 'Cache-Control': 'no-store' });
  response.end(item.bytes);
});
try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
} catch (error) {
  await writeFile(outputFile, JSON.stringify({ benchmarkReport: path.resolve(reportFile),
    variant: variant ?? String(Math.max(...report.levels)),
    error: String(error), browsers: [] }, null, 2) + '\n');
  throw error;
}
const base = `http://127.0.0.1:${server.address().port}`;
const results = [];
const names = requested.length ? requested : ['chrome', 'firefox', 'webkit'];
try {
  for (const name of names) {
    const type = { chrome: chromium, firefox, webkit, safari: { launch: launchSafari } }[name];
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
    method: 'Actual browser decodeAudioData on complete saved candidates with their MIME type; encoded native and 48 kHz contexts. Validate frame count, channels, duration within one resampled frame, finite samples. WebKit is a Playwright engine test, not a real Safari/iOS device test. No playback/listening or package activation.',
    browsers: results }, null, 2) + '\n');
}
assert.equal(results.length, names.length);
assert.ok(results.every(result => !result.error && result.passed === candidates.length), 'One or more browsers failed; inspect saved result');
