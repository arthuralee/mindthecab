import { mkdir, readFile, rename, rm, writeFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
/** Publish only complete versions. Existing immutable versions must match byte for byte. */
export async function publishImmutable(root:string,buildId:string,files:Map<string,Uint8Array>,manifestJson:string) {
 const directory=join(root,buildId), versionFiles=new Map(files);versionFiles.set('manifest.json',new TextEncoder().encode(manifestJson));
 let exists=false;try{await stat(directory);exists=true}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
 if(exists){
  for(const [name,bytes] of versionFiles){let existing:Buffer;try{existing=await readFile(join(directory,name));}catch{throw Error(`Immutable version ${buildId} is incomplete: ${name}`)}if(!existing.equals(Buffer.from(bytes)))throw Error(`Refusing to overwrite immutable version ${buildId}: ${name} differs`);}
 } else {
  const staging=join(root,`.${buildId}.staging-${process.pid}`);await mkdir(staging,{recursive:true});
  try{for(const [name,bytes] of versionFiles){const destination=join(staging,name);await mkdir(dirname(destination),{recursive:true});await writeFile(destination,bytes);}await rename(staging,directory);}finally{await rm(staging,{recursive:true,force:true});}
 }
 const temporary=join(root,`.manifest-${process.pid}.json`);await writeFile(temporary,manifestJson);await rename(temporary,join(root,'manifest.json'));
}
