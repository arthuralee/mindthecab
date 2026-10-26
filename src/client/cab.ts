import { applyCabLayout } from './cabLayout';
import { createNormalizedCab } from './normalizedCab';
import type { ImportedPanel } from '../import/train';
import type { ImportedService } from '../content/imported';
import {contentUrl} from './contentTransport';
import{createCabLighting,shadeCabPhoto}from'./cabLighting';
export interface CabState {
    speedMps: number;
    doorsOpen: boolean;
    brakeCylinderPressurePa: number;
    mainReservoirPressurePa: number;
    powerNotch: number;
    brakeNotch: number;
    emergencyBrake: boolean;
    straightAirPipePressurePa?: number;
    brakePipePressurePa?: number;
    doorSide?: "left" | "right" | "both" | "none";
}
export function needleAngle(value: number, maximum: number, angleDegrees: number): number { return (angleDegrees * Math.PI / 180) + Math.PI + 2 * (Math.PI - angleDegrees * Math.PI / 180) * value / maximum; }
export function indicatorFrame(s: Pick<CabState, 'powerNotch' | 'brakeNotch' | 'emergencyBrake'>, maxPower = 3, maxBrake = 3): number { return s.emergencyBrake ? maxPower + 1 + maxBrake : s.brakeNotch > 0 ? maxPower + s.brakeNotch : maxPower - s.powerNotch; }
export async function createCab(canvas: HTMLCanvasElement, service: ImportedService, panel: ImportedPanel, assetSourcePrefix = '', maxBrake = 3, maxPower = 3) {
    if (panel.cab) return createNormalizedCab(canvas, service, panel.cab, maxBrake);
    canvas.width = 480;
    canvas.height = 480;
    const layout = applyCabLayout(canvas, canvas.width, canvas.height);
    layout();
    const ctx = canvas.getContext('2d')!;
    const lighting=createCabLighting(service.brightnessEvents,service.scenery?.lighting);
    const images = new Map<string, HTMLImageElement>();
    const boundIds=panel.imageBindings?new Set(Object.values(panel.imageBindings)):undefined;
    const cabAssets = Object.values(service.assets).filter(a => (!boundIds||boundIds.has(a.id))&&a.kind === 'texture' && a.sourcePath.replaceAll('\\', '/').toLowerCase().startsWith(assetSourcePrefix.replaceAll('\\', '/').toLowerCase()));
    await Promise.all(cabAssets.map(async (asset) => { const image = new Image(); image.src = contentUrl(asset.url); await image.decode(); images.set(asset.sourcePath.replaceAll('\\', '/').split('/').at(-1)!.replace(/\.[^.]+$/, '').toLowerCase(), image); }));
    const image = (name: string | undefined) => {if(!name)return undefined;const bound=panel.imageBindings?.[name.toLowerCase().replaceAll('\\','/')];if(bound){const asset=service.assets[bound];return asset?images.get(asset.sourcePath.replaceAll('\\','/').split('/').at(-1)!.replace(/\.[^.]+$/, '').toLowerCase()):undefined;}return images.get(name.toLowerCase().replace(/\.[^.]+$/, ''));};
    function centerImage(name: string | undefined, x: number, y: number) {
        const img = image(name);
        if (img)
            ctx.drawImage(img, x - img.width / 2, y - img.height / 2);
    }
    function needle(x: number, y: number, radius: number, value: number, maximum: number, angle: number, color: string) { const a = needleAngle(value, maximum, angle); ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - Math.sin(a) * 3, y + Math.cos(a) * 3); ctx.lineTo(x + Math.sin(a) * radius, y - Math.cos(a) * radius); ctx.stroke(); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill(); }
    return { render(state: CabState,distanceMeters=service.scenario.startPositionMeters) {
            const brightness=lighting.update(distanceMeters);
            layout();
            ctx.clearRect(0, 0, 480, 480);
            const background = image(panel.elements.find(element=>element.type==='panel')?.properties.background??'panel');
            if (background)
                ctx.drawImage(background, 0, 0);
            shadeCabPhoto(ctx,brightness,0,0,480,480);
            ctx.save();if(brightness<.9999)ctx.filter=`brightness(${brightness})`;
            for (const element of panel.elements) {
                const p = element.properties;
                const [x, y] = (p.center ?? p.corner ?? '0,0').split(',').map(Number);
                if (element.type === 'speedometer') {
                    centerImage(p.background, x, y);
                    needle(x, y, Number(p.radius), state.speedMps * 3.6, Number(p.maximum), Number(p.angle ?? 60), `rgb(${p.needle ?? '255,255,255'})`);
                    centerImage(p.cover, x, y);
                }
                if (element.type === 'pressuremeter') {
                    centerImage(p.background, x, y);
                    const subject = p.lowerhand ?? p.upperhand ?? '';
                    const value = subject.startsWith('BC') ? state.brakeCylinderPressurePa : state.mainReservoirPressurePa;
                    needle(x, y, Number(p.radius), value / 1000, Number(p.maximum), Number(p.angle ?? 45), '#c5c5c5');
                    centerImage(p.cover, x, y);
                }
                // Preserve original Panel.cfg state order: TurnOn=closed, TurnOff=open.
                if (element.type === 'pilotlamp') {
                    ctx.save();ctx.filter='none';
                    const img = image(state.doorsOpen ? p.turnoff : p.turnon);
                    if (img)
                        ctx.drawImage(img, x, y);
                    ctx.restore();
                }
                if (element.type === 'brakeindicator') {
                    const img = image(p.image);
                    const width = Number(p.width);
                    if (img)
                        ctx.drawImage(img, Math.min(img.width / width - 1, indicatorFrame(state,maxPower,maxBrake)) * width, 0, width, img.height, x, y, width, img.height);
                }
            }
            ctx.restore();
        }, resources: () => ({ images: images.size, estimatedDecodedBytes: [...images.values()].reduce((sum, img) => sum + img.width * img.height * 4, 0),...lighting.resources() }) };
}
