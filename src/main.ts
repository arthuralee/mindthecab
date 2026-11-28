import {initializeAnalytics} from './client/analytics';

void initializeAnalytics();

const params = new URLSearchParams(location.search);
if (params.has('service')) {
  void import('./client/importedMain');
} else {
  void import('./client/libraryMain');
}
