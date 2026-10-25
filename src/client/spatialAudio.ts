import type {TrackSample,Vector3} from '../core/contracts';

/** World-fixed route sounds in cab-relative WebAudio coordinates (forward is -Z). */
export function spatialSoundPose(source:TrackSample,listener:TrackSample,offset:{xMeters:number;yMeters:number},eye:Vector3,speedMps:number){
 const right=(sample:TrackSample)=>({x:Math.cos(sample.headingRadians),y:0,z:-Math.sin(sample.headingRadians)});
 const up=(sample:TrackSample)=>({x:-Math.sin(sample.headingRadians)*Math.sin(sample.pitchRadians),y:Math.cos(sample.pitchRadians),z:-Math.cos(sample.headingRadians)*Math.sin(sample.pitchRadians)});
 const sr=right(source),su=up(source),lr=right(listener),lu=up(listener),f=listener.tangent;
 const delta={x:source.position.x+sr.x*offset.xMeters+su.x*offset.yMeters-listener.position.x-lr.x*eye.x-lu.x*eye.y-f.x*eye.z,y:source.position.y+su.y*offset.yMeters-listener.position.y-lu.y*eye.y-f.y*eye.z,z:source.position.z+sr.z*offset.xMeters+su.z*offset.yMeters-listener.position.z-lr.z*eye.x-lu.z*eye.y-f.z*eye.z};
 const dot=(a:Vector3,b:Vector3)=>a.x*b.x+a.y*b.y+a.z*b.z,distanceMeters=Math.hypot(delta.x,delta.y,delta.z);
 const radialVelocity=distanceMeters>1e-6?speedMps*dot(f,delta)/distanceMeters:0;
 return {x:dot(delta,lr),y:dot(delta,lu),z:-dot(delta,f),distanceMeters,playbackRate:Math.max(.05,Math.min(4,(343+radialVelocity)/343))};
}
