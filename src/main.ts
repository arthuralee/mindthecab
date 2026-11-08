import {initializeAnalytics} from './client/analytics';

void initializeAnalytics();

const params = new URLSearchParams(location.search);
if (params.get('demo') === 'synthetic') {
  void import('./client/syntheticMain');
} else if (params.has('service') || params.get('demo') === 'imported' || params.has('look')) {
  void import('./client/importedMain');
} else {
  void import('./client/libraryMain');
}
