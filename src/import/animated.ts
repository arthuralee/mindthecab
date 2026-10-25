import type { Vector3 } from '../core/contracts';
export interface SourceAnimatedPart {
    position: Vector3;
    states: string[];
    stateFunction?: string;
    sourceLine: number;
}
/** Source-only reader. Expressions are compiled by the package adapter, never evaluated in the browser. */
export function parseAnimatedParts(text: string, sourceName: string): SourceAnimatedPart[] {
    const parts: SourceAnimatedPart[] = [];
    let current: SourceAnimatedPart | undefined;
    for (const [index, raw] of text.replace(/^\uFEFF/, '').split(/\r?\n/).entries()) {
        const line = raw.replace(/;.*/, '').trim();
        if (!line)
            continue;
        if (/^\[object\]$/i.test(line)) {
            current = { position: { x: 0, y: 0, z: 0 }, states: [], sourceLine: index + 1 };
            parts.push(current);
            continue;
        }
        if (!current)
            throw new Error(`${sourceName}:${index + 1}: unsupported animated section`);
        const match = line.match(/^(\w+)\s*=\s*(.*)$/);
        if (!match)
            throw new Error(`${sourceName}:${index + 1}: invalid animated syntax`);
        switch (match[1].toLowerCase()) {
            case 'position': {
                const values = match[2].split(',').map(Number);
                if (values.length !== 3 || values.some(value => !Number.isFinite(value)))
                    throw new Error(`${sourceName}:${index + 1}: invalid object position`);
                current.position = { x: values[0], y: values[1], z: values[2] };
                break;
            }
            case 'states':
                current.states = match[2].split(',').map(value => value.trim());
                break;
            case 'statefunction':
                current.stateFunction = match[2];
                break;
            default: throw new Error(`${sourceName}:${index + 1}: unsupported animated property ${match[1]}`);
        }
    }
    if (!parts.length || parts.some(part => !part.states.length))
        throw new Error(`${sourceName}: animated object has no states`);
    return parts;
}
export interface AnimatedStateContext {
    visualState?: 0 | 2;
    clearAspect: number;
    timer?: {
        distanceMeters: number;
        secondsToClear: number;
    };
}
/** Compile the audited source subset once. No source expression ships to the player. */
export function compileAnimatedState(part: SourceAnimatedPart, context: AnimatedStateContext): number {
    let state = 0;
    if (part.stateFunction) {
        const expression = part.stateFunction.replace(/\s+/g, '').toLowerCase();
        const section = /^section\/(0|2|4)$/.exec(expression);
        if (section) {
            // Native OpenBVE FunctionScripts.cs MathDivide returns 0 for a zero divisor.
            // Required static DoubleR heads deliberately use section/0 to remain red.
            const divisor = Number(section[1]);
            state = divisor === 0 ? 0 : Math.floor((context.visualState === 0 ? 0 : context.clearAspect) / divisor + .5);
        }
        else {
            const timer = context.timer;
            const expected = timer ? `if[trackdistance>${timer.distanceMeters}|section==0,0,min[value+0.5*delta/1.51,2]]` : undefined;
            if (!timer || expression !== expected || Math.abs(timer.secondsToClear - 4.53) > 1e-9)
                throw new Error(`Unreviewed animated state expression ${part.stateFunction}`);
            state = context.visualState === 0 ? 0 : 2;
        }
    }
    if (state < 0 || state >= part.states.length)
        throw new Error(`Animated state ${state} outside declared states`);
    return state;
}
