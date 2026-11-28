import {Engine} from '@babylonjs/core';

/** Keep authored world coordinates while submitting camera-relative GPU data. */
export function createRouteEngine(canvas:HTMLCanvasElement){
 return new Engine(canvas,true,{preserveDrawingBuffer:true,disableWebGL2Support:false,useLargeWorldRendering:true});
}
