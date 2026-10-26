import{expect,it}from'vitest';import{brightnessAtDistance,validateBrightnessEvents}from'../src/content/brightness';import{sourceBrightnessEvents}from'../src/import/brightness';import{createCabLighting}from'../src/client/cabLighting';import{importCsvRoute}from'../src/import/csvRoute';
import{mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync}from'node:fs';import{tmpdir}from'node:os';import path from'node:path';import{createHash}from'node:crypto';import{repairSavedCabBrightness}from'../tools/content/repair-brightness';
const commands=[{name:'brightness',args:['255'],distanceMeters:0,line:1},{name:'brightness',args:['255'],distanceMeters:100,line:2},{name:'brightness',args:['0'],distanceMeters:110,line:3},{name:'brightness',args:['0'],distanceMeters:200,line:4},{name:'brightness',args:['255'],distanceMeters:210,line:5}];
it('preserves authored brightness chainage, repeated plateau points, reset order and extent',()=>{
 const events=sourceBrightnessEvents([...commands,{...commands[1],args:['128'],line:9},{...commands[0],distanceMeters:250}],210);expect(events.map(e=>[e.positionMeters,e.value])).toEqual([[0,1],[100,128/255],[110,0],[200,0],[210,1]]);expect(events[1].sourceLine).toBe(9);
 expect(()=>sourceBrightnessEvents([{...commands[0],args:['NaN']}],300)).toThrow('invalid brightness');expect(()=>sourceBrightnessEvents([{...commands[0],args:['256']}],300)).toThrow();
});
it('interpolates entry/exit without losing equal-value plateau points, supports backwards seeks and old packages',()=>{
 const events=sourceBrightnessEvents(commands,210);expect([0,100,105,110,150,200,205,210,105].map(d=>brightnessAtDistance(events,d))).toEqual([1,1,.5,0,0,0,.5,1,.5]);expect(brightnessAtDistance([],999)).toBe(1);expect(brightnessAtDistance(events.slice(1),50)).toBe(1);
 expect(()=>validateBrightnessEvents([{positionMeters:0,value:NaN,sourceLine:1}])).toThrow();expect(()=>validateBrightnessEvents([events[0],events[0]])).toThrow();
});
it('keeps a readability floor, fades fast local transitions, snaps at startup/seeks and returns to daylight',()=>{
 const lighting=createCabLighting(sourceBrightnessEvents(commands,210));expect(lighting.update(0,0)).toBe(1);const fading=lighting.update(110,16);expect(fading).toBe(.35); // large seek initializes exposure immediately
 const smooth=createCabLighting(sourceBrightnessEvents(commands,210));expect(smooth.update(100,0)).toBe(1);expect(smooth.update(110,16)).toBeGreaterThan(.35);expect(smooth.update(110,300)).toBeLessThan(1);
 expect(smooth.update(210,316)).toBe(1);expect(createCabLighting().update(999,0)).toBe(1);
});
it('imports CSV brightness into shared service data instead of leaving an ignored-lighting diagnostic',()=>{
 const route=importCsvRoute('With Track\n0,.Brightness 255,.Sta Start;0;0.0030;0;-1;1;ats;;30;50\n25,.Stop 0\n75,.Brightness 0\n100,.Sta End;0.0100;0.0130;0;-1;1;ats;;30;50\n125,.Stop 0',{sourceFile:'fixture.csv',sourceSha256:'fixture',encoding:'utf8',endMeters:150});
 expect(route.brightnessEvents?.map(e=>e.value)).toEqual([1,0]);expect(route.report.supportedCommands).toContain('brightness');expect(route.report.diagnostics.some(d=>/brightness.*approximation/.test(d.message))).toBe(false);
});
it('uses existing route ambient ranges only when native brightness cues are absent',()=>{
 const values={ambient:.1,pointIntensity:0,pointColor:[1,1,1]as[number,number,number],lateralMeters:0};const environment={default:values,zones:[{...values,id:'station',name:'Station',startMeters:0,endMeters:100,ambient:.5}]};
 const lighting=createCabLighting([],environment);expect(lighting.update(0,0)).toBe(1);expect(lighting.update(200,16)).toBe(.35);expect(lighting.resources().brightnessSource).toBe('route-ambient');
 const native=createCabLighting([{positionMeters:0,value:.8,sourceLine:1}],environment);expect(native.update(200,0)).toBe(.8);expect(native.resources().brightnessSource).toBe('route-brightness');
});
it('refreshes only saved presentation metadata, pins it, is idempotent and rejects changed source identities',()=>{
 const root=mkdtempSync(path.join(tmpdir(),'cab-brightness-')),converted=path.join(root,'converted'),prefix='/content/routes/fixture/',serviceUrl=prefix+'variants/route-fixture/service.json';
 const sha=(b:Uint8Array|string)=>createHash('sha256').update(b).digest('hex'),hash=sha('source');
 const put=(url:string,v:unknown)=>{const b=Buffer.from(JSON.stringify(v,null,2)+'\n');mkdirSync(path.dirname(path.join(root,url)),{recursive:true});writeFileSync(path.join(root,url),b);return{url,bytes:b.length,sha256:sha(b)};};
 try{
  const service={route:{id:'route-fixture'},scenario:{trainId:'unchanged'},geometry:[{startMeters:0,lengthMeters:250}],serviceStops:[{id:'stop',positionMeters:25}],announcements:[{assetId:'kept'}],report:{sourceSha256:hash,diagnostics:[{code:'SOURCE_PRESENTATION_APPROXIMATION',message:'brightness 0 retained as source evidence'}],supportedCommands:[],overrides:[]}};
  put('/content/catalog.json',{routes:[{manifestUrl:prefix+'manifest.json'}]});const pin=put(serviceUrl,service);put(prefix+'manifest.json',{variants:{'route-fixture':{id:'route-fixture',serviceUrl}},files:[pin]});
  mkdirSync(path.join(converted,'routes/route-fixture'),{recursive:true});const irFile=path.join(converted,'routes/route-fixture/source-ir.json');writeFileSync(irFile,JSON.stringify({sourceSha256:hash,sourceFile:'fixture.csv',operations:commands}));
  expect(repairSavedCabBrightness(root,converted)).toEqual([{routeId:'route-fixture',events:5}]);const updated=JSON.parse(readFileSync(path.join(root,serviceUrl),'utf8'));expect(updated.serviceStops).toEqual(service.serviceStops);expect(updated.geometry).toEqual(service.geometry);expect(updated.announcements).toEqual(service.announcements);expect(updated.scenario).toEqual(service.scenario);expect(updated.report.diagnostics).toEqual([]);
  const before=readFileSync(path.join(root,prefix+'manifest.json'));expect(repairSavedCabBrightness(root,converted)).toEqual([]);expect(readFileSync(path.join(root,prefix+'manifest.json'))).toEqual(before);
  const owner=JSON.parse(before.toString()),bytes=readFileSync(path.join(root,serviceUrl));expect(owner.files[0].sha256).toBe(sha(bytes));
  writeFileSync(irFile,JSON.stringify({sourceSha256:sha('changed'),operations:commands}));expect(()=>repairSavedCabBrightness(root,converted)).toThrow('Changed brightness source identity');
 }finally{rmSync(root,{recursive:true,force:true});}
});
