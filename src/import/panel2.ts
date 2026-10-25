import type { CabSubject, CabPrimitive, CabImage } from '../content/cab';
import { parsePanelCfg, type ImportedPanel } from './train';

const number = (value: string | undefined, fallback = 0) => {
  const result = value === undefined ? fallback : Number(value);
  if (!Number.isFinite(result)) throw new Error(`Panel2: expected finite number, got ${value}`);
  return result;
};
const pair = (value: string | undefined, fallback: [number, number] = [0, 0]): [number, number] => {
  if (!value) return fallback;
  const parts = value.split(',');
  return [number(parts[0]), number(parts[1])];
};
const color = (value = '#0000FF'): [number, number, number] => {
  if (!/^#[a-f0-9]{6}$/i.test(value)) throw new Error(`Panel2: unsupported color ${value}`);
  return [1, 3, 5].map(index => parseInt(value.slice(index, index + 2), 16)) as [number, number, number];
};
function subject(value: string): CabSubject | undefined {
  const speed = /^(mph|kmph)(?:d(\d+))?$/.exec(value);
  if (speed) return { kind: 'speed', unit: speed[1] === 'mph' ? 'mph' : 'km/h', ...(speed[2] ? { digit: Number(speed[2]) } : {}) };
  if (value === 'power' || value === 'brake') return { kind: value };
  if (value === 'rev') return { kind: 'reverser' };
  const pressures = { bc: 'brake-cylinder', mr: 'main-reservoir', sap: 'straight-air-pipe', bp: 'brake-pipe' } as const;
  if (value in pressures) return { kind: 'pressure', circuit: pressures[value as keyof typeof pressures] };
  if (value === 'door') return { kind: 'doors', state: 'closed' };
  if (value === 'doorl0' || value === 'doorr0') return { kind: 'doors', state: value === 'doorl0' ? 'left-open' : 'right-open' };
  return undefined;
}

/** Source syntax ends here: no panel expressions or plugin indices reach the renderer. */
export function parsePanel2Cfg(text: string): ImportedPanel {
  const sections = parsePanelCfg(text).elements;
  const settings = sections.find(element => element.type === 'this')?.properties;
  if (!settings?.daytimeimage) throw new Error('Panel2: [This] and DaytimeImage are required');
  const width = number(settings.resolution, 1024);
  const height = number(settings.bottom, 720) - number(settings.top);
  if (width < 100 || height <= 0) throw new Error('Panel2: invalid viewport');
  const image = (properties: Record<string, string>): CabImage => ({
    assetId: properties.daytimeimage.replaceAll('\\', '/'),
    ...(properties.nighttimeimage ? { nightAssetId: properties.nighttimeimage.replaceAll('\\', '/') } : {}),
    transparentColor: color(properties.transparentcolor),
  });
  const elements: CabPrimitive[] = [{ type: 'image', id: 'background', image: image(settings), position: [0, 0], layer: -1000 }];
  const omissions = new Map<string, number>();
  for (const [index, element] of sections.entries()) {
    if (element.type === 'this') continue;
    const p = element.properties;
    const reading = subject((p.subject ?? '').toLowerCase());
    if (!reading || p.function || !p.daytimeimage) {
      const reason = /^ats\d+$/i.test(p.subject ?? '') ? 'Native ATS plugin rain/wiper subjects' : `Unsupported ${element.type}/${p.subject ?? 'unspecified'} display`;
      omissions.set(reason, (omissions.get(reason) ?? 0) + 1);
      continue;
    }
    const base = { id: `display-${index}`, image: image(p), position: pair(p.location), layer: number(p.layer) };
    if (element.type === 'pilotlamp') elements.push({ ...base, type: 'lamp', subject: reading });
    else if (element.type === 'digitalnumber') {
      const frameHeight = number(p.interval);
      if (frameHeight <= 0) throw new Error('Panel2: positive digital strip interval required');
      elements.push({ ...base, type: 'number-strip', subject: reading, frameHeight });
    } else if (element.type === 'needle') {
      const minimum = number(p.minimum), maximum = number(p.maximum, 1000);
      if (maximum <= minimum) throw new Error('Panel2: invalid needle range');
      elements.push({
        ...base, type: 'needle', subject: reading, origin: pair(p.origin), radius: number(p.radius),
        minimum, maximum, initialRadians: number(p.initialangle, -120) * Math.PI / 180,
        finalRadians: number(p.lastangle, 120) * Math.PI / 180, color: color(p.color ?? '#FFFFFF'),
      });
    } else omissions.set(`Unsupported display ${element.type}`, 1);
  }
  const limitations = [
    ...[...omissions].map(([reason, count]) => `${reason}: ${count} elements omitted.`),
    'Source panel artwork uses a browser width-fit, bottom-aligned projection; native panel camera restriction/origin offsets are not reproduced.',
    'Daytime artwork is used; no authored night-light transition or needle damping is simulated.',
  ];
  return { schemaVersion: 1, elements: [], cab: { schemaVersion: 1, viewport: { width, height }, projection: 'width-bottom', elements: elements.sort((a, b) => a.layer - b.layer), limitations } };
}

export function panelImagePaths(panel: ImportedPanel): string[] {
  return [...new Set(panel.cab?.elements.flatMap(element => [element.image.assetId, ...(element.image.nightAssetId ? [element.image.nightAssetId] : [])]) ?? [])];
}
export function bindPanelImages(panel: ImportedPanel, resolve: (sourcePath: string) => string): ImportedPanel {
  if (!panel.cab) return panel;
  const limitations = [...panel.cab.limitations];
  const elements = panel.cab.elements.flatMap(element => {
    try {
      const assetId = resolve(element.image.assetId);
      let nightAssetId: string | undefined;
      if (element.image.nightAssetId) try { nightAssetId = resolve(element.image.nightAssetId); } catch { limitations.push(`Missing night image ${element.image.nightAssetId}; daytime artwork retained.`); }
      return [{ ...element, image: { ...element.image, assetId, nightAssetId } }];
    } catch { limitations.push(`Missing or malformed image ${element.image.assetId}; instrument omitted.`); return []; }
  });
  if (!elements.some(element => element.id === 'background')) return { schemaVersion: 1, elements: [] };
  return { ...panel, cab: { ...panel.cab, elements, limitations } };
}
