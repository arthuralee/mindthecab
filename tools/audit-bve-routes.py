"""Read-only static RW/B3D/CSV candidate audit; not a BVE loader or compatibility claim."""
from pathlib import Path
import re,json,posixpath,argparse
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('library',type=Path)
parser.add_argument('--output',type=Path,required=True)
args=parser.parse_args()
root=args.library
if not root.is_dir():parser.error('Source library must be an existing directory')
if args.output.exists():parser.error('Keep saved reports; choose a new output path')
files=[p for p in root.rglob('*') if p.is_file()]
index={str(p).casefold():p for p in files}
def text(p):
 b=p.read_bytes()
 for enc in ('utf-8-sig','cp950'):
  try:return b.decode(enc)
  except UnicodeDecodeError:pass
 return b.decode('cp950',errors='replace')
def clean(s):return s.strip().strip('"').replace('\\','/')
def resolve(base,ref):
 target=posixpath.normpath(str(base/clean(ref)))
 return index.get(target.casefold())
def macros(s):
 for m in re.finditer(r'@(\w+)\(',s):
  i=m.end();start=i;depth=1
  while i<len(s) and depth:
   if s[i]=='(':depth+=1
   elif s[i]==')':depth-=1
   i+=1
  if depth==0:yield m.group(1).lower(),s[start:i-1]
def audit(p):
 s=text(p);section='';refs=[];stations=[];stops=[];features={};chainage=0;train=None;commands=[]
 route_component=next((i for i,x in enumerate(p.parts) if x.lower()=='route'),None)
 library=Path(*p.parts[:route_component]) if route_component is not None else p.parent
 objectroot=next((x for x in library.iterdir() if x.name.casefold()=='object'),library/'Object')
 soundroot=next((x for x in library.iterdir() if x.name.casefold()=='sound'),library/'Sound')
 for lineno,line in enumerate(s.splitlines(),1):
  line=line.split(';')[0].strip()
  if not line:continue
  if line.startswith('['):section=line.lower();continue
  if section=='[train]' and re.match(r'file\s*=',line,re.I):train=line.split('=',1)[1].strip()
  if section=='[object]' and '=' in line:
   val=line.split('=',1)[1].strip();refs.append(('definition',str(objectroot),val,lineno))
  if section!='[railway]':continue
  num=re.match(r'^(-?\d+(?:\.\d+)?)\s*',line)
  if num:chainage=float(num.group(1))
  for command,args in macros(line):
   features[command]=features.get(command,0)+1;commands.append({'distance':chainage,'command':command,'args':args,'line':lineno})
   if command in ('station','sta'):stations.append({'distance':chainage,'args':args,'line':lineno})
   if command=='stop':stops.append({'distance':chainage,'args':args,'line':lineno})
   if command in ('announce','marker'):
    refs.append((command,str(soundroot if command=='announce' else objectroot),args.split(',')[0],lineno))
   if command=='station':
    fields=args.split(',')
    if len(fields)>5 and fields[5].strip():refs.append(('stationSound',str(soundroot),fields[5],lineno))
 unique={ (kind,base,clean(ref)):(kind,base,ref,line) for kind,base,ref,line in refs }
 direct=[];todo=[]
 for kind,base,ref,line in unique.values():
  found=resolve(Path(base),ref);direct.append({'kind':kind,'reference':ref,'line':line,'resolved':str(found) if found else None})
  if found and found.suffix.lower() in ('.b3d','.csv','.animated'):todo.append(found)
 visited=set();textures=[];objectcommands={}
 while todo:
  obj=todo.pop()
  if obj in visited:continue
  visited.add(obj)
  for lineno,line in enumerate(text(obj).splitlines(),1):
   line=line.split(';')[0].strip()
   if not line or line.startswith('['):continue
   op=re.split(r'[\s,=]',line)[0].lower();objectcommands[op]=objectcommands.get(op,0)+1
   m=re.match(r'^(?:LoadTexture\s*,|Load\s+)(.*)$',line,re.I)
   if m:
    for ref in m.group(1).split(','):
     if not ref.strip():continue
     found=resolve(obj.parent,ref);textures.append({'object':str(obj),'line':lineno,'reference':ref.strip(),'resolved':str(found) if found else None})
 textureUses=len(textures)
 uniqueTextures={}
 for entry in textures:
  key=(entry['object'],entry['reference'].casefold())
  if key not in uniqueTextures:uniqueTextures[key]={**entry,'uses':0}
  uniqueTextures[key]['uses']+=1
 return {'path':str(p),'train':train,'lastChainage':chainage,'stations':stations,'stops':stops,'features':features,'directReferences':direct,'objectClosureCount':len(visited),'textureLoadUses':textureUses,'textureReferences':list(uniqueTextures.values()),'objectCommands':objectcommands,'commands':commands}
def is_route_entry(p):
 # Recognize legacy route semantics rather than a particular package folder name.
 # Some addons put their route directly in the package root, while Object may
 # contain old route examples that are not installation entrypoints.
 if p.suffix.lower() != '.rw':return False
 parts=[part.casefold() for part in p.relative_to(root).parts[:-1]]
 if 'object' in parts:return False
 if not any(part in ('routes','addons','route') for part in parts):return False
 source=text(p)
 return bool(re.search(r'^\s*\[railway\]\s*$',source,re.M|re.I) and re.search(r'^\s*\[train\]\s*$',source,re.M|re.I))
routes=[p for p in files if is_route_entry(p)]
results=[audit(p) for p in sorted(routes)]
out=args.output;out.parent.mkdir(parents=True,exist_ok=True);out.write_text(json.dumps(results,ensure_ascii=False,indent=2).replace(str(root)+'/', '')+'\n')
for r in results:
 missing=[x['reference'] for x in r['directReferences'] if not x['resolved']];tex=[x for x in r['textureReferences'] if not x['resolved']]
 print(Path(r['path']).name,'stations',len(r['stations']),'direct',len(r['directReferences']),'missing',len(missing),'objects',r['objectClosureCount'],'textureUses',r['textureLoadUses'],'missingTextureUses',len(tex));print('MISSING',missing);print('TEXTURES',sorted(set(x['reference'] for x in tex)))
