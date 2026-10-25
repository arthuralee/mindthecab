import { describe, expect, it } from 'vitest';
import { mergeBulkCatalog } from '../tools/bulk/catalog';
import { resolveLibraryLaunch, type ContentLibrary, type LibraryItem } from '../src/content/library';
const item = (id: string, availability: LibraryItem['availability'], sourcePath = id): LibraryItem => ({ id, title: id, availability, sourcePath });
const base: ContentLibrary = { schemaVersion: 1, defaultLaunchId: 'demo', routes: [item('demo-route', 'supported')], trains: [item('demo-train', 'supported'), item('old-disabled', 'unsupported', 'Trains/Source')], launches: [{ id: 'demo', title: 'Demo', routeId: 'demo-route', trainId: 'demo-train', manifestUrl: '/content/demo/manifest.json', description: '' }] };
const bulk = { routes: [item('route-full', 'experimental')], trains: [item('train-source', 'experimental', 'Trains/Source')], launches: [{ id: 'bulk-full-source', title: 'Full source', routeId: 'route-full', trainId: 'train-source', manifestUrl: '/content/library/bulk/full/manifest.json', description: 'Experimental full route' }] };
describe('experimental library publication', () => {
  it('adds an audited batch while preserving other installed bulk services and revokes only its own blocked routes',()=>{
    const installed=mergeBulkCatalog(base,bulk),added={routes:[item('piccadilly','experimental')],trains:[item('lt1973','experimental')],launches:[{...bulk.launches[0],id:'bulk-piccadilly',routeId:'piccadilly',trainId:'lt1973'}]};
    const merged=mergeBulkCatalog(installed,added,true);expect(merged.launches.map(l=>l.id)).toEqual(['demo','bulk-full-source','bulk-piccadilly']);expect(merged.routes).toContainEqual(bulk.routes[0]);
    const blocked=mergeBulkCatalog(merged,{...added,routes:[{...added.routes[0],availability:'unsupported',reason:'Missing stock'}],launches:[]},true);
    expect(blocked.launches.map(l=>l.id)).toEqual(['demo','bulk-full-source']);expect(blocked.trains.find(t=>t.id==='train-source')).toEqual(bulk.trains[0]);
  });
  it('replaces unsupported folder placeholders with concrete source variants', () => {
    const old={...base,routes:[...base.routes,{id:'folder-placeholder',title:'Full Island',availability:'unsupported' as const,sourcePath:'Routes/Island'}]};
    const merged=mergeBulkCatalog(old,{...bulk,routes:[{...bulk.routes[0],sourcePath:'Routes/Island/Route/full.rw'}]});
    expect(merged.routes.some(route=>route.id==='folder-placeholder')).toBe(false);
    expect(merged.routes.some(route=>route.id==='demo-route')).toBe(true);
  });
  it('refuses advertising combinations with blocked items', () => {
    expect(() => mergeBulkCatalog(base, { ...bulk, routes: [{ ...bulk.routes[0], availability: 'unsupported', reason: 'Signal semantics require a decision.' }] })).toThrow('Signal semantics require a decision.');
  });
  it('merges idempotently, preserves demos and removes obsolete disabled source entries', () => {
    const merged = mergeBulkCatalog(base, bulk);
    expect(mergeBulkCatalog(merged, bulk)).toEqual(merged);
    expect(merged.defaultLaunchId).toBe('demo');
    expect(merged.routes.map(route => route.id)).toEqual(['demo-route', 'route-full']);
    expect(resolveLibraryLaunch(merged, 'demo').id).toBe('demo');
    expect(resolveLibraryLaunch(merged, 'bulk-full-source').trainId).toBe('train-source');
  });
  it('removes outdated bulk combinations and validates experimental manifests', () => {
    const merged = mergeBulkCatalog(mergeBulkCatalog(base, bulk), { routes: [], trains: [], launches: [] });
    expect(merged.launches.map(launch => launch.id)).toEqual(['demo']);
    expect(merged.trains.map(train => train.id)).toEqual(['demo-train']);
    expect(() => mergeBulkCatalog(base, { ...bulk, launches: [{ ...bulk.launches[0], manifestUrl: 'https://example.com/manifest.json' }] })).toThrow('Invalid library manifest URL');
  });
});
