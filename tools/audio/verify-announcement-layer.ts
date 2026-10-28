/** Replay every launch in a saved layer and check actual cue coverage and speech spacing. */
import assert from 'node:assert/strict';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {loadAnnouncementCandidate, applyAnnouncementLayer} from '../content/announcement-layer';
import {createService} from '../../src/core/service';
import {serviceDrivingCommands} from '../../src/core/serviceReplay';

export function verifyAnnouncementLayer(root: string, candidateRoot: string, reportFile: string) {
  assert(!existsSync(reportFile), 'Use a fresh replay report');
  const candidate = loadAnnouncementCandidate(candidateRoot), catalog = JSON.parse(readFileSync(path.join(root, 'content/catalog.json'), 'utf8'));
  applyAnnouncementLayer(root, candidateRoot, {checkOnly: true});
  const durations = new Map(Object.values(candidate.resources).map((r: any) => [r.id, r.durationSeconds])), reports: any[] = [];
  for (const family of candidate.plan.families) for (const variant of family.variants) {
    const owner = JSON.parse(readFileSync(path.join(root, 'content/routes', family.id, 'manifest.json'), 'utf8'));
    for (const launch of catalog.launches.filter((l: any) => l.routeId === variant.id)) {
      const source = JSON.parse(readFileSync(path.join(root, owner.variants[variant.id].serviceUrl), 'utf8'));
      const trainOwner = JSON.parse(readFileSync(path.join(root, launch.trainManifestUrl), 'utf8'));
      const train = JSON.parse(readFileSync(path.join(root, trainOwner.variants[launch.trainId].trainUrl), 'utf8'));
      const service = {...source, ...launch.scenarioOverride};
      const configuration = {startPositionMeters: service.scenario.startPositionMeters, stops: service.serviceStops, announcements: service.announcements, speedLimits: service.speedLimitEvents, routeSignals: service.routeSignals, adhesionEvents: service.adhesionEvents};
      const simulation = createService(service.route, train, configuration), calls: any[] = [], overlaps: any[] = [], expected = new Map<string, string>();
      for (const binding of variant.stationBindings) {
        expected.set('arrivalCue|' + binding.stopId, candidate.resources[binding.arrivalSequence].id);
        if (binding.departureSequence) expected.set('departureCue|' + binding.stopId, candidate.resources[binding.departureSequence].id);
      }
      for (const cue of variant.cues) expected.set('announcement|' + candidate.resources[cue.sequence].id, candidate.resources[cue.sequence].id);
      let lastEnd = -Infinity, previous: any, progressTick = 0, progressMeters = simulation.state.positionMeters;
      const seen = new Set<string>();
      for (let tick = 0; tick < 1500000 && simulation.state.phase !== 'completed'; tick++) {
        for (const command of serviceDrivingCommands(simulation.state, train, configuration)) simulation.dispatch(command);
        simulation.step();
        for (const event of simulation.drainEvents()) {
          if (!event.assetId || !durations.has(event.assetId)) continue;
          const key = event.type + '|' + (event.stationId ?? event.assetId);
          assert.equal(expected.get(key), event.assetId, 'Unexpected speech event ' + key); assert(!seen.has(key), 'Duplicate speech event ' + key); seen.add(key);
          const call = {type: event.type, stationId: event.stationId, assetId: event.assetId, seconds: simulation.state.timeSeconds, positionMeters: simulation.state.positionMeters, durationSeconds: durations.get(event.assetId)};
          if (call.seconds < lastEnd - 1 / 60 - .001) overlaps.push({previous, next: call, overlapSeconds: lastEnd - call.seconds});
          lastEnd = call.seconds + call.durationSeconds; previous = call; calls.push(call);
        }
        if (simulation.state.positionMeters > progressMeters + .1 || simulation.state.phase !== 'driving') {progressTick = tick; progressMeters = simulation.state.positionMeters;}
        assert(tick - progressTick < 18000, 'Service replay stalled');
      }
      assert.equal(simulation.state.phase, 'completed', 'Replay did not complete');
      assert.deepEqual(simulation.state.completedStopIds, service.serviceStops.map((s: any) => s.id), 'Replay missed stops');
      const missing = [...expected.keys()].filter(key => !seen.has(key));
      reports.push({launchId: launch.id, routeId: variant.id, completed: true, ticks: simulation.state.tick, missing, overlaps, calls});
    }
  }
  const result = {candidateSha256: candidate.candidateSha256, method: 'Complete fixed-step ordinary-control simulation of every matching launch, including source signals, stops and launch overrides. Check every authored arrival, scheduled departure and distance call exactly once and compare their complete audio durations. Environmental/radio mixing and human listening are separate.', launches: reports.length, passed: reports.length > 0 && reports.every(r => !r.missing.length && !r.overlaps.length), reports};
  writeFileSync(reportFile, JSON.stringify(result, null, 2) + '\n'); assert(result.passed, 'Missing or overlapping speech; inspect replay report');
  return {launches: result.launches, calls: reports.reduce((n, r) => n + r.calls.length, 0), passed: result.passed};
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [root, candidate, report] = process.argv.slice(2); assert(root && candidate && report, 'Use <public-root> <saved-candidate> <fresh-report.json>');
  console.log(JSON.stringify(verifyAnnouncementLayer(path.resolve(root), path.resolve(candidate), path.resolve(report))));
}
