/** Join complete, context-decoded announcement WAVs without re-encoding their speech. */
import assert from 'node:assert/strict';

export function pcm16Wav(input: Uint8Array) {
  const bytes = Buffer.from(input);
  assert(bytes.length >= 44 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE', 'Expected PCM WAV');
  assert.equal(bytes.readUInt32LE(4) + 8, bytes.length, 'Truncated WAV');
  let rate = 0, channels = 0, data: Buffer | undefined;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const size = bytes.readUInt32LE(offset + 4), start = offset + 8;
    assert(start + size <= bytes.length, 'Truncated WAV chunk');
    const tag = bytes.toString('ascii', offset, offset + 4);
    if (tag === 'fmt ') {
      assert(size >= 16 && bytes.readUInt16LE(start) === 1 && bytes.readUInt16LE(start + 14) === 16, 'Expected signed 16-bit PCM');
      channels = bytes.readUInt16LE(start + 2); rate = bytes.readUInt32LE(start + 4);
      assert(channels > 0 && rate > 0 && bytes.readUInt16LE(start + 12) === channels * 2, 'Invalid PCM format');
    }
    if (tag === 'data') { assert(!data, 'Multiple WAV data chunks'); data = bytes.subarray(start, start + size); }
    offset = start + size + size % 2;
  }
  assert(data?.length && rate && channels && data.length % (channels * 2) === 0, 'Invalid PCM frames');
  return {rate, channels, data, frames: data.length / (channels * 2)};
}

export function composeAnnouncements(inputs: Uint8Array[], gapMilliseconds: number) {
  assert(inputs.length && Number.isFinite(gapMilliseconds) && gapMilliseconds >= 0 && gapMilliseconds <= 2000, 'Invalid announcement sequence');
  const clips = inputs.map(pcm16Wav), {rate, channels} = clips[0];
  for (const clip of clips) assert(clip.rate === rate && clip.channels === channels, 'Announcement PCM formats differ');
  const gap = Buffer.alloc(Math.round(rate * gapMilliseconds / 1000) * channels * 2);
  const data = Buffer.concat(clips.flatMap((clip, i) => i ? [gap, clip.data] : [clip.data]));
  const output = Buffer.alloc(44 + data.length);
  output.write('RIFF'); output.writeUInt32LE(output.length - 8, 4); output.write('WAVEfmt ', 8);
  output.writeUInt32LE(16, 16); output.writeUInt16LE(1, 20); output.writeUInt16LE(channels, 22);
  output.writeUInt32LE(rate, 24); output.writeUInt32LE(rate * channels * 2, 28);
  output.writeUInt16LE(channels * 2, 32); output.writeUInt16LE(16, 34); output.write('data', 36);
  output.writeUInt32LE(data.length, 40); data.copy(output, 44);
  return output;
}
