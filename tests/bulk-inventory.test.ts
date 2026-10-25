import {describe,it,expect} from 'vitest';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {inventory,snapshot} from '../tools/bulk/inventory';
describe('bulk inventory',()=>{it('distinguishes object CSV from routes and retains embedded route/train variants',()=>{
 const root=mkdtempSync(path.join(os.tmpdir(),'bulk-inventory-'));
 try{for(const file of ['Routes/F/Route/main.csv','Routes/F/Object/train.csv','Routes/F/Object/backup.rw','Addons/Night/night.rw','Trains/R46/train.dat','Trains/R46/Car Lengths/4 Car Set/train.dat']){mkdirSync(path.dirname(path.join(root,file)),{recursive:true});writeFileSync(path.join(root,file),'source');}
 const found=inventory(root);expect(found.routes.map(r=>r.classification).sort()).toEqual(['embedded-backup','overlay','standalone']);expect(found.trains).toHaveLength(2);expect(found.routePackages).toBe(1);expect(found.trainPackages).toBe(1);expect(snapshot(root)).toEqual(snapshot(root));expect(new Set(found.routes.map(r=>r.id)).size).toBe(3);
 }finally{rmSync(root,{recursive:true,force:true});}
});});
