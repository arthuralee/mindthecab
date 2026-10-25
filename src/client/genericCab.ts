import type { CabState } from './cab';
/** Explicit compatibility instruments for unsupported animated source panels. */
export function createGenericCab(canvas: HTMLCanvasElement, trainName: string) {
  const ctx = canvas.getContext('2d')!;
  const title = trainName.split(' · ')[0];
  let layoutKey = '', width = 0, height = 136, scale = 1;
  function resize() {
    const viewport = canvas.parentElement!;
    const controls = document.querySelector<HTMLElement>('.controls');
    const instruments = document.querySelector<HTMLElement>('.instruments');
    const key = `${viewport.clientWidth}:${viewport.clientHeight}:${controls?.offsetHeight}:${instruments?.offsetHeight}:${devicePixelRatio}`;
    if (key === layoutKey) return;
    layoutKey = key;
    const viewportBounds = viewport.getBoundingClientRect();
    const narrow = viewport.clientWidth < 600;
    const margin = narrow ? 10 : 28;
    width = Math.min(560, viewport.clientWidth - margin * 2);
    height = 136;
    scale = Math.min(2, Math.max(1, devicePixelRatio));
    const lowerPanelsTop = Math.min(controls?.getBoundingClientRect().top ?? viewportBounds.bottom, instruments?.getBoundingClientRect().top ?? viewportBounds.bottom) - viewportBounds.top;
    const top = Math.max(12, lowerPanelsTop - height - 12);
    Object.assign(canvas.style, { width: `${width}px`, height: `${height}px`, left: `${(viewport.clientWidth - width) / 2}px`, top: `${top}px`, bottom: 'auto', transform: 'none', aspectRatio: 'auto' });
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
  }
  return {
    render(state: CabState) {
      resize();
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#15262df5';
      ctx.fillRect(0, 0, width, height);
      ctx.strokeStyle = '#94aaa766';
      ctx.strokeRect(.5, .5, width - 1, height - 1);
      ctx.fillStyle = '#e7bb70';
      ctx.fillRect(0, 0, width, 2);
      ctx.textBaseline = 'alphabetic';
      ctx.textAlign = 'left';
      ctx.font = '12px "Trebuchet MS", sans-serif';
      ctx.fillText(title, 16, 24);
      ctx.textAlign = 'right';
      ctx.font = '9px "Trebuchet MS", sans-serif';
      ctx.fillText('GENERIC INSTRUMENTS', width - 16, 24);
      ctx.textAlign = 'left';
      const speedWidth = Math.min(172, width * .34);
      ctx.fillStyle = '#aabdc6';
      ctx.font = '9px "Trebuchet MS", sans-serif';
      ctx.fillText('SPEED', 16, 46);
      ctx.fillStyle = '#f1eee3';
      ctx.font = `${width < 400 ? 29 : 34}px Menlo, monospace`;
      ctx.fillText((state.speedMps * 3.6).toFixed(1), 16, 80);
      ctx.font = '10px "Trebuchet MS", sans-serif';
      ctx.fillStyle = '#aabdc6';
      ctx.fillText('km/h', 16, 96);
      ctx.strokeStyle = '#94aaa733';
      ctx.beginPath(); ctx.moveTo(speedWidth, 38); ctx.lineTo(speedWidth, 98); ctx.stroke();
      const controlsWidth = width - speedWidth - 30;
      const entries = [['POWER', `P${state.powerNotch}`], ['BRAKE', state.emergencyBrake ? 'EMG' : `B${state.brakeNotch}`], ['DOORS', state.doorsOpen ? 'OPEN' : 'CLOSED']];
      entries.forEach(([label, value], index) => {
        const x = speedWidth + 14 + index * controlsWidth / 3;
        ctx.font = '9px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#aabdc6'; ctx.fillText(label, x, 51);
        ctx.font = `${width < 400 ? 12 : 17}px Menlo, monospace`; ctx.fillStyle = '#e7bb70'; ctx.fillText(value, x, 78);
      });
      ctx.beginPath(); ctx.moveTo(16, 104); ctx.lineTo(width - 16, 104); ctx.stroke();
      ctx.font = '11px Menlo, monospace'; ctx.fillStyle = '#c8d4d5';
      ctx.fillText(`BC ${(state.brakeCylinderPressurePa / 1000).toFixed(0)} kPa`, 16, 120);
      ctx.fillText(`MR ${(state.mainReservoirPressurePa / 1000).toFixed(0)} kPa`, width / 2, 120);
      ctx.font = '8px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#93a7a9';
      ctx.fillText('Animated source panel unsupported', 16, 132);
    },
    resources: () => ({ images: 0, estimatedDecodedBytes: 0, widthCssPixels: width, heightCssPixels: height, backingWidth: canvas.width, backingHeight: canvas.height }),
  };
}
