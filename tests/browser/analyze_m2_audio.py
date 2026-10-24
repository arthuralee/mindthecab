"""Developer-only objective analysis of captured browser output; not a listening claim."""
import json,subprocess,math,wave
from pathlib import Path
import numpy as np
root=Path('reference-content/evidence/m2-browser')
report=json.loads((root/'final-training/measurements.json').read_text())
recording=root/'final-training/browser-audio.webm'
def decode(path,rate=48000,channels=2,limit=None):
 cmd=['ffmpeg','-v','error','-i',str(path)]
 if limit:cmd+=['-t',str(limit)]
 raw=subprocess.check_output(cmd+['-f','f32le','-ac',str(channels),'-ar',str(rate),'-'])
 return np.frombuffer(raw,dtype=np.float32).reshape(-1,channels)
audio=decode(recording)
def stats(data,rate=48000):
 peak=float(np.max(np.abs(data)));rms=float(np.sqrt(np.mean(data**2,dtype=np.float64)))
 zero=np.all(data==0,axis=1);edges=np.diff(np.r_[False,zero,False].astype(np.int8));starts=np.flatnonzero(edges==1);ends=np.flatnonzero(edges==-1)
 return {'durationSeconds':len(data)/rate,'absolutePeak':peak,'peakDbFS':20*math.log10(peak) if peak else None,'rmsDbFS':20*math.log10(rms) if rms else None,'samplesAboveFullScale':int(np.count_nonzero(np.abs(data)>1)),'nanSamples':int(np.count_nonzero(np.isnan(data))),'infiniteSamples':int(np.count_nonzero(np.isinf(data))),'exactZeroFrames':int(np.count_nonzero(zero)),'longestExactZeroRunSeconds':float(np.max(ends-starts)/rate) if len(starts) else 0}
service=json.loads(Path('public/content/island-line/service.json').read_text());log=report['report']['audio']['playLog'];captureStart=report['report']['audio']['captureStartContextSeconds']
mono=decode(recording,16000,1).ravel()
def match(name):
 event=next(item for item in log if item['name']==name);approx=event['contextTimeSeconds']-captureStart
 asset=service['assets'].get(name) or next(a for a in service['assets'].values() if a['sourcePath'].endswith('/'+name))
 template=decode(Path('public'+asset['url']),16000,1,8).ravel();left=max(0,approx-6);right=approx+6+len(template)/16000
 signal=mono[round(left*16000):round(right*16000)];n=1<<(len(signal)+len(template)-1).bit_length();count=len(signal)-len(template)+1
 corr=np.fft.irfft(np.fft.rfft(signal,n)*np.conj(np.fft.rfft(template,n)),n)[:count]
 squares=np.r_[0,np.cumsum(signal.astype(np.float64)**2)];norm=np.sqrt(np.maximum(1e-20,squares[len(template):]-squares[:-len(template)]))*np.linalg.norm(template)
 score=corr/norm;best=int(np.argmax(score));return {'name':name,'loggedContextOffsetSeconds':approx,'matchedRecordingOnsetSeconds':left+best/16000,'waveformCorrelation':float(score[best])}
announcement=match(service['announcements'][0]['assetId']);door=match('DoorOpn.wav');close=match('DoorCls.wav')
segments=[('acceleration',close['matchedRecordingOnsetSeconds']+2.5,6),('cruising / power-coast control',announcement['matchedRecordingOnsetSeconds']+30.5,6),('braking',door['matchedRecordingOnsetSeconds']-7,6),('doors',door['matchedRecordingOnsetSeconds']-.2,6),('route announcement',announcement['matchedRecordingOnsetSeconds']+2,8)]
parts=[];cues=[];time=0
for label,start,duration in segments:
 part=audio[round(start*48000):round((start+duration)*48000)];parts.append(part);cues.append({'label':label,'excerptStartSeconds':time,'sourceStartSeconds':start,**stats(part)});time+=len(part)/48000
montage=np.concatenate(parts);out=root/'audio-review';out.mkdir(exist_ok=True)
with wave.open(str(out/'32-second-review.wav'),'wb') as wav:
 wav.setnchannels(2);wav.setsampwidth(2);wav.setframerate(48000);wav.writeframes((np.clip(montage,-1,1)*32767).astype('<i2').tobytes())
summary={'source':str(recording),'method':'Decoded captured Opus to48kHzstereo float PCM; template waveform correlation anchors source one-shots, not perceptual analysis. Exact-zero runs require both channels exactlyzero.','fullTraining':stats(audio),'mixedStress':stats(decode(root/'lifecycle/mixed-stress.webm')),'sourceMatches':[close,door,announcement],'excerptDurationSeconds':len(montage)/48000,'excerptStats':stats(montage),'cues':cues,'listening':'Pending: available tool does not support audio input. No subjective quality claim.'}
(out/'objective-audio.json').write_text(json.dumps(summary,indent=2)+'\n');Path('docs/reports/m2-audio-measurements.json').write_text(json.dumps(summary,indent=2)+'\n');print(json.dumps(summary,indent=2))
