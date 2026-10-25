import {expect,it} from 'vitest';
import {fitGameFrame} from '../src/client/gameFrame';
it('centers a narrow desktop panel in a 4:3 frame with a compact shared logical plane',()=>{
  const frame=fitGameFrame(627,713);
  expect(frame.width).toBe(627);expect(frame.height).toBe(470.25);
  expect(frame.top).toBe(121.375);expect(frame.left).toBe(0);
  expect(frame.logicalWidth).toBe(1024);expect(frame.logicalHeight).toBe(768);
  expect(frame.logicalWidth*frame.scale).toBe(frame.width);
});
it('caps ultrawide at16:9 and retains the entire normal landscape frame',()=>{
  expect(fitGameFrame(2560,1080)).toMatchObject({width:1920,height:1080,left:320,top:0});
  expect(fitGameFrame(1280,720)).toMatchObject({width:1280,height:720,left:0,top:0,scale:1});
  const frame=fitGameFrame(1280,800);expect(frame.width).toBe(1280);expect(frame.height).toBe(800);
});
