/** Authored acoustic interpretation of the approved 390–870 m study; not a measured impulse response. */
export function audioEnvironmentAt(distanceM: number, remastered: boolean) {
    const smooth = (a: number, b: number) => {
        const x = Math.max(0, Math.min(1, (distanceM - a) / (b - a)));
        return x * x * (3 - 2 * x);
    };
    const coverage = remastered ? smooth(390, 410) * (1 - smooth(850, 870)) : 0;
    const tunnel = smooth(505, 535);
    return {
        distanceM, coverage, tunnel,
        reflectionGain: coverage * (.045 + .085 * tunnel),
        motorGain: 1 - coverage * .08,
        runningGain: 1 - coverage * (.18 - .08 * tunnel),
    };
}
