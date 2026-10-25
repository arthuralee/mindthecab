import {describe, expect, it} from 'vitest';
import {Matrix, Vector3, Viewport} from '@babylonjs/core';
import {parsePanel2Cfg, bindPanelImages} from '../src/import/panel2';
import {applyCabLayout, sourcePanelCamera} from '../src/client/cabLayout';

const source = '[This]\nDaytimeImage=panel.bmp\nResolution=1024\nLeft=0\nRight=1024\nTop=0\nBottom=1024\nCenter=480,275\nOrigin=480,275';
const cab = parsePanel2Cfg(source).cab!;
describe('source Panel2 optical projection', () => {
  it('retains source metadata through image binding', () => {
    const bound = bindPanelImages(parsePanel2Cfg(source), () => 'panel-asset').cab!;
    expect(bound.sourcePanel).toEqual({resolution:1024,center:[480,275],origin:[480,275],bounds:{left:0,right:1024,top:0,bottom:1024}});
    expect(bound.elements[0].image.assetId).toBe('panel-asset');
    expect(bound.limitations.join(' ')).not.toContain('origin offsets are not reproduced');
  });
  it.each([[960,720],[1280,720]])('projects level track through the same authored windshield at %sx%s', (width,height) => {
    const lens = sourcePanelCamera(cab,width,height)!;
    const scale = height/1024;
    expect(lens.centerX).toBeCloseTo((width-height)/2 + 480*scale);
    expect(lens.centerY).toBeCloseTo(275*scale);
    expect(lens.pitch).toBe(0); expect(lens.yaw).toBe(0);
    const matrix=Matrix.PerspectiveFovLH(lens.verticalFov,width/height,.08,800);
    matrix.setRowFromFloats(2,lens.offsetX,lens.offsetY,matrix.m[10],matrix.m[11]);
    const horizon=Vector3.Project(new Vector3(0,0,100),Matrix.Identity(),matrix,new Viewport(0,0,width,height));
    const rail=Vector3.Project(new Vector3(0,-2.5,30),Matrix.Identity(),matrix,new Viewport(0,0,width,height));
    expect(horizon.x).toBeCloseTo(lens.centerX,4);
    expect(horizon.y).toBeCloseTo(lens.centerY,4);
    expect(rail.y).toBeGreaterThan(horizon.y);
    // Dashboard starts well below the source windshield; the near track remains visible.
    expect(rail.y).toBeLessThan(600*scale);
  });
  it('moves lens and artwork together on resize and preserves source-relative focal scale',()=>{
    const wide=sourcePanelCamera(cab,1280,720)!;
    const tall=sourcePanelCamera(cab,800,900)!;
    expect(tall.centerY).toBeCloseTo(100+275*800/1024);
    expect(tall.focal/wide.focal).toBeCloseTo(800/720);
    expect(tall.verticalFov).not.toBe(wide.verticalFov);
  });
  it('uses bounds as a coordinate frame and retains distinct native origin angles',()=>{
    const shifted=parsePanel2Cfg(source+'\nLeft=100\nRight=900\nTop=100\nBottom=900\nOrigin=500,300').cab!;
    expect(shifted.viewport).toEqual({width:800,height:800});
    const lens=sourcePanelCamera(shifted,800,800)!;
    expect(lens.centerX).toBe(380); expect(lens.centerY).toBe(175);
    expect(lens.yaw).toBeLessThan(0); expect(lens.pitch).toBeGreaterThan(0);
  });
  it('leaves legacy cabs without metadata on their existing camera',()=>{
    const {sourcePanel:_,...legacy}=cab;
    expect(sourcePanelCamera(legacy,1280,720)).toBeUndefined();
  });
  it('rejects invalid panel bounds',()=>{
    expect(()=>parsePanel2Cfg(source+'\nLeft=1024')).toThrow('horizontal bounds');
    expect(()=>parsePanel2Cfg(source+'\nTop=1024')).toThrow('viewport');
  });
});


describe('outpainted cab canvas and optical frame agreement',()=>{
  it.each([[960,720],[1280,720]])('shares width scale and cropped image top at %sx%s', (width,height)=>{
    const wideCab = {...cab,fit:'width-bottom' as const,viewport:{width:1536,height:1152},sourcePanel:{resolution:1536,center:[768,650] as [number,number],origin:[768,650] as [number,number],bounds:{left:0,right:1536,top:0,bottom:1152}}};
    const canvas={parentElement:{clientWidth:width,clientHeight:height},style:{}} as unknown as HTMLCanvasElement;
    const layout=applyCabLayout(canvas,1536,1152,wideCab.fit);
    layout();
    const renderedWidth=parseFloat(canvas.style.width),renderedHeight=parseFloat(canvas.style.height);
    expect(renderedWidth).toBe(width);
    expect(canvas.style.bottom).toBe('0');
    const top=height-renderedHeight;
    expect(top).toBeLessThanOrEqual(0); // No upper image boundary floating in the viewport.
    const lens=sourcePanelCamera(wideCab,width,height)!;
    expect(lens.centerX).toBeCloseTo(768*renderedWidth/1536);
    expect(lens.centerY).toBeCloseTo(top+650*renderedWidth/1536);
    const matrix=Matrix.PerspectiveFovLH(lens.verticalFov,width/height,.08,800);
    matrix.setRowFromFloats(2,lens.offsetX,lens.offsetY,matrix.m[10],matrix.m[11]);
    const horizon=Vector3.Project(new Vector3(0,0,100),Matrix.Identity(),matrix,new Viewport(0,0,width,height));
    expect(horizon.y).toBeCloseTo(top+650*renderedWidth/1536,4);
    const controlsY=top+1100*renderedWidth/1536;
    expect(controlsY).toBeLessThan(height);
    expect(controlsY).toBeGreaterThan(height*.8);
  });
});
