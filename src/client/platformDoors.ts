/** Presentation follows the existing operational doors; it never changes them. */
export function platformDoorTarget(state:{doorsOpen:boolean;positionMeters:number;speedMps:number}, stopMeters:number):number {
    return state.doorsOpen && Number.isFinite(state.positionMeters) && Number.isFinite(state.speedMps) && Number.isFinite(stopMeters) && Math.abs(state.positionMeters-stopMeters)<=5 && Math.abs(state.speedMps)<.1 ? 1 : 0;
}
export function advanceDoorFraction(fraction:number,target:number,deltaSeconds:number):number {
    const current=Number.isFinite(fraction)?Math.max(0,Math.min(1,fraction)):0;
    const destination=Number.isFinite(target)?Math.max(0,Math.min(1,target)):0;
    const step=Number.isFinite(deltaSeconds)?Math.max(0,Math.min(.05,deltaSeconds))/.9:0;
    return Math.max(0,Math.min(1,current+Math.sign(destination-current)*Math.min(Math.abs(destination-current),step)));
}
