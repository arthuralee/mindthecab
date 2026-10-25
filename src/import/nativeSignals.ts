/** OpenBVE Track.Signal / Track.Sig create both a native head and a value-based section. */
export function nativeSignalAspects(kind:number):number[]{
 const aspects:Record<number,number[]>={1:[0,2,3],2:[0,2],'-2':[0,4],3:[0,2,4],'-3':[0,2,4],4:[0,1,2,4],'-4':[0,2,3,4],5:[0,1,2,3,4],'-5':[0,2,3,4,5],6:[0,1,2,3,4,5]};
 if(!Number.isInteger(kind)||!aspects[kind])throw Error(`Unsupported native signal aspects ${kind}`);return [...aspects[kind]];
}
