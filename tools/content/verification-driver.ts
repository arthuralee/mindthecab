/** Conservative offline driving review. Issues ordinary controls without changing simulation state. */
import type {ServiceCommand,ServiceConfiguration,ServiceState} from '../../src/core/service';
import type {ImportedTrain} from '../../src/import/train';
import {serviceDrivingCommands} from '../../src/core/serviceReplay';
export function verificationDrivingCommands(state:Readonly<ServiceState>,train:ImportedTrain,configuration:ServiceConfiguration):ServiceCommand[]{
 if(!state.paused&&state.phase==='arrived'&&!state.doorsOpen&&state.dwellSeconds===0)return[{type:'toggleDoors'}];
 if(state.phase!=='driving'||state.paused||state.emergencyBrake)return serviceDrivingCommands(state,train,configuration);
 const stop=state.nextStop;if(!stop)return[];
 const sourceRed=state.routeSignals?.filter(signal=>signal.aspect==='stop'&&signal.positionMeters>=state.positionMeters).sort((a,b)=>a.positionMeters-b.positionMeters)[0];
 const definition=sourceRed?configuration.routeSignals?.find(signal=>signal.id===sourceRed.id):undefined;
 const ownStationExit=definition?.departureStopId===stop.id;
 const trainingRed=configuration.trainingSignal&&state.signalAspect==='stop'&&state.positionMeters<configuration.trainingSignal.positionMeters;
 const target=Math.min(stop.positionMeters,sourceRed&&!ownStationExit?sourceRed.positionMeters-20:Infinity,trainingRed?configuration.trainingSignal!.positionMeters-20:Infinity),remaining=target-state.positionMeters;
 let cap=Math.min(10,state.speedLimitMps-.5);
 for(const limit of configuration.speedLimits??[])if(limit.positionMeters>state.positionMeters)cap=Math.min(cap,Math.sqrt(Math.max(0,(limit.speedMps-.5)**2+2*.1*Math.max(0,limit.positionMeters-state.positionMeters-20))));
 let desired=Math.min(Math.max(0,cap),Math.sqrt(Math.max(0,2*.1*(remaining-3))));
 if(remaining<30)desired=Math.min(desired,1);if(remaining<10)desired=Math.min(desired,.35);
 let power=0,brake=0;
 if(remaining<=3||state.speedMps>desired+.08)brake=train.definition.maxBrakeNotch;
 else if(state.speedMps<desired-.12)power=remaining<30?1:Math.min(3,train.definition.maxPowerNotch);
 return [
  ...(state.brakeNotch!==brake?[{type:'setBrake',notch:brake} as ServiceCommand]:[]),
  ...(state.powerNotch!==power?[{type:'setPower',notch:power} as ServiceCommand]:[]),
 ];
}
