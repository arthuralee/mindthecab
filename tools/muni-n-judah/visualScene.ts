/** Data-guided N Judah scenery. Produces saved meshes; no application identities or logic. */
import {quad,material,lettering,type V} from '../authored/geometry';
import {terrainSampler,type CityContext,type XY} from '../authored/city-context';
import {box,bar} from '../remaster/meshPrimitives';
import type {LegacyMesh,MeshMaterial} from '../../src/import/b3d';
import {sampleImportedTrack} from '../../src/import/track';
import type {ImportedService} from '../../src/content/imported';
import type {VertexShade} from '../authored/finish-geometry';
export function buildVisualScene(context:CityContext,geometry:ImportedService['geometry'],length:number,tunnel:{startMeters:number;endMeters:number},textures:Map<string,string>,place:(name:string,meshes:LegacyMesh[],start:number,end:number,shade?:VertexShade)=>void){
 const sample=(s:number)=>sampleImportedTrack(geometry,Math.max(0,Math.min(length,s))),terrain=terrainSampler(context);
 const poses=Array.from({length:Math.ceil(length/5)+1},(_,i)=>({s:Math.min(length,i*5),p:sample(i*5)}));
 const nearest=(x:number,z:number)=>{let lo=0,hi=poses.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(poses[mid].p.position.z<z)lo=mid+1;else hi=mid;}let best=poses[lo],error=Infinity;for(let i=Math.max(0,lo-18);i<=Math.min(poses.length-1,lo+18);i++){const p=poses[i],d=(p.p.position.x-x)**2+(p.p.position.z-z)**2;if(d<error){error=d;best=p;}}return best;};
 const relative=(x:number,z:number)=>{const t=nearest(x,z),l=(x-t.p.position.x)*Math.cos(t.p.headingRadians)-(z-t.p.position.z)*Math.sin(t.p.headingRadians);return {s:t.s,l,p:t.p};};
 const point=(s:number,x:number,y:number):V=>{const p=sample(s);return [p.position.x+Math.cos(p.headingRadians)*x,p.position.y+y,p.position.z-Math.sin(p.headingRadians)*x];};
 const portal0=sample(tunnel.startMeters),portal1=sample(tunnel.endMeters),datum0=terrain(portal0.position.x,portal0.position.z)-portal0.position.y-7.1,datum1=terrain(portal1.position.x,portal1.position.z)-portal1.position.y-7.1;
 const ground=(x:number,z:number)=>{const t=relative(x,z),blend=Math.min(1,Math.max(0,(Math.abs(t.l)-13)/22));if(t.s>=tunnel.startMeters&&t.s<=tunnel.endMeters){const u=(t.s-tunnel.startMeters)/(tunnel.endMeters-tunnel.startMeters);return Math.max(t.p.position.y+7.1,terrain(x,z)-(datum0+(datum1-datum0)*u));}return t.p.position.y+.13+blend*(terrain(x,z)-terrain(t.p.position.x,t.p.position.z));};
 const m=(rgb:V,texture?:string):MeshMaterial=>({...material(...rgb),...(texture?{texture:textures.get(texture)}:{})});
 const road=m([.90,.91,.92],'asphalt'),walk=m([.95,.94,.90],'concrete'),stone=m([.88,.90,.90],'ballast'),grass=m([.90,.94,.85],'grass'),iron=m([.16,.18,.17]),rail=m([.48,.51,.52]),white=m([.82,.82,.74]),yellow=m([.72,.57,.22]),red=m([1,.72,.63],'concrete'),cream=m([1,.98,.85],'concrete'),siding=m([.90,.89,.84],'siding'),roof=m([.25,.27,.26]),dark=m([.10,.12,.12]);
 const slab=(s:number,e:number,l:number,r:number,y:number,mat:MeshMaterial,scale=4)=>{const mesh=quad([point(s,l,y),point(s,r,y),point(e,r,y),point(e,l,y)],mat);mesh.vertices.forEach((v,i)=>v.uv=[(i===0||i===3?l:r)/scale,(i<2?s:e)/scale]);return mesh;};
 const chunks=new Map<number,LegacyMesh[]>(),add=(s:number,meshes:LegacyMesh[])=>{const key=Math.floor(Math.max(0,Math.min(length-1,s))/40)*40;const group=chunks.get(key)??[];group.push(...meshes);chunks.set(key,group);};
 const transform=(meshes:LegacyMesh[],s:number,x=0,y=0,a=0)=>{const p=sample(s),h=p.headingRadians+a,o=point(s,x,y);return meshes.map(mesh=>({...mesh,vertices:mesh.vertices.map(v=>({...v,position:[o[0]+Math.cos(h)*v.position[0]+Math.sin(h)*v.position[2],o[1]+v.position[1],o[2]-Math.sin(h)*v.position[0]+Math.cos(h)*v.position[2]] as V}))}));};
 const outside=(s:number)=>s<tunnel.startMeters||s>=tunnel.endMeters;
 const inCut=(s:number)=>s>tunnel.startMeters-65&&s<tunnel.startMeters||s>=tunnel.endMeters&&s<tunnel.endMeters+62;
 const park=(s:number)=>s>155&&s<tunnel.startMeters-45;
 const junctions:number[]=[];
 for(const st of context.streets)for(let i=0;i<st.points.length-1;i++){const a=st.points[i],b=st.points[i+1],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<5)continue;for(const p of [a,b]){const t=relative(...p);if(Math.abs(t.l)<12&&Math.abs((dx*Math.cos(t.p.headingRadians)-dz*Math.sin(t.p.headingRadians))/len)>.65)junctions.push(t.s);}}
 const junction=(s:number)=>junctions.some(j=>Math.abs(j-s)<6.5);
 // Relief is sampled from the city contour network, then tied to the retained track datum.
 for(let s=0;s<length;s+=5){const e=Math.min(length,s+5),underground=!outside(s),meshes:LegacyMesh[]=[];
  if(!underground){
   const cut=inCut(s),roadL=cut?-5.85:-10.1,roadR=cut?2.65:6.8;
   meshes.push(slab(s,e,-13.3,9.9,-.22,cut?stone:road));
   if(cut)meshes.push(slab(s,e,roadL,roadR,-.025,stone,2));
   else for(let z=s;z<e;z+=1){const xs=[roadL,-9.1,-8.1,-7.1,-6.1,-4.1,0,2.6,4.8,5.8,roadR];for(let i=0;i<xs.length-1;i++)meshes.push(slab(z,Math.min(e,z+1),xs[i],xs[i+1],-.025,road));}
   if(!cut&&!junction(s)){meshes.push(slab(s,e,-13.3,-10.1,.16,walk),slab(s,e,6.8,9.9,.16,walk));for(const x of [-10.1,6.8])meshes.push(bar(point(s,x,.09),point(e,x,.09),.15,.18,walk));
    for(const x of [-1.82,-1.66])meshes.push(slab(s,e,x,x+.05,.018,yellow));
    // Fine transverse sidewalk joints, drains and a subtle curb gutter.
    for(const side of [-1,1]){const x=side<0?-11.7:8.3;meshes.push(bar(point(s,x-1.4,.164),point(s,x+1.4,.164),.012,.008,dark));meshes.push(slab(s,e,side<0?-10.35:6.55,side<0?-10.12:6.78,.001,walk));}
   }
   // Broad ground surface with real cross-slope; leave the street opening unfilled.
   for(const side of [-1,1])for(let a=0;a<10;a++){
    const x1=side<0?-13.3-a*16:9.9+a*16,x2=x1+side*16;
    const ps=[point(s,x1,0),point(s,x2,0),point(e,x2,0),point(e,x1,0)];
    const face=quad(ps.map(p=>[p[0],ground(p[0],p[2])-.18,p[2]] as V),grass);face.vertices.forEach(v=>v.uv=[v.position[0]/6,v.position[2]/6]);meshes.push(face);
   }
  }else{
   for(let x=-200;x<200;x+=10){const q=quad([point(s,x,0),point(s,x+10,0),point(e,x+10,0),point(e,x,0)].map((p,i)=>[p[0],Math.max(ground(p[0],p[2]),sample(i<2?s:e).position.y+7.1),p[2]] as V),grass);q.vertices.forEach(v=>v.uv=[v.position[0]/6,v.position[2]/6]);meshes.push(q);}
   meshes.push(slab(s,e,-5.9,2.7,-.10,stone,2));
   const center=-1.625,r=4.1,spring=1.4;
   for(let k=0;k<24;k++){const a=k*Math.PI/24,b=(k+1)*Math.PI/24,q=quad([point(s,center+Math.cos(a)*r,spring+Math.sin(a)*r),point(s,center+Math.cos(b)*r,spring+Math.sin(b)*r),point(e,center+Math.cos(b)*r,spring+Math.sin(b)*r),point(e,center+Math.cos(a)*r,spring+Math.sin(a)*r)],m([.48,.47,.43],'concrete'));q.vertices.forEach((v,i)=>v.uv=[(i===0||i===3?k:k+1)/5,(i<2?s:e)/4]);meshes.push(q);}
   for(const x of [-5.725,2.475]){const q=quad([point(s,x,-.1),point(s,x,1.4),point(e,x,1.4),point(e,x,-.1)],m([.39,.38,.34],'concrete'));q.vertices.forEach((v,i)=>v.uv=[(i<2?s:e)/3,i===0||i===3?1:0]);meshes.push(q);}
   for(const x of [-5.25,2.0]){meshes.push(slab(s,e,x-.24,x+.24,.20,walk));for(const y of [.9,1.2])meshes.push(bar(point(s,x,y),point(e,x,y),.045,.045,iron));}
   if(s%15===0){for(const x of [-5.5,2.25])meshes.push(bar(point(s,x,2.8),point(s+1.5,x,2.8),.12,.05,{...white,emissive:[.5,.42,.28]}));}
  }
  for(const offset of [0,-3.25]){
   if(underground||inCut(s))for(let z=s;z<e;z+=.64)meshes.push(bar(point(z,offset-1.1,-.015),point(z,offset+1.1,-.015),.17,.14,m([.22,.20,.17])));
   for(const x of [-.7175,.7175]){if(!underground&&!inCut(s))meshes.push(slab(s,e,offset+x-.095,offset+x+.095,.005,dark));meshes.push(bar(point(s,offset+x,.045),point(e,offset+x,.045),.045,.075,rail));}
   meshes.push(bar(point(s,offset,5.25),point(e,offset,5.25),.018,.018,iron));
  }
  if(!underground&&s%35===0){for(const x of [-9.6,7.1])meshes.push(bar(point(s,x,0),point(s,x,7.8),.10,.10,iron));meshes.push(bar(point(s,-9.6,6.8),point(s,7.1,6.8),.025,.025,iron));for(const x of [0,-3.25])meshes.push(bar(point(s,x,5.25),point(s,x,6.8),.018,.018,iron));}
  add(s,meshes);
 }
 // City street centerlines provide actual cross-street openings and their slopes.
 for(const street of context.streets)for(let i=0;i<street.points.length-1;i++){
  const a=street.points[i],b=street.points[i+1],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),mid:XY=[(a[0]+b[0])/2,(a[1]+b[1])/2],t=relative(...mid);
  if(!outside(t.s)||inCut(t.s)||Math.abs(t.l)>85||len<5||Math.abs((dx*Math.cos(t.p.headingRadians)-dz*Math.sin(t.p.headingRadians))/len)<.5)continue;
  const nx=dz/len*5.4,nz=-dx/len*5.4,steps=Math.ceil(len/2),meshes:LegacyMesh[]=[];
  const streetPoint=(u:number,side:number):V=>{const x=a[0]+dx*u+nx*side,z=a[1]+dz*u+nz*side,r=relative(x,z);return [x,Math.abs(r.l)<10.2?r.p.position.y-.035:ground(x,z)-.04,z];};
  for(let j=0;j<steps;j++){const q=quad([streetPoint(j/steps,-1),streetPoint(j/steps,1),streetPoint((j+1)/steps,1),streetPoint((j+1)/steps,-1)],road);q.vertices.forEach(v=>v.uv=[v.position[0]/4,v.position[2]/4]);meshes.push(q);}add(t.s,meshes);
 }
 // Extruded actual footprint rings, with their published median heights.
 let buildingCount=0;
 for(const building of context.buildings){
  let ring=building.ring;const center:XY=[ring.reduce((a,p)=>a+p[0],0)/ring.length,ring.reduce((a,p)=>a+p[1],0)/ring.length],t=relative(...center);
  if(Math.abs(t.l)>145||!outside(t.s)&&Math.min(Math.abs(t.s-tunnel.startMeters),Math.abs(t.s-tunnel.endMeters))>85)continue;
  // Keep structures clear of the railway despite the baseline's rounded geographic anchors.
  const near=Math.min(...ring.map(p=>Math.abs(relative(...p).l)));if(Math.abs(t.l)<10||near<1)continue;
  if(near<11){const shift=(11-near)*Math.sign(t.l),dx=Math.cos(t.p.headingRadians)*shift,dz=-Math.sin(t.p.headingRadians)*shift;ring=ring.map(p=>[p[0]+dx,p[1]+dz]);center[0]+=dx;center[1]+=dz;}
  let y=ground(...center);if(!outside(t.s))y=Math.max(y,t.p.position.y+8);const height=Math.max(4,building.height),meshes:LegacyMesh[]=[],seed=buildingCount++,tone=.83+(seed%5)*.025;
  const shop=t.s>1875&&t.s<2040&&Math.abs(t.l)<45,columns=shop?2:3,rows=shop?1:2,mat=m([tone,tone*.99,tone*.96],shop?'shops':'facades-detailed');let bestEdge=0,bestScore=-Infinity;
  const winding=Math.sign(ring.reduce((sum,p,i)=>sum+p[0]*ring[(i+1)%ring.length][1]-ring[(i+1)%ring.length][0]*p[1],0))||1;
  const along=(p:XY)=>p[0]*Math.sin(t.p.headingRadians)+p[1]*Math.cos(t.p.headingRadians),minimum=Math.min(...ring.map(along)),maximum=Math.max(...ring.map(along)),frontU=(p:XY)=>Math.max(.002,Math.min(.998,(along(p)-minimum)/Math.max(1,maximum-minimum)));
  const facing=(i:number)=>{const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),rx=t.p.position.x-(a[0]+b[0])/2,rz=t.p.position.z-(a[1]+b[1])/2;return winding*(dz*rx-dx*rz)/Math.max(.01,len*Math.hypot(rx,rz));};
  for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]),score=facing(i)*10+Math.min(10,len);if(score>bestScore){bestEdge=i;bestScore=score;}}
  for(let i=0;i<ring.length;i++){
   const a=ring[i],b=ring[(i+1)%ring.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.05)continue;
   const front=facing(i)>.15,face=quad([[a[0],y,a[1]],[b[0],y,b[1]],[b[0],y+height,b[1]],[a[0],y+height,a[1]]],front?mat:siding),tile=seed%(columns*rows),col=tile%columns,row=Math.floor(tile/columns);
   face.vertices.forEach((v,j)=>v.uv=front?[(col+frontU(j===0||j===3?a:b))/columns,(row+(j<2?.998:.002))/rows]:[(j===0||j===3?0:len/4),j<2?height/4:0]);meshes.push(face);
   if(front&&len>1.5&&Math.abs(t.l)<45)meshes.push(bar([a[0],y+height+.08,a[1]],[b[0],y+height+.08,b[1]],.23,.24,walk),bar([a[0],y+.25,a[1]],[b[0],y+.25,b[1]],.13,.30,walk));
   // Recessed-looking corner trim and periodic horizontal cornice bands retain depth in motion.
   if(front&&len>4&&Math.abs(t.l)<45)for(let floor=1;floor<Math.min(5,Math.round(height/3));floor++)meshes.push(bar([a[0],y+floor*height/Math.round(height/3),a[1]],[b[0],y+floor*height/Math.round(height/3),b[1]],.08,.075,walk));
   if(!front&&len>5&&Math.abs(t.l)<35&&height>6)for(let floor=1;floor<Math.min(4,Math.floor(height/3));floor++)for(let c=2;c<len-1;c+=3.4){const nx=winding*(b[1]-a[1])/len*.025,nz=-winding*(b[0]-a[0])/len*.025,ps=(u:number,v:number):V=>[a[0]+(b[0]-a[0])*u/len+nx,y+v,a[1]+(b[1]-a[1])*u/len+nz],window=quad([ps(c-.65,floor*3-.9),ps(c+.65,floor*3-.9),ps(c+.65,floor*3+.8),ps(c-.65,floor*3+.8)],m([.78,.79,.77],'facades-detailed'));window.vertices.forEach((v,j)=>v.uv=[((seed%3)+(j===0||j===3?.08:.26))/3,(Math.floor(seed%6/3)+(j<2?.42:.1))/2]);meshes.push(window);}
  }
  for(let i=1;i<ring.length-1;i++)meshes.push({vertices:[ring[0],ring[i],ring[i+1]].map(p=>({position:[p[0],y+height,p[1]] as V,uv:[0,0] as XY})),faces:[{indices:[0,1,2],doubleSided:true,material:roof}]});
  // Project a shallow bay on the road-facing primary facade, keeping footprint placement.
  const a=ring[bestEdge],b=ring[(bestEdge+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],w=Math.hypot(dx,dz);
  if(w>5&&w<18&&Math.abs(t.l)<45){const nx=(t.p.position.x-center[0]),nz=(t.p.position.z-center[1]),nl=Math.hypot(nx,nz),ox=nx/nl*.48,oz=nz/nl*.48;
   const base:V[]=[[a[0]+dx*.2,y+height*.26,a[1]+dz*.2],[a[0]+dx*.7,y+height*.26,a[1]+dz*.7],[a[0]+dx*.7,y+height*.91,a[1]+dz*.7],[a[0]+dx*.2,y+height*.91,a[1]+dz*.2]],ps=base.map(p=>[p[0]+ox,p[1],p[2]+oz] as V);const bay=quad(ps,mat),col=seed%columns,row=Math.floor((seed%(columns*rows))/columns);bay.vertices.forEach((v,j)=>v.uv=[(col+(j===0||j===3?.2:.7))/columns,(row+(j<2?.74:.09))/rows]);meshes.push(bay);for(const [i,j] of [[0,1],[1,2],[2,3],[3,0]])meshes.push(quad([base[i],base[j],ps[j],ps[i]],walk));}
  add(t.s,meshes);
 }
 // Photographic alpha-tested foliage, three crossed views rather than solid green blobs.
 const foliage=m([.90,.92,.85],'foliage');foliage.alphaMode='MASK';
 const treeCells=new Set<string>();let treeCount=0;
 const tree=(s:number,x:number,height:number,seed:number,y?:number)=>{const o=point(s,x,0);o[1]=y??ground(o[0],o[2]);const width=height*.72,tile=seed%2,meshes:LegacyMesh[]=[];for(let j=0;j<3;j++){const a=j*Math.PI/3+.17,nx=Math.cos(a)*width/2,nz=Math.sin(a)*width/2,q=quad([[o[0]-nx,o[1],o[2]-nz],[o[0]+nx,o[1],o[2]+nz],[o[0]+nx,o[1]+height,o[2]+nz],[o[0]-nx,o[1]+height,o[2]-nz]],foliage);q.vertices.forEach((v,i)=>v.uv=[(tile+(i===0||i===3?0:1))/2,i<2?1:0]);meshes.push(q);}add(s,meshes);treeCount++;};
 for(const t of context.trees){const p=relative(...t.position),key=t.position.map(v=>Math.floor(v/5)).join(',');if(treeCells.has(key)||Math.abs(p.l)<10.5||Math.abs(p.l)>130||!outside(p.s)&&Math.min(Math.abs(p.s-tunnel.startMeters),Math.abs(p.s-tunnel.endMeters))>80)continue;treeCells.add(key);tree(p.s,p.l,7+(Number(t.id)%7),Number(t.id));}
 for(let s=180;s<440;s+=19)for(const x of [19,39,62])tree(s,x,8+(Math.floor(s)%5),Math.floor(s+x));
 for(const s of [tunnel.startMeters+25,tunnel.endMeters-25])for(const x of [-22,-11,9,22,40])tree(s,x,10+(Math.abs(x)%5),Math.abs(x),sample(s).position.y+7);
 for(let s=tunnel.startMeters+45;s<tunnel.endMeters-25;s+=45)for(const x of [-80,-35,20,65])tree(s,x,10+(Math.floor(s+x)%5),Math.floor(s+x));
 // Park boundary, lamps and benches establish the real street/park interface.
 for(let s=175;s<440;s+=4){add(s,[bar(point(s,9.9,.55),point(s+4,9.9,.55),.04,.04,iron),bar(point(s,9.9,.04),point(s,9.9,.85),.04,.04,iron)]);}
 for(let s=35;s<length;s+=50)if(outside(s)&&!inCut(s)){const x=park(s)?9.1:8.8;add(s,[bar(point(s,x,.15),point(s,x,6.4),.10,.10,iron),...transform([box(-.35,6.3,0,.9,.13,.35,iron),box(-.35,6.22,0,.7,.03,.25,white)],s,x)]);}
 // Static vehicle silhouettes gain curved bodies, tires, wheel faces, glass and lamps.
 let vehicleCount=0;
 for(let s=75;s<length-30;s+=17)if(outside(s)&&!inCut(s)&&Math.abs(s-425)>24&&Math.abs(s-1915)>20&&s%51!==0){
  const x=-8.7,seed=Math.floor(s/17),colors:V[]=[[.44,.48,.50],[.73,.73,.69],[.17,.22,.28],[.40,.16,.12],[.24,.27,.24]],paint=m(colors[seed%colors.length]),glass=m([.12,.18,.21]),car:LegacyMesh[]=[];
  const sections=[[-2.25,.50,.72],[-1.90,.73,.91],[-.9,.88,.93],[-.55,1.42,.73],[.80,1.42,.73],[1.40,.87,.91],[2.20,.67,.80]];
  for(let i=0;i<sections.length-1;i++){const [z,y,w]=sections[i],[zz,yy,ww]=sections[i+1];car.push(quad([[-w,y,z],[w,y,z],[ww,yy,zz],[-ww,yy,zz]],i===2||i===4?glass:paint));for(const side of [-1,1])car.push(quad([[side*w,.35,z],[side*ww,.35,zz],[side*ww,yy,zz],[side*w,y,z]],paint));}
  for(const side of [-1,1]){car.push(quad([[side*.76,.91,-.78],[side*.76,1.34,-.48],[side*.76,1.34,.72],[side*.88,.91,1.25]],glass));for(const z of [-1.42,1.35]){car.push(box(side*.9,.35,z,.17,.57,.57,dark),box(side*.997,.35,z,.02,.32,.32,rail));}car.push(box(side*.62,.64,-2.24,.38,.14,.025,white),box(side*.62,.60,2.19,.34,.14,.025,m([.55,.07,.04])));}
  add(s,transform(car,s,x));vehicleCount++;
 }
 // Distinct, reference-correct terracotta and pale-stone portal facades and deep cuts.
 for(const [s,reverse] of [[tunnel.startMeters,false],[tunnel.endMeters,true]] as const){
  const center=-1.625,r=4.1,spring=1.4,mat=reverse?cream:red,local:LegacyMesh[]=[],back=reverse?-1:1;
  for(let k=0;k<32;k++){const a=k*Math.PI/32,b=(k+1)*Math.PI/32;local.push(quad([[center+Math.cos(a)*r,spring+Math.sin(a)*r,0],[center+Math.cos(b)*r,spring+Math.sin(b)*r,0],[center+Math.cos(b)*(r+.72),spring+Math.sin(b)*(r+.72),0],[center+Math.cos(a)*(r+.72),spring+Math.sin(a)*(r+.72),0]],mat));local.push(bar([center+Math.cos(a)*r,spring+Math.sin(a)*r,-.025],[center+Math.cos(a)*(r+.72),spring+Math.sin(a)*(r+.72),-.025],.018,.015,dark));}
  local.push(box(center,6.2,0,10.4,1.05,.8,mat),box(center,6.45,-.45,6.6,.68,.10,mat),...lettering(reverse?'SUNSET TUNNEL':'',[center,6.47,-.52],.26,dark));
  if(reverse)local.push(...lettering('A.D. 1926',[center,6.1,-.52],.18,dark));
  for(const x of [-5.9,2.75])for(let j=0;j<13;j++){
   const a=s-back*j*5,b=s-back*(j+1)*5,h=6.8-j*.44,h2=6.8-(j+1)*.44,wall:LegacyMesh[]=[quad([point(a,x,0),point(b,x,0),point(b,x,h2),point(a,x,h)],mat),bar(point(a,x,h),point(b,x,h2),.28,.22,mat)];
   for(const y of [.55,1.8])wall.push(bar(point(a,x,y),point(b,x,y),.12,.10,mat));if(j<8){wall.push(bar(point(a,x,h),point(a,x,h+1.3),.055,.055,iron),bar(point(a,x,h+1.3),point(b,x,h2+1.3),.045,.045,iron));for(let q=0;q<10;q++){const u=q/10,d=a+(b-a)*u,hh=h+(h2-h)*u;wall.push(bar(point(d,x,hh+.08),point(d,x,hh+1.25),.022,.022,iron));}}
   // Ground shoulders meet the outside face of the cut rather than leaving sky gaps.
   const edge=x<0?-13.3:9.9,shoulder=quad([point(a,x,h),point(a,edge,0),point(b,edge,0),point(b,x,h2)].map((p,i)=>i===1||i===2?[p[0],ground(p[0],p[2]),p[2]] as V:p),grass);shoulder.vertices.forEach(v=>v.uv=[v.position[0]/6,v.position[2]/6]);wall.push(shoulder);add((a+b)/2,wall);
  }
  add(s,transform(local,s));
 }
 const vehicleCenters=Array.from({length:Math.ceil(length/17)},(_,i)=>75+i*17).filter(s=>outside(s)&&!inCut(s)&&Math.abs(s-425)>24&&Math.abs(s-1915)>20&&s%51!==0);
 const shade:VertexShade=(p,n,mat)=>{
  if(mat.emissiveFactor)return [1,1,1];const t=relative(p[0],p[2]),y=p[1]-t.p.position.y,inside=!outside(t.s)&&Math.abs(t.l+1.625)<5.0&&y<6.7;
  if(inside){const portal=Math.max(Math.exp(-(t.s-tunnel.startMeters)/24),Math.exp(-(tunnel.endMeters-t.s)/24)),lamp=Math.exp(-((Math.min(t.s%15,15-t.s%15)/4.8)**2)),base=.45+.32*portal+.16*lamp,foot=.75+.25*Math.min(1,Math.max(0,y)/1.3);return [Math.min(1,base*foot),Math.min(1,base*foot*.96),Math.min(1,base*foot*.85)];}
  let value=.94;if(Math.abs(n[1])<.4)value*=.78+.22*Math.max(0,Math.min(1,y/2));
  if(y<.3){for(const s of vehicleCenters){const d=t.s-s;if(Math.abs(d)>3.7)continue;const q=(d/2.7)**4+((t.l+8.7)/1.2)**4;value=Math.min(value,1-.32*Math.exp(-q*1.7));}if(Math.abs(t.l)>10){const d=Math.abs(t.l)-10;value*=.83+.17*Math.min(1,d/1.2);}}
  return [value,value*.995,value*.98];
 };
 for(const [start,meshes] of chunks)place('city-'+start,meshes,Math.max(0,start-35),Math.min(length,start+95),shade);
 return {buildings:buildingCount,trees:treeCount,vehicles:vehicleCount,chunks:chunks.size,terrainMethod:'Local inverse-distance interpolation of DataSF five-foot contours, tied to retained track datum'};
}
