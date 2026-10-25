import type { CabState } from './cab';
/** Explicit compatibility instruments for unsupported animated source panels. */
export function createGenericCab(canvas: HTMLCanvasElement, trainName: string) {
  canvas.width = 480;
  canvas.height = 480;
  const ctx = canvas.getContext('2d')!;
  return {
    render(state: CabState) {
      ctx.clearRect(0, 0, 480, 480);
      ctx.fillStyle = '#182127';
      ctx.fillRect(20, 300, 440, 180);
      ctx.fillStyle = '#f1e7cb';
      ctx.font = '14px sans-serif';
      ctx.fillText(`${trainName} · GENERIC INSTRUMENTS`, 36, 326);
      ctx.font = '36px monospace';
      ctx.fillText(`${(state.speedMps * 3.6).toFixed(1)} km/h`, 36, 375);
      ctx.font = '17px monospace';
      ctx.fillText(`P${state.powerNotch}  ${state.emergencyBrake ? 'EMG' : `B${state.brakeNotch}`}  DOORS ${state.doorsOpen ? 'OPEN' : 'CLOSED'}`, 36, 410);
      ctx.font = '13px monospace';
      ctx.fillText(`BC ${(state.brakeCylinderPressurePa / 1000).toFixed(0)} kPa   MR ${(state.mainReservoirPressurePa / 1000).toFixed(0)} kPa`, 36, 440);
      ctx.fillStyle = '#b8b3a6';
      ctx.fillText('Animated source panel unsupported', 36, 465);
    },
    resources: () => ({ images: 0, estimatedDecodedBytes: 0 }),
  };
}
