import type { Vector3 } from '../core/contracts';
import type { LegacyMesh } from './b3d';
export interface SourceAnimatedPart {
    position: Vector3;
    states: string[];
    stateFunction?: string;
    /** Literal rotations in radians about native default X/Y/Z axes. */
    rotation?: { x: number; y: number; z: number };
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
            case 'rotatexfunction':
            case 'rotateyfunction':
            case 'rotatezfunction': {
                const value = match[2].trim();
                if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value)))
                    throw new Error(`${sourceName}:${index + 1}: unsupported dynamic rotation ${match[1]}`);
                current.rotation ??= { x: 0, y: 0, z: 0 };
                current.rotation[match[1][6].toLowerCase() as 'x' | 'y' | 'z'] = Number(value);
                break;
            }
            default: throw new Error(`${sourceName}:${index + 1}: unsupported animated property ${match[1]}`);
        }
    }
    if (!parts.length || parts.some(part => !part.states.length))
        throw new Error(`${sourceName}: animated object has no states`);
    return parts;
}
/** Bake constant native X→Y→Z rotations before object translation. Normals never translate.
 * OpenBVE uses the positive native Y axis (Vector3.Down); glTF conversion handles its coordinate reflection. */
export function transformAnimatedPart(meshes: LegacyMesh[], part: SourceAnimatedPart): void {
    const rotate = ([x, y, z]: [number, number, number]): [number, number, number] => {
        const r = part.rotation;
        if (r) {
            let c = Math.cos(r.x), s = Math.sin(r.x);
            [y, z] = [y * c - z * s, y * s + z * c];
            c = Math.cos(r.y); s = Math.sin(r.y);
            [x, z] = [x * c + z * s, -x * s + z * c];
            c = Math.cos(r.z); s = Math.sin(r.z);
            [x, y] = [x * c - y * s, x * s + y * c];
        }
        return [x, y, z];
    };
    for (const mesh of meshes) for (const vertex of mesh.vertices) {
        const p = rotate(vertex.position);
        vertex.position = [p[0] + part.position.x, p[1] + part.position.y, p[2] + part.position.z];
        if (vertex.normal) vertex.normal = rotate(vertex.normal);
    }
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

/** Finite source expression vocabulary, audited against OpenBVE FunctionScripts.
 * Native state selection uses System.Math.Round (ties to even); division by zero yields 0. */
export type AnimatedStateRule =
    | { kind: 'constant'; state: number }
    | { kind: 'section'; divisor: number }
    | { kind: 'aspect'; aspects: number[] }
    | { kind: 'approach'; distanceMeters: number; ratePerSecond: number; maximum: number }
    | { kind: 'repeat'; ratePerSecond: number; modulus: number };
export function normalizeAnimatedStateRule(part: SourceAnimatedPart): AnimatedStateRule {
    if (!part.stateFunction) return {kind:'constant',state:0};
    const expression=part.stateFunction.replace(/\s+/g,'').toLowerCase();
    let match=/^section\/([\d.]+)$/.exec(expression);
    if(match)return {kind:'section',divisor:Number(match[1])};
    match=/^if\[trackdistance>([\d.]+)\|section==0,0,min\[value\+([\d.]+)\*delta\/([\d.]+),([\d.]+)\]\]$/.exec(expression);
    if(match&&Number(match[3])>0)return {kind:'approach',distanceMeters:Number(match[1]),ratePerSecond:Number(match[2])/Number(match[3]),maximum:Number(match[4])};
    match=/^floor\[mod\[time\*([\d.]+),([\d.]+)\]\]$/.exec(expression);
    if(match&&Number(match[2])>0)return {kind:'repeat',ratePerSecond:Number(match[1]),modulus:Number(match[2])};
    throw new Error(`Unreviewed animated state expression ${part.stateFunction}`);
}
function nativeStateRound(value:number){
    const lower=Math.floor(value),fraction=value-lower;
    return fraction===.5?(lower%2===0?lower:lower+1):Math.round(value);
}
export function evaluateAnimatedStateRule(rule:AnimatedStateRule, context:{section:number; distanceMeters:number; elapsedSeconds:number; timeSeconds:number}):number {
    switch(rule.kind){
        case 'constant':return rule.state;
        case 'section':return rule.divisor===0?0:nativeStateRound(context.section/rule.divisor);
        // BVE4 sparse textures select the first available aspect >= the section aspect.
        case 'aspect':{const index=rule.aspects.findIndex(aspect=>context.section<=aspect);return index<0?rule.aspects.length-1:index;}
        case 'approach':return context.section===0||context.distanceMeters>rule.distanceMeters?0:nativeStateRound(Math.min(context.elapsedSeconds*rule.ratePerSecond,rule.maximum));
        case 'repeat':return Math.floor(((context.timeSeconds*rule.ratePerSecond)%rule.modulus+rule.modulus)%rule.modulus);
    }
}
export function compileAnimatedSignalModel(parts:readonly SourceAnimatedPart[]) {
    return parts.map(part=>({rule:normalizeAnimatedStateRule(part),stateCount:part.states.length}));
}
