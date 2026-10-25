"""Analyze actual browser captures and source loop joins; never a perceptual listening claim.
Usage: python3 tests/browser/m3-audio-analyze.py original.webm remastered.webm --output report.json
Requires ffmpeg. Loop audit resolves canonical original and remastered train owners and inspects the actual saved WAV files.
"""
import argparse
import array
import json
import hashlib
import math
from pathlib import Path
import subprocess
import sys
import wave


def pcm(path, channels=1):
    samples = array.array('f')
    samples.frombytes(subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', str(channels), '-ar', '48000', '-']))
    if sys.byteorder != 'little':
        samples.byteswap()
    return samples


def measure(path):
    data = pcm(path, 2)
    if not data:
        raise ValueError(f'Empty capture: {path}')
    finite = [x for x in data if math.isfinite(x)]
    peak = max(map(abs, finite), default=0)
    rms = math.sqrt(sum(x*x for x in finite) / max(1, len(finite)))
    zero_run = longest_zero_run = 0
    for x in data:
        zero_run = zero_run + 1 if x == 0 else 0
        longest_zero_run = max(longest_zero_run, zero_run)
    window_rms = [math.sqrt(sum(x*x for x in data[start:start+9600])/len(data[start:start+9600])) for start in range(0,len(data),9600)]
    return {'longestExactZeroRunSeconds':longest_zero_run/96000,
            'minimum100msRmsDbFS':20*math.log10(min(window_rms)) if min(window_rms)>0 else None,
            'windows100msBelowMinus70dB':sum(x<10**(-70/20) for x in window_rms),
            'file': str(path), 'durationSeconds': len(data)/96000, 'peak': peak,
            'rmsDbFS': 20*math.log10(rms) if rms else None,
            'samplesAtOrAboveFullScale': sum(abs(x) >= 1 for x in finite),
            'nonfiniteSamples': len(data)-len(finite)}


def loop_joins():
    owner = json.loads(Path('public/content/trains/a246/manifest.json').read_text())
    assets = owner['variants']['a246']['assets']
    service = {'assets': assets}
    prepared_owner = json.loads(Path('public/content/trains/a246-remastered/manifest.json').read_text())
    prepared_assets = prepared_owner['variants']['a246-remastered']['assets']
    result = []
    for asset in service['assets'].values():
        name = asset['sourcePath'].replace('\\', '/').split('/')[-1]
        if not (name.lower().startswith(('motor', 'run')) or name.lower() == 'loop.wav'):
            continue
        data = pcm(Path('public') / asset['url'].lstrip('/'))
        if len(data) < 2:
            continue
        # Resampling/mono audit is a screening metric, not the exact playback-rate seam.
        jump = abs(data[0]-data[-1])
        derivative_rms = math.sqrt(sum((b-a)**2 for a,b in zip(data,data[1:]))/(len(data)-1))
        overlap = min(round(48000*.004), len(data)//4)
        processed = array.array('f', data[overlap:len(data)-overlap])
        for i in range(overlap):
            x=i/(overlap-1); weight=x*x*(3-2*x)
            processed.append(data[len(data)-overlap+i]*(1-weight)+data[i]*weight)
        saved = prepared_assets[asset['id']]
        saved_path = Path('public') / saved['url'].lstrip('/')
        saved_data = pcm(saved_path)
        result.append({'savedOutputSha256': hashlib.sha256(saved_path.read_bytes()).hexdigest(),
                       'savedEndpointJump': abs(saved_data[0]-saved_data[-1]),
                       'savedFrameCount48kMono': len(saved_data),
                       'processedEndpointJump':abs(processed[0]-processed[-1]),
                       'processedJoinToDerivativeRatio':abs(processed[0]-processed[-1])/derivative_rms if derivative_rms else None,
                       'overlapMilliseconds':overlap/48,
                       'source': name, 'endpointJump': jump, 'adjacentDifferenceRms': derivative_rms,
                       'joinToDerivativeRatio': jump/derivative_rms if derivative_rms else None})
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('original', type=Path)
    parser.add_argument('remastered', type=Path)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    cues = [('acceleration',18,7),('platform to tunnel',25,7),('coasting',40,7),('braking',94,7),('station doors',107,7),('departure',126,2)]
    args.output.parent.mkdir(parents=True, exist_ok=True)
    for name,path in [('original',args.original),('remastered',args.remastered)]:
        samples=pcm(path,2); montage=array.array('h')
        for label,start,duration in cues:
            montage.extend(round(max(-1,min(1,x))*32767) for x in samples[round(start*96000):round((start+duration)*96000)])
        if sys.byteorder!='little': montage.byteswap()
        with wave.open(str(args.output.parent/(name+'-review.wav')),'wb') as wav:
            wav.setnchannels(2);wav.setsampwidth(2);wav.setframerate(48000);wav.writeframes(montage.tobytes())
    report = {'reviewCues':[{'label':label,'sourceStartSeconds':start,'durationSeconds':duration} for label,start,duration in cues],
              'reviewEncoding':'16-bit stereo WAV excerpts; conversion clamps out-of-range original PCM, so use float capture metrics for clipping evidence.',
              'method': 'ffmpeg capture 48kHz stereo float decode and source-loop 48kHz mono screening; full-scale count is a clipping screen. Source endpoint discontinuity is a loop-risk screen, not a listening verdict.',
              'captures': [measure(args.original), measure(args.remastered)], 'sourceLoopJoins': loop_joins(),
              'listening': 'Pending human browser listening. No subjective audio-quality claim.',
              'comparisonRequirement': 'Caller must record identical tick-addressed replay/content versions and document capture alignment; duration similarity alone does not establish matching operation.'}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2)+'\n')
    print(json.dumps(report, indent=2))
