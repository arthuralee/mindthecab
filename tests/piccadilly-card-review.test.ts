import {expect, it} from 'vitest';
import {assertPiccadillyCardReview} from '../tools/content/piccadilly-card-announcements';

const review = {schemaVersion: 1, candidateSha256: 'candidate', listeningStatus: 'accepted',
  recordingReuseStatus: 'unverified-user-approved', publicationDecision: 'publish-with-unverified-recording-reuse',
  userEvidence: 'User explicitly requested publishing this candidate.', recordingReuseEvidence: 'No recording licence found; user directed release with that uncertainty.'};
it('retains unverified rights as an explicit human release decision, bound to the accepted candidate', () => {
  expect(() => assertPiccadillyCardReview(review, 'candidate')).not.toThrow();
  expect(review.recordingReuseStatus).toBe('unverified-user-approved');
  expect(() => assertPiccadillyCardReview(review, 'different')).toThrow('exact candidate');
  expect(() => assertPiccadillyCardReview({...review, listeningStatus: 'pending'}, 'candidate')).toThrow();
  expect(() => assertPiccadillyCardReview({...review, publicationDecision: undefined}, 'candidate')).toThrow();
  expect(() => assertPiccadillyCardReview({...review, userEvidence: ''}, 'candidate')).toThrow();
  expect(() => assertPiccadillyCardReview({...review, recordingReuseEvidence: ''}, 'candidate')).toThrow();
});
it('also permits independently resolved reuse while rejecting an unresolved review without a release decision', () => {
  expect(() => assertPiccadillyCardReview({...review, recordingReuseStatus: 'resolved', publicationDecision: undefined}, 'candidate')).not.toThrow();
  expect(() => assertPiccadillyCardReview({...review, recordingReuseStatus: 'unresolved'}, 'candidate')).toThrow();
});
