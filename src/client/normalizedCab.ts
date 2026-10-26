import { applyCabLayout } from './cabLayout';
import type { NormalizedCab, CabSubject, CabPrimitive } from '../content/cab';
import type { ImportedService } from '../content/imported';
import {contentUrl} from './contentTransport';
import type { CabState } from './cab';
import{createCabLighting,shadeCabPhoto}from'./cabLighting';

export function cabSubjectValue(subject: CabSubject, state: CabState, maxBrake = 3): number {
  switch (subject.kind) {
    case 'speed': {
      const speed = Math.abs(state.speedMps) * (subject.unit === 'mph' ? 2.2369362920544 : 3.6);
      return subject.digit === undefined ? speed : Math.floor(speed / 10 ** subject.digit) % 10;
    }
    case 'power': return state.brakeNotch > 0 || state.emergencyBrake ? 0 : state.powerNotch;
    case 'brake': return state.emergencyBrake ? maxBrake + 1 : state.brakeNotch;
    case 'reverser': return 2; // The playable service is explicitly forward-only.
    case 'pressure': return ({
      'brake-cylinder': state.brakeCylinderPressurePa,
      'main-reservoir': state.mainReservoirPressurePa,
      'straight-air-pipe': state.straightAirPipePressurePa ?? 0,
      'brake-pipe': state.brakePipePressurePa ?? 0,
    })[subject.circuit] / 1000;
    case 'doors': return subject.state === 'closed' ? Number(!state.doorsOpen)
      : Number(state.doorsOpen && (state.doorSide === undefined || state.doorSide === 'both' || state.doorSide === (subject.state === 'left-open' ? 'left' : 'right')));
  }
}

/** Render only typed display primitives; source expressions never execute here. */
export async function createNormalizedCab(canvas: HTMLCanvasElement, service: ImportedService, cab: NormalizedCab, maxBrake: number) {
  canvas.width = cab.viewport.width;
  canvas.height = cab.viewport.height;
  const layout = applyCabLayout(canvas, canvas.width, canvas.height, cab.fit);
  layout();
  const ctx = canvas.getContext('2d')!;
  const lighting=createCabLighting(service.brightnessEvents,service.scenery?.lighting);
  const raw = new Map<string, HTMLImageElement>();
  const prepared = new Map<string, HTMLCanvasElement>();
  for (const assetId of new Set(cab.elements.map(element => element.image.assetId))) {
    const asset = service.assets[assetId];
    if (!asset || asset.kind !== 'texture') throw new Error(`Cab image asset is missing: ${assetId}`);
    const image = new Image(); image.src = contentUrl(asset.url); await image.decode(); raw.set(assetId, image);
  }
  function image(element: CabPrimitive) {
    const tint = element.type === 'needle' ? element.color : undefined;
    const key = `${element.image.assetId}:${element.image.transparentColor}:${tint ?? ''}`;
    let result = prepared.get(key);
    if (result) return result;
    const source = raw.get(element.image.assetId)!;
    result = document.createElement('canvas'); result.width = source.width; result.height = source.height;
    const context = result.getContext('2d')!; context.drawImage(source, 0, 0);
    const pixels = context.getImageData(0, 0, source.width, source.height);
    const [red, green, blue] = element.image.transparentColor;
    for (let index = 0; index < pixels.data.length; index += 4) {
      if (pixels.data[index] === red && pixels.data[index + 1] === green && pixels.data[index + 2] === blue) pixels.data[index + 3] = 0;
      else if (tint) for (let channel = 0; channel < 3; channel++) pixels.data[index + channel] *= tint[channel] / 255;
    }
    context.putImageData(pixels, 0, 0); prepared.set(key, result); return result;
  }
  // Decode/key source art before entering the live render loop.
  for (const element of cab.elements) image(element);
  return {
    render(state: CabState,distanceMeters=service.scenario.startPositionMeters) {
      const brightness=lighting.update(distanceMeters);
      layout();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      if (cab.sourcePanel) ctx.translate(-cab.sourcePanel.bounds.left, -cab.sourcePanel.bounds.top);
      for (const element of cab.elements) {
        const source = image(element), [x, y] = element.position;
        ctx.save();
        // Lit lamps and digital speed remain readable; physical controls follow the cab exposure.
        const luminous=element.type==='lamp'||element.type==='number-strip'&&element.subject.kind==='speed';
        const background=element.type==='image'&&element.id==='background';
        if(!background&&!luminous&&brightness<.9999)ctx.filter=`brightness(${brightness})`;
        if (element.type === 'image') {ctx.drawImage(source, x, y);if(background)shadeCabPhoto(ctx,brightness,cab.sourcePanel?.bounds.left??0,cab.sourcePanel?.bounds.top??0,canvas.width,canvas.height);}
        else if (element.type === 'lamp') {
          if (cabSubjectValue(element.subject, state, maxBrake) === 1) ctx.drawImage(source, x, y);
        } else if (element.type === 'number-strip') {
          const frames = Math.floor(source.height / element.frameHeight);
          const frame = Math.min(frames - 1, Math.max(0, Math.floor(cabSubjectValue(element.subject, state, maxBrake))));
          if (frames > 0) ctx.drawImage(source, 0, frame * element.frameHeight, source.width, element.frameHeight, x, y, source.width, element.frameHeight);
        } else {
          const reading = cabSubjectValue(element.subject, state, maxBrake);
          const angle = element.initialRadians + (element.finalRadians - element.initialRadians) * (reading - element.minimum) / (element.maximum - element.minimum);
          const scale = element.radius === 0 || element.origin[1] === 0 ? 1 : element.radius / element.origin[1];
          ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
          ctx.drawImage(source, -element.origin[0], -element.origin[1]); ctx.restore();
        }
        ctx.restore();
      }
      ctx.restore();
    },
    resources: () => ({ images: raw.size, preparedImages: prepared.size, estimatedDecodedBytes: [...raw.values(), ...prepared.values()].reduce((sum, item) => sum + item.width * item.height * 4, 0), format: 'normalized-cab',...lighting.resources() }),
  };
}
