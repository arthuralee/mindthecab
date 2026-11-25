import {it,expect,vi} from 'vitest';
vi.mock('../tools/f-remaster/surfaces',()=>({sharp:()=>{throw Error('Vector inspection needs no raster runtime');}}));
import {stationArtwork} from '../tools/piccadilly-remaster/stationSurfaces';
it('keeps photographic ceiling panels plain and station identity in the wall band',()=>{
 const photo=stationArtwork({recipe:'platform-wall',station:'Green Park',style:'green-park',trim:'#677ca0',base:'#eeeee8',finish:'photographic',portal:[12,100,20,40]});
 expect(photo.svg).toContain('GREEN PARK');expect(photo.svg).toContain('#677ca0');expect(photo.svg).toContain('fill="#eeeee8"');expect(photo.svg).toContain('x="96" y="200" width="160" height="80"');
 expect(photo.svg).not.toContain('fill="url(#ceiling)"');expect(photo.svg).not.toContain('stroke-opacity=".36"');
 expect(stationArtwork({recipe:'platform-wall',station:'Green Park'}).svg).toContain('fill="url(#ceiling)"');
});
it('keeps authored safety stripe positions while adding fine longitudinal tactile ribs',()=>{
 const art=stationArtwork({recipe:'platform-edge',station:'Shared',whiteEnd:.25,yellowStart:.45,yellowEnd:.5,finish:'photographic'});
 expect(art.svg).toContain('width="32"');expect(art.svg).toContain('x="57.6" width="6.399999999999999"');expect(art.svg).toContain('V512');
});
