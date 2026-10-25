import {describe,it,expect} from 'vitest';
import {shouldSoftenTexture} from '../tools/remaster/imageTreatment';
describe('shared small-image softening policy',()=>{
    it('selects small photo and station-wall imagery without station-by-station mappings',()=>{
        for(const name of ['adv_001.bmp','People20.bmp','shw_001.bmp','cen_001.bmp','wac_001.bmp','xyz_101.bmp'])expect(shouldSoftenTexture(`route/texture/${name}`,192,96)).toBe(true);
    });
    it('protects operational art, screen-door masks, cab images and large images',()=>{
        for(const name of ['psd_001.bmp','signal_001.bmp','pids_001.bmp','board_001.bmp','marker_001.bmp','cab.png','rail_001.bmp'])expect(shouldSoftenTexture(name,128,128)).toBe(false);
        expect(shouldSoftenTexture('adv_001.bmp',1024,512)).toBe(false);
        expect(shouldSoftenTexture('People.bmp',NaN,64)).toBe(false);
    });
});
