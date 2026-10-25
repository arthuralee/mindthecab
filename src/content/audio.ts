/** Authored environmental mix keyframes in route coordinates, independent of train/cab edition. */
export interface AudioEnvironment {
  reflection: { delaySeconds: number; lowpassHz: number };
  keyframes: { positionMeters: number; reflectionGain: number; motorGain: number; runningGain: number }[];
}

export function validateAudioEnvironment(environment:AudioEnvironment) {
  const reflection=environment?.reflection;
  if(!reflection||![reflection.delaySeconds,reflection.lowpassHz].every(Number.isFinite)||reflection.delaySeconds<=0||reflection.delaySeconds>1||reflection.lowpassHz<=0||!Array.isArray(environment.keyframes)||!environment.keyframes.length)throw Error('Invalid saved route acoustics');
  for(const [i,frame]of environment.keyframes.entries())if(![frame.positionMeters,frame.reflectionGain,frame.motorGain,frame.runningGain].every(Number.isFinite)||[frame.reflectionGain,frame.motorGain,frame.runningGain].some(value=>value<0||value>2)||(i>0&&frame.positionMeters<=environment.keyframes[i-1].positionMeters))throw Error('Invalid saved route acoustic range');
}
