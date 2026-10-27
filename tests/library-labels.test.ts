import {it,expect} from 'vitest';
import {isShortenedTestRoute,libraryRouteLabel,libraryVariantLabel} from '../src/client/libraryLabels';
import {itemEdition,libraryFamilies} from '../src/client/libraryGroups';
import type {LibraryItem} from '../src/content/library';
const item:LibraryItem={id:'opaque-id',title:'Authored service · exact label',sourcePath:'source/NTT/F [CI To 179 - Culver LCL].csv',availability:'supported'};

it('renders authored titles verbatim regardless of identities and source naming conventions',()=>{
 expect(libraryRouteLabel(item)).toBe(item.title);
 expect(libraryRouteLabel({...item,id:'route-remastered-anything',sourcePath:'SMEE/anything.csv'})).toBe(item.title);
 expect(libraryRouteLabel({...item,title:'A newly authored label'})).toBe('A newly authored label');
 expect(libraryRouteLabel({...item,title:'CI LCL.csv'})).toBe('CI LCL.csv');
});
it('uses explicit edition metadata without interpreting names or IDs',()=>{
 expect(libraryVariantLabel({...item,edition:'remastered'})).toBe('[Remastered] '+item.title);
 expect(libraryVariantLabel({...item,id:'looks-remastered',edition:'original'})).toBe(item.title);
 expect(libraryVariantLabel({...item,id:'looks-remastered'})).toBe(item.title);
 expect(itemEdition({...item,id:'looks-remastered'})).toBe('original');
});
it('uses authored family titles and preserves a full title when no group label is provided',()=>{
 expect(libraryFamilies([item])[0].title).toBe(item.title);
 expect(libraryFamilies([{...item,familyTitle:'Authored group'}])[0].title).toBe('Authored group');
});
it('marks shortened services only through explicit coverage metadata',()=>{
 expect(isShortenedTestRoute(item)).toBe(false);
 expect(isShortenedTestRoute({...item,id:'nyc-f'})).toBe(false);
 expect(isShortenedTestRoute({...item,presentation:{shortenedForTesting:true}})).toBe(true);
 expect(isShortenedTestRoute({...item,presentation:{shortenedForTesting:false}})).toBe(false);
});
it('never infers truncation from short services or partial artwork',()=>{
 expect(isShortenedTestRoute({...item,title:'Depot service'})).toBe(false);
 expect(isShortenedTestRoute({...item,presentation:{badge:'Partial remaster'}})).toBe(false);
});
