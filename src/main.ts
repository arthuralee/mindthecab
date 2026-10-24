if (new URLSearchParams(location.search).get('demo') === 'synthetic') {
  void import('./client/syntheticMain');
} else {
  void import('./client/importedMain');
}
