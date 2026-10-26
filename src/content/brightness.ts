/** Route-authored brightness (native 0–255 normalized to 0–1). */
export interface BrightnessEvent {positionMeters:number;value:number;sourceLine:number}
export function validateBrightnessEvents(events:readonly BrightnessEvent[]) {
 let previous=-Infinity;
 for(const event of events){if(!Number.isFinite(event.positionMeters)||event.positionMeters<0||event.positionMeters<=previous||!Number.isFinite(event.value)||event.value<0||event.value>1)throw Error('Invalid route brightness events');previous=event.positionMeters;}
}
/** Linear source-distance transitions; legacy packages without events stay unchanged. */
export function brightnessAtDistance(events:readonly BrightnessEvent[],distance:number):number {
 if(!events.length)return 1;
 if(distance<events[0].positionMeters)return 1;
 let lo=0,hi=events.length;
 while(lo+1<hi){const mid=(lo+hi)>>>1;if(events[mid].positionMeters<=distance)lo=mid;else hi=mid;}
 const a=events[lo],b=events[lo+1];if(!b)return a.value;
 return a.value+(b.value-a.value)*(distance-a.positionMeters)/(b.positionMeters-a.positionMeters);
}
