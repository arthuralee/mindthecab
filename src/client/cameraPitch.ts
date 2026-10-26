/** Visual pitch only: a 0.18s time constant settles about 95% in half a second. */
export function createCameraPitchDamping() {
    let pitch: number | undefined;
    return (target: number, deltaSeconds?: number): number => {
        // Inspection/reset draws are exact and discard the previous driving pose.
        if (deltaSeconds === undefined) {
            pitch = undefined;
            return target;
        }
        if (pitch === undefined) pitch = target;
        const blend = -Math.expm1(-Math.max(0, deltaSeconds) / .18);
        pitch += (target - pitch) * blend;
        return pitch;
    };
}
