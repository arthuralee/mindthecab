/** Canonical sound roles from sound.cfg. Values are source paths until packaging resolves assets. */
export function parseSoundCfg(text: string, onRecovery?: (message: string) => void): Record<string, string> {
  const sounds: Record<string, string> = {};
  let section = '';
  const aliases: Record<string, string> = {
    'brake/bc release high': 'airHigh', 'brake/bc release': 'air', 'brake/bc release full': 'airZero',
    'brake/emergency': 'emergency', 'horn/primary': 'horn0', 'horn/secondary': 'horn1', 'horn/music': 'horn2',
    'door/open left': 'doorOpen', 'door/open right': 'doorOpen',
    'door/close left': 'doorClose', 'door/close right': 'doorClose',
    'pilot lamp/on': 'departure', 'others/noise': 'loop', 'switch/0': 'point',
    'compressor/attack': 'compressorStart', 'compressor/loop': 'compressorLoop', 'compressor/release': 'compressorEnd',
  };
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = raw.split(';')[0].trim();
    if (!line) continue;
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) { section = header[1].toLowerCase(); continue; }
    const equal = line.indexOf('=');
    if (equal < 0) continue;
    const key = line.slice(0, equal).trim().toLowerCase();
    const path = line.slice(equal + 1).trim().replaceAll('\\', '/');
    if (!path || path.startsWith('/') || path.split('/').includes('..')) { const message=`Sound.cfg: unsafe source path ${path}`; if (!onRecovery) throw new Error(message); onRecovery(message); continue; }
    const role = /^(run|motor)$/.test(section) && /^\d+$/.test(key) ? `${section}${key}` : aliases[`${section}/${key}`];
    if (role) sounds[role] = path;
  }
  return sounds;
}
