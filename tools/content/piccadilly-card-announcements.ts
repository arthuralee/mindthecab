/** Explicit offline registration of the saved Piccadilly PCC announcement layer. */
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {applyAnnouncementLayer, loadAnnouncementCandidate} from './announcement-layer';
import {localRead} from './saved-inputs';

export const piccadillyCardPlan = path.resolve('content/piccadilly-card-announcements.json');
export const savedPiccadillyCard = path.resolve('reference-content/piccadilly-card-announcements/saved-v2');
export const previousPiccadillyCard = path.resolve('reference-content/piccadilly-card-announcements/saved-v1');
const families = ['piccadilly-line', 'piccadilly-line-remastered'];
export function hasPiccadillyCardLayer(root: string, family: string) {
  const file = path.join(root, 'content/routes', family, 'manifest.json');
  return existsSync(file) && Object.values(JSON.parse(readFileSync(file, 'utf8')).variants).some((v: any) => v.evidence?.['ANNOUNCEMENTS.json']);
}
export function applySavedPiccadillyCard(root: string) {
  if (!families.some(id => existsSync(path.join(root, 'content/routes', id, 'manifest.json')))) return [];
  return applyAnnouncementLayer(root, savedPiccadillyCard, {expectedPlanFile: piccadillyCardPlan, previousCandidateRoot: previousPiccadillyCard});
}
export function assertSavedPiccadillyCard(root: string, family: string) {
  return applyAnnouncementLayer(root, savedPiccadillyCard, {expectedPlanFile: piccadillyCardPlan, onlyFamily: family, checkOnly: true});
}
/** Old recovery verifies the installed predecessor; aggregation then applies the explicit update. */
export function assertInstalledPiccadillyCard(root: string, family: string) {
  const current = loadAnnouncementCandidate(savedPiccadillyCard, piccadillyCardPlan);
  const manifest = JSON.parse(readFileSync(path.join(root, 'content/routes', family, 'manifest.json'), 'utf8'));
  const hashes = Object.values(manifest.variants).map((v: any) => {
    const url = v.evidence?.['ANNOUNCEMENTS.json'];
    assert(typeof url === 'string' && url.startsWith('/content/routes/' + family + '/'), 'Announcement evidence escaped its owner');
    return JSON.parse(localRead(root, url.slice(1)).toString()).candidateSha256;
  });
  if (hashes.every(hash => hash === current.candidateSha256)) return assertSavedPiccadillyCard(root, family);
  const prior = loadAnnouncementCandidate(previousPiccadillyCard);
  assert.equal(prior.candidateSha256, current.plan.sequenceUpdate?.previousCandidateSha256, 'Changed registered announcement predecessor');
  assert(hashes.every(hash => hash === prior.candidateSha256), 'Unknown or mixed announcement candidates');
  return applyAnnouncementLayer(root, previousPiccadillyCard, {onlyFamily: family, checkOnly: true});
}
/** A user's release decision does not establish that an upstream recording licence exists. */
export function assertPiccadillyCardReview(review: any, candidateSha256: string) {
  const cleared = review.recordingReuseStatus === 'resolved';
  const explicitlyAccepted = review.recordingReuseStatus === 'unverified-user-approved' &&
    review.publicationDecision === 'publish-with-unverified-recording-reuse';
  assert(review.schemaVersion === 1 && review.candidateSha256 === candidateSha256 &&
    review.listeningStatus === 'accepted' && (cleared || explicitlyAccepted) &&
    typeof review.userEvidence === 'string' && review.userEvidence.trim() &&
    typeof review.recordingReuseEvidence === 'string' && review.recordingReuseEvidence.trim(),
    'Piccadilly card upload requires acceptance of this exact candidate and recording reuse clearance or an explicit documented user decision to publish with unverified reuse terms.');
}
/** Local candidate acceptance and recording reuse terms are separate from package integrity. */
export function assertPiccadillyCardPublication(root: string, reviewFile = path.resolve('content/piccadilly-card-review.json')) {
  for (const family of families) {
    if (!hasPiccadillyCardLayer(root, family)) continue;
    assertSavedPiccadillyCard(root, family);
    const review = JSON.parse(readFileSync(reviewFile, 'utf8'));
    const manifest = JSON.parse(readFileSync(path.join(root, 'content/routes', family, 'manifest.json'), 'utf8'));
    for (const variant of Object.values(manifest.variants) as any[]) {
      const evidence = JSON.parse(readFileSync(path.join(root, variant.evidence['ANNOUNCEMENTS.json']), 'utf8'));
      assertPiccadillyCardReview(review, evidence.candidateSha256);
    }
  }
}
