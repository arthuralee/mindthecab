import {it,expect,vi} from 'vitest';
vi.mock('../tools/f-remaster/surfaces',()=>({sharp:()=>{throw Error('Binding checks need no raster runtime');}}));
import {savedSurfaceBindings} from '../tools/piccadilly-remaster/route-lighting';
import {sha256} from '../tools/content/saved-inputs';
it('updates current saved bindings using exact preceding output pins',()=>{
 const bytes=Buffer.from('previous artwork'),old={sourceUrl:'/original',sourceSha256:'source',outputUrl:'/previous',outputSha256:sha256(bytes)},next={...old,outputUrl:'/new'};
 const result=savedSurfaceBindings([next],[{surfaceMappings:[old]}],()=>bytes);
 expect(result.get('/original')).toBe(next);expect(result.get('/previous')).toBe(next);
 expect(()=>savedSurfaceBindings([next],[{surfaceMappings:[old]}],()=>Buffer.from('drift'))).toThrow('Changed preceding surface output');
});
it('refuses to split a shared current image into conflicting replacements without a scoped copy',()=>{
 const bytes=Buffer.from('shared'),old=(sourceUrl:string)=>({sourceUrl,sourceSha256:'source',outputUrl:'/shared',outputSha256:sha256(bytes)});
 expect(()=>savedSurfaceBindings([{...old('/a'),outputUrl:'/new-a'},{...old('/b'),outputUrl:'/new-b'}],[{surfaceMappings:[old('/a'),old('/b')]}],()=>bytes)).toThrow('Ambiguous shared surface replacement');
});
