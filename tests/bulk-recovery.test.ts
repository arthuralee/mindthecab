import {describe,it,expect} from 'vitest';
import {parseB3d,parseB3dRecovering} from '../src/import/b3d';
import {parsePanel2Cfg,bindPanelImages} from '../src/import/panel2';
import {acceptedRecoveryCategory,trainMatchesRoute,flangeCompatibilityMessage} from '../tools/bulk/publish';
describe('authorized optional content recovery',()=>{
 it('ignores empty CSV numeric/axis command rows without inventing faces or losing later geometry',()=>{
  const valid='CreateMeshBuilder\nAddVertex,0,0,0\nAddVertex,1,0,0\nAddVertex,0,1,0\nFace,0,1,2';
  const source=valid+'\n ,2,3,4,5\n,x,y,z,\nTranslate,2,3,4\n'+valid;
  const notes:string[]=[];const recovered=parseB3dRecovering(source,'tunnel.CSV',m=>notes.push(m));
  expect(recovered).toEqual(parseB3d(valid+'\n\n\nTranslate,2,3,4\n'+valid,'tunnel.CSV'));
  expect(recovered.flatMap(m=>m.faces)).toHaveLength(2);expect(notes).toHaveLength(2);
  expect(notes[0]).toContain('tunnel.CSV:6: empty CSV command ignored');
  expect(acceptedRecoveryCategory('OBJECT_EMPTY_COMMAND_IGNORED: '+notes[0])).toBe('scenery');
  expect(()=>parseB3d(source,'tunnel.csv')).toThrow('invalid B3D syntax');
  expect(()=>parseB3dRecovering(source,'tunnel.b3d',()=>{})).toThrow('invalid B3D syntax');
  for(const row of [',MysteryCommand,1,2',',0,0,0,CreateMeshBuilder','MysteryCommand,1,2'])expect(()=>parseB3dRecovering(valid+'\n'+row,'tunnel.csv',()=>{})).toThrow();
  expect(()=>parseB3dRecovering(source+'\nFace,0,9,2\nMysteryCommand,1','tunnel.csv',()=>{})).toThrow('tunnel.csv:15:');
 });
 it('recovers native invalid vertex defaults without dropping source rail builders or weakening other numbers',()=>{
  const source='CreateMeshBuilder\nAddVertex,.001,.05,.\nAddVertex,.001,-.1,.\nAddVertex,.1,.05,25\nAddFace,0,1,2';
  const notes:string[]=[];const mesh=parseB3dRecovering(source,'rail.csv',message=>notes.push(message))[0];
  expect(mesh.vertices.map(vertex=>vertex.position)).toEqual([[.001,.05,0],[.001,-.1,0],[.1,.05,25]]);
  expect(mesh.faces[0].indices).toEqual([0,1,2]);expect(notes).toHaveLength(2);
  expect(acceptedRecoveryCategory('OBJECT_VERTEX_DEFAULTED: '+notes[0])).toBe('scenery');
  expect(acceptedRecoveryCategory(notes[0])).toBe('scenery');
  expect(()=>parseB3d(source,'rail.csv')).toThrow('Invalid VB6');
  expect(()=>parseB3dRecovering('CreateMeshBuilder\nScale,.,1,1','rail.csv',()=>{})).toThrow('Invalid VB6');
 });
 it('retains valid object faces and vertex identities after an invalid face',()=>{
  const notes:string[]=[];const mesh=parseB3dRecovering('CreateMeshBuilder\nAddVertex,0,0,0\nAddVertex,1,0,0\nAddVertex,0,1,0\nAddFace,0,1,99\nAddFace,0,1,2','object.csv',m=>notes.push(m))[0];
  expect(mesh.vertices).toHaveLength(3);expect(mesh.faces).toHaveLength(1);expect(notes).toHaveLength(1);
 });
 it('preserves day and night source texture identities while rendering the authored day material',()=>{
  const mesh=parseB3d('CreateMeshBuilder\nAddVertex,0,0,0\nAddVertex,1,0,0\nAddVertex,0,1,0\nAddFace,0,1,2\nLoadTexture,signal.png,signal-night.png','signal.csv')[0];
  expect(mesh.faces[0].material).toMatchObject({texture:'signal.png',nightTexture:'signal-night.png'});
 });
 it('keeps good cab instruments when another image is absent and falls back if background is absent',()=>{
  const p=parsePanel2Cfg('[This]\nDaytimeImage=bg.png\nResolution=1024\nBottom=720\n[PilotLamp]\nSubject=door\nDaytimeImage=bad.png\n[PilotLamp]\nSubject=power\nDaytimeImage=good.png');
  const bound=bindPanelImages(p,s=>{if(s==='bad.png')throw Error('missing');return 'asset:'+s});expect(bound.cab?.elements).toHaveLength(2);expect(bound.cab?.limitations.join(' ')).toContain('bad.png');
  expect(bindPanelImages(p,()=>{throw Error('missing')}).cab).toBeUndefined();
 });
 it('discloses route flange indices as optional source audio approximation',()=>{const message=flangeCompatibilityMessage([{section:'train',name:'flange'}]);expect(message).toContain('1 source flange-index');expect(acceptedRecoveryCategory(message!)).toBe('audio');expect(flangeCompatibilityMessage([])).toBeUndefined();});
 it('selects native train families with deterministic configuration options',()=>{expect(trainMatchesRoute('Routes/NYC Subway F Line/Route/F.csv','train-r46-2014-8-car')).toBe(true);expect(trainMatchesRoute('Routes/NYC Subway F Line/Route/F.csv','train-island-line-a246')).toBe(false);expect(trainMatchesRoute('Routes/Island Line/route.rw','train-island-line-a246')).toBe(true);expect(trainMatchesRoute('Routes/Tsuen Wan Line/route.rw','train-kwun-tong-line-a279-a262')).toBe(true);expect(trainMatchesRoute('Routes/Tsuen Wan Line/route.rw','train-r46-2014-8-car')).toBe(false);});
 it('accepts scoped scenery/media/cab defaults while unknown operations remain decisions',()=>{
  expect(acceptedRecoveryCategory('TEXTURE_FALLBACK: geometry retained with neutral material.')).toBe('scenery');
  expect(acceptedRecoveryCategory('DECORATIVE_OBJECT_CONVERSION_FAILED: station/signal-button.animated: unsupported RefreshRate')).toBe('scenery');
  expect(acceptedRecoveryCategory('OBJECT_CONVERSION_FAILED: operating signal model has unknown state semantics')).toBeUndefined();
  expect(acceptedRecoveryCategory('UNDEFINED_OBJECT: source.csv:10: @pole references undeclared pole:0:0; OpenBVE reports source errors and emits no object.')).toBe('scenery');
  expect(acceptedRecoveryCategory('UNDEFINED_OBJECT: source.csv:10: @section references undeclared section:0')).toBeUndefined();
  expect(acceptedRecoveryCategory('Missing sound doorClose: door.wav')).toBe('audio');
  expect(acceptedRecoveryCategory('Source cab has no normalized implementation; use the runtime generic cab.')).toBe('cab-and-native-plugins');
  expect(acceptedRecoveryCategory('SOURCE_EXPRESSION_OMITTED: invalid geometry')).toBeUndefined();expect(acceptedRecoveryCategory('SOURCE_EXPRESSION_OMITTED: file:1: tokenization: Error: RW line 1: unmatched parentheses; rejected expression retained in source IR and omitted from partial normalization: @freeobj(0,76 ')).toBe('source-syntax-defects');expect(acceptedRecoveryCategory('SOURCE_EXPRESSION_OMITTED: file:1: tokenization: Error: RW line 1: unmatched parentheses; rejected expression retained in source IR and omitted from partial normalization: @curve(20')).toBeUndefined();expect(acceptedRecoveryCategory('unsupported signal')).toBeUndefined();expect(acceptedRecoveryCategory('SOURCE_CHANGE_ENDS')).toBeUndefined();expect(acceptedRecoveryCategory('SOURCE_EXPRESSION_OMITTED: file:1: tokenization: Error: CSV line 1: malformed expression .; rejected expression retained in source IR and omitted from partial normalization: .')).toBe('source-syntax-defects');expect(acceptedRecoveryCategory('SOURCE_EXPRESSION_OMITTED: file:1: tokenization: Error: RW line 1: malformed command at @@freeobj(2,131); rejected expression retained in source IR and omitted from partial normalization: @')).toBe('source-syntax-defects');
 });
});
