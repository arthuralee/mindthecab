import type { CabState } from './cab';

/** A pressure strip accompanies the shared HUD when source animation is unsupported. */
export function createGenericCab(canvas: HTMLCanvasElement, trainName: string) {
  const ctx = canvas.getContext('2d')!;
  canvas.setAttribute('aria-label', `${trainName} generic cab: live brake cylinder and main reservoir pressures`);
  let layoutKey = '';
  let width = 0;
  const height = 32;
  let scale = 1;

  function resize() {
    const viewport = canvas.parentElement!;
    const driving = document.querySelector<HTMLElement>('.player-driving');
    const key = `${viewport.clientWidth}:${viewport.clientHeight}:${driving?.offsetHeight}:${devicePixelRatio}`;
    if (key === layoutKey) return;
    layoutKey = key;
    const margin = viewport.clientWidth < 760 ? 10 : 16;
    width = Math.max(1, Math.min(370, viewport.clientWidth - margin * 2));
    scale = Math.min(2, Math.max(1, devicePixelRatio));
    const viewportBounds = viewport.getBoundingClientRect();
    const lowerEdge = driving?.getBoundingClientRect().top ?? viewportBounds.bottom - 100;
    const top = Math.max(12, lowerEdge - viewportBounds.top - height - 8);
    Object.assign(canvas.style, {
      width: `${width}px`, height: `${height}px`, left: `${margin}px`,
      top: `${top}px`, bottom: 'auto', transform: 'none', aspectRatio: 'auto',
    });
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
  }

  return {
    render(state: CabState) {
      resize();
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#111a24d9';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#c6ed66';
      ctx.fillRect(0, 0, 2, height);
      ctx.textBaseline = 'middle';
      ctx.font = '10px "Bahnschrift", "DIN Condensed", "Arial Narrow", sans-serif';
      ctx.fillText('GENERIC CAB', 12, height / 2);
      ctx.fillStyle = '#e9f0f4';
      ctx.font = '11px "Bahnschrift", "Arial Narrow", sans-serif';
      ctx.fillText(`BC  ${(state.brakeCylinderPressurePa / 1000).toFixed(0)} kPa`, width * .34, height / 2);
      ctx.fillText(`MR  ${(state.mainReservoirPressurePa / 1000).toFixed(0)} kPa`, width * .68, height / 2);
    },
    resources: () => ({
      images: 0, estimatedDecodedBytes: 0,
      widthCssPixels: width, heightCssPixels: height,
      backingWidth: canvas.width, backingHeight: canvas.height,
    }),
  };
}
