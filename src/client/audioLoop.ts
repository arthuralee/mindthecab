/** Nondestructive 4 ms overlap at the periodic join; original recordings remain intact.
 * End overlaps beginning, then resumes at sample N. No fade to silence or extra energy.
 */
export function crossfadeLoop(data: Float32Array, sampleRate: number): Float32Array<ArrayBuffer> {
    const overlap = Math.min(Math.round(sampleRate * .004), Math.floor(data.length / 4));
    if (overlap < 2) return new Float32Array(data);
    const result = new Float32Array(data.length - overlap);
    result.set(data.subarray(overlap, data.length - overlap));
    for (let i = 0; i < overlap; i++) {
        const x = i / (overlap - 1), weight = x*x*(3-2*x);
        result[result.length-overlap+i] = data[data.length-overlap+i]*(1-weight)+data[i]*weight;
    }
    return result;
}
