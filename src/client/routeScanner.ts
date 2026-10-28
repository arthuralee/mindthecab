import './routeScanner.css';
import {RouteScan,routeScanUrl} from './routeScan';
import {displayName} from './displayNames';
import {mountGameFrame} from './gameFrame';
interface ScannerOptions {
 host:HTMLElement;title:string;startMeters:number;endMeters:number;
 stops:readonly {id:string;name:string;positionMeters:number}[];
 setCab(visible:boolean):void;capture():Promise<void>;retry():void;profile?():Promise<unknown>;
}
/** Internal transport layered over the ordinary route renderer, entered explicitly via URL. */
export function mountRouteScanner(options:ScannerOptions){
 const params=new URLSearchParams(location.search),at=params.has('at')?Number(params.get('at')):options.startMeters;
 const scan=new RouteScan(options.startMeters,options.endMeters,at),host=options.host;
 const rates=[25,100,250,500];const rate=Number(params.get('rate'));if(rates.includes(rate))scan.metersPerSecond=rate;
 scan.direction=params.get('direction')==='-1'?-1:1;
 let cabVisible=params.get('cab')==='1',hudVisible=params.get('hud')==='1',lastPaint=0,noticeUntil=0;
 host.classList.add('route-review');mountGameFrame(host);
 const header=document.createElement('header');header.className='route-scanner-heading';
 const identity=document.createElement('div');identity.innerHTML='<span class="scanner-eyebrow">INTERNAL / ROUTE SCANNER</span><strong></strong>';
 identity.querySelector('strong')!.textContent=displayName(options.title);
 const links=document.createElement('nav');links.setAttribute('aria-label','Leave route scanner');
 const play=document.createElement('a');play.textContent='Play service ↗';const playUrl=new URL(location.href);for(const key of ['inspect','at','rate','direction','cab','hud'])playUrl.searchParams.delete(key);play.href=playUrl.href;
 const library=document.createElement('a');library.href='/';library.textContent='Library';links.append(play,library);header.append(identity,links);
 const panel=document.createElement('section');panel.className='route-scanner';panel.setAttribute('aria-label','Route scanner');
 panel.innerHTML=`<div class="scanner-summary"><div><span class="scanner-eyebrow">CAMERA CHAINAGE</span><output class="scanner-distance"></output><span class="scanner-unit">m</span></div><div class="scanner-location"></div><span class="scanner-status" role="status">Loading scenery…</span></div>
 <div class="scanner-timeline"><input class="scanner-scrubber" type="range" aria-label="Route position" step="1"><div class="scanner-stops"></div></div>
 <div class="scanner-transport"><button data-scan="play" class="scanner-primary">Scan route</button><button data-scan="reverse" aria-label="Reverse scan direction" title="Reverse scan direction">→</button><button data-scan="back" aria-label="Back 25 metres">−25 m</button><button data-scan="forward" aria-label="Forward 25 metres">+25 m</button>
 <label>GO TO m<input class="scanner-number" type="number" step="1" aria-label="Go to distance"></label><label>SCAN SPEED<select class="scanner-rate" aria-label="Scan speed"><option value="25">25 m/s</option><option value="100">100 m/s</option><option value="250">250 m/s</option><option value="500">500 m/s</option></select></label>
 <button data-scan="previous" aria-label="Previous station">‹</button><label class="scanner-station-label">STATION<select class="scanner-station" aria-label="Jump to station"><option value="">Select station…</option></select></label><button data-scan="next" aria-label="Next station">›</button>
 <button data-scan="cab" aria-pressed="false">Cab</button><button data-scan="hud" aria-pressed="false">HUD</button><button data-scan="capture">Save frame</button><button data-scan="link">Copy view link</button><button data-scan="retry" hidden>Retry scenery</button></div>
 <div class="scanner-foot"><span>SPACE scan / pause &nbsp; · &nbsp; ← → 25 m &nbsp; · &nbsp; SHIFT + ← → station</span><span>VISUAL INSPECTION · SIMULATION PAUSED · AUDIO OFF</span></div><input class="scanner-copy" aria-label="View link" readonly hidden>`;
 const find=<T extends HTMLElement=HTMLElement>(selector:string)=>panel.querySelector<T>(selector)!;
 const scrubber=find<HTMLInputElement>('.scanner-scrubber'),number=find<HTMLInputElement>('.scanner-number'),station=find<HTMLSelectElement>('.scanner-station'),rateSelect=find<HTMLSelectElement>('.scanner-rate');
 for(const input of [scrubber,number]){input.min=String(scan.startMeters);input.max=String(scan.endMeters);}
 for(const stop of options.stops.filter(s=>s.positionMeters>=scan.startMeters&&s.positionMeters<=scan.endMeters)){
  const name=displayName(stop.name),option=new Option(`${name} · ${stop.positionMeters.toFixed(0)} m`,String(stop.positionMeters));station.add(option);
  const mark=document.createElement('button');mark.className='scanner-stop';mark.style.left=`${100*(stop.positionMeters-scan.startMeters)/(scan.endMeters-scan.startMeters)}%`;mark.title=`${name} · ${stop.positionMeters} m`;mark.setAttribute('aria-label',`Inspect ${name}`);mark.addEventListener('click',()=>seek(stop.positionMeters));find('.scanner-stops').append(mark);
 }
 host.append(header,panel);
 if(options.profile){
  const button=document.createElement('button');button.textContent='Measure performance';
  const output=document.createElement('pre');output.className='scanner-performance';output.hidden=true;output.setAttribute('aria-label','Performance sample');
  find('.scanner-transport').append(button);panel.append(output);
  button.addEventListener('click',async()=>{button.disabled=true;button.textContent='Measuring…';output.hidden=true;
   try{output.textContent=JSON.stringify(await options.profile!(),null,2);output.hidden=false;}
   catch(error){output.textContent=String(error);output.hidden=false;}
   finally{button.disabled=false;button.textContent='Measure performance';}
  });
 }
 const message=(text:string,temporary=false)=>{if(temporary)noticeUntil=performance.now()+2500;find('.scanner-status').textContent=text;};
 const syncView=()=>{options.setCab(cabVisible);host.classList.toggle('scanner-show-hud',hudVisible);find('[data-scan="cab"]').setAttribute('aria-pressed',String(cabVisible));find('[data-scan="hud"]').setAttribute('aria-pressed',String(hudVisible));};syncView();
 const seek=(distance:number)=>{scan.seek(distance);paint();};
 function paint(){
  find('output').textContent=scan.positionMeters.toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1});scrubber.value=String(scan.positionMeters);scrubber.style.setProperty('--scan-progress',`${100*(scan.positionMeters-scan.startMeters)/(scan.endMeters-scan.startMeters)}%`);
  if(document.activeElement!==number)number.value=scan.positionMeters.toFixed(1);
  rateSelect.value=String(scan.metersPerSecond);find('[data-scan="play"]').textContent=scan.playing?'Pause scan':'Scan route';find('[data-scan="reverse"]').textContent=scan.direction===1?'→':'←';
  const previous=[...options.stops].reverse().find(s=>s.positionMeters<=scan.positionMeters),next=options.stops.find(s=>s.positionMeters>scan.positionMeters);
  find('.scanner-location').textContent=[previous?.name,next?.name].filter(Boolean).map(name=>displayName(name!)).join(' → ');
 }
 scrubber.addEventListener('input',()=>seek(Number(scrubber.value)));number.addEventListener('change',()=>{if(number.value!=='')seek(Number(number.value));else paint();});
 station.addEventListener('change',()=>{if(station.value!=='')seek(Number(station.value));});rateSelect.addEventListener('change',()=>{scan.metersPerSecond=Number(rateSelect.value);});
 panel.addEventListener('click',async event=>{
  const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-scan]');if(!button)return;
  switch(button.dataset.scan){
   case 'play':scan.toggle();break;
   case 'reverse':scan.direction=scan.direction===1?-1:1;break;
   case 'back':seek(scan.positionMeters-25);break;
   case 'forward':seek(scan.positionMeters+25);break;
   case 'previous':scan.station(options.stops,-1);break;
   case 'next':scan.station(options.stops,1);break;
   case 'cab':cabVisible=!cabVisible;syncView();break;
   case 'hud':hudVisible=!hudVisible;syncView();break;
   case 'retry':options.retry();break;
   case 'capture':
    scan.playing=false;
    if(!scan.ready||scan.renderedMeters!==scan.positionMeters){message('Wait for the requested view to load before saving.');break;}
    try{await options.capture();message('Frame saved.',true);}catch(error){message(`Could not save frame: ${error}`);}break;
   case 'link':{
    scan.playing=false;const href=routeScanUrl(location.href,{...scan,cabVisible,hudVisible});
    try{await navigator.clipboard.writeText(href);message('View link copied.',true);}catch{const input=find<HTMLInputElement>('.scanner-copy');input.hidden=false;input.value=href;input.select();message('Copy the view link below.');}break;
   }
  }
  paint();
 });
 const keydown=(event:KeyboardEvent)=>{
  if(event.ctrlKey||event.altKey||event.metaKey||(event.target instanceof Element&&event.target.closest('input,select,textarea,a')))return;
  if(event.code==='Space'){if(event.target instanceof Element&&event.target.closest('button'))return;event.preventDefault();scan.toggle();}
  else if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();const direction=event.key==='ArrowRight'?1:-1;if(event.shiftKey)scan.station(options.stops,direction);else seek(scan.positionMeters+direction*25);}else return;paint();
 };
 window.addEventListener('keydown',keydown);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){scan.playing=false;paint();}});
 paint();
 return {scan,frame(seconds:number){scan.frame(seconds,!document.hidden);},update(ready:boolean,failures:readonly string[]){
  scan.rendered(ready);if(failures.length)scan.playing=false;
  const status=failures.length?'Scenery failed to load · retry required':!ready?`Loading scenery at ${scan.positionMeters.toFixed(0)} m…`:scan.playing?'Scanning · scenery ready':'Ready';
  if(!ready||failures.length||performance.now()>noticeUntil)message(status);
  find<HTMLButtonElement>('[data-scan="retry"]').hidden=!failures.length;panel.dataset.ready=String(ready);
  find<HTMLButtonElement>('[data-scan="capture"]').disabled=!ready;
  const now=performance.now();if(now-lastPaint>80||!scan.playing){paint();lastPaint=now;}
 },report(){return {positionMeters:scan.positionMeters,renderedMeters:scan.renderedMeters,ready:scan.ready,playing:scan.playing,direction:scan.direction,metersPerSecond:scan.metersPerSecond,startMeters:scan.startMeters,endMeters:scan.endMeters,cabVisible,hudVisible};}};
}
