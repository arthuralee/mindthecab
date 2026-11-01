import {describe,it,expect} from 'vitest';
import {tokenizeCsvRoute} from '../src/import/csvRoute';
import {decodeLegacy} from '../src/import/text';

describe('source encodings and parenthesized CSV expressions',()=>{
 it('decodes BOM-marked UTF-16 in either byte order without replacing source characters',()=>{
  const text='With Track\n0,.sta 香港;12.00;12.01\n';
  const le=Buffer.concat([Buffer.from([255,254]),Buffer.from(text,'utf16le')]);
  const be=Buffer.from(le);be.swap16();
  expect(decodeLegacy(le)).toEqual({text,encoding:'utf-16le'});
  expect(decodeLegacy(be)).toEqual({text,encoding:'utf-16be'});
  expect(()=>decodeLegacy(Buffer.from([255,254,0]))).toThrow();
  expect(()=>decodeLegacy(Buffer.from([239,187,191,255]))).toThrow();
 });
 it('normalizes wrappers while retaining declaration indices, nested names, values and source lines',()=>{
  const tokens=tokenizeCsvRoute(`Train.Folder (c-train)
With Structure
Structure.Rail (2) (rail(group)\\track.csv)
.Pole(0;2).Load(pole.csv)
Signal(3).Load(signal.animated)
With Track
25,Track.Sta (Central (west);12.00;12.01;0;-1;0;;arrival.wav;15;50;departure.wav),.Stop(0)
50,.Announce(sound(group)\\next.wav)
`);
  expect(tokens.metadata[0]).toMatchObject({section:'train',name:'folder',value:'c-train',line:1});
  expect(tokens.declarations).toEqual([
   {section:'object',name:'rail',index:2,value:'rail(group)\\track.csv',line:3},
   {section:'object',name:'pole:0',index:2,value:'pole.csv',line:4},
  ]);
  expect(tokens.signals[3]).toEqual({path:'signal.animated',line:5});
  expect(tokens.operations[0]).toMatchObject({name:'sta',distanceMeters:25,line:7,args:['Central (west)','12.00','12.01','0','-1','0','','arrival.wav','15','50','departure.wav']});
  expect(tokens.operations[1]).toMatchObject({name:'stop',args:['0'],distanceMeters:25});
  expect(tokens.operations[2]).toMatchObject({name:'announce',args:['sound(group)\\next.wav'],line:8});
 });
 it('splits expressions before character expansion and retains commas inside argument wrappers',()=>{
  const parsed=tokenizeCsvRoute('Route.Comment One$Chr(44) Two$Chr(10)Three\nWith Track\n25,.Sta(First, second;12.00;12.01),.Stop(0)');
  expect(parsed.metadata[0].value).toBe('One, Two\nThree');
  expect(parsed.operations[0].args[0]).toBe('First, second');
  expect(parsed.operations[1].name).toBe('stop');
  expect(tokenizeCsvRoute('Route.Comment $Chr(128646)').metadata[0].value).toBe('🚆');
 });
 it('retains damaged descriptive metadata literally and accepts native comma-separated pole indices',()=>{
  const parsed=tokenizeCsvRoute('Route.Comment (Old description $Chr)\nWith Structure\n.Pole(0,2) pole.csv\nWith Track\n25,.Stop 0');
  expect(parsed.metadata[0].value).toBe('Old description $Chr');
  expect(parsed.declarations[0]).toMatchObject({name:'pole:0',index:2,value:'pole.csv'});
  expect(parsed.operations[0]).toMatchObject({name:'stop',distanceMeters:25});
 });
 it('keeps unknown macros and malformed argument wrappers as failures rather than inventing operations',()=>{
  expect(()=>tokenizeCsvRoute('$Include(test.csv)')).toThrow('unsupported macro');
  expect(()=>tokenizeCsvRoute('With Track\n25,.Stop($Rnd(0;2))')).toThrow('unsupported macro');
  expect(()=>tokenizeCsvRoute('With Track\n25,.Sta(Unclosed;12.00,.Stop 0')).toThrow('unbalanced');
  expect(()=>tokenizeCsvRoute('With Track\n25,.Stop(0)garbage')).toThrow('trailing data');
 });
 it('retains native semicolon chainage annotations and reports malformed optional declarations without joining lines',()=>{
  const parsed=tokenizeCsvRoute('With Structure\n.pole(0\n0) broken.csv\nWith Track\n25;;stop note,.Stop 0');
  expect(parsed.declarations).toEqual([]);expect(parsed.diagnostics.map(d=>d.code)).toEqual(['SOURCE_OPTIONAL_DECLARATION_OMITTED','SOURCE_OPTIONAL_DECLARATION_OMITTED']);
  expect(parsed.operations[0]).toMatchObject({name:'stop',distanceMeters:25,line:5});
  expect(()=>tokenizeCsvRoute('With Structure\nTrack.Sta(unclosed')).toThrow('unbalanced');
 });
});
