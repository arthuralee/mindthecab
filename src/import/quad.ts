/** Recover only coplanar, four-distinct-corner bow ties with a convex envelope.
 * Preserve the original first triangle's orientation and every corner attribute.
 * Valid, concave, degenerate and noncoplanar polygons have no inferred ordering.
 */
export function crossedQuadOrder(points: readonly (readonly number[])[]): number[] | undefined {
  if (points.length !== 4 || points.some(p => p.length !== 3 || p.some(v => !Number.isFinite(v)))) return;
  const extent = Math.max(...points.flatMap(p => p.map((v, i) => Math.abs(v - points[0][i]))));
  if (!extent) return;
  const p = points.map(point => point.map((v, i) => (v - points[0][i]) / extent));
  if (p.some((a, i) => p.slice(i + 1).some(b => Math.hypot(...a.map((v, j) => v - b[j])) < 1e-8))) return;
  const a = p[1], b = p[2];
  const normal = [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const length = Math.hypot(...normal);
  if (length < 1e-10 || Math.abs(normal.reduce((s, v, i) => s + v*p[3][i], 0)) / length > 1e-7) return;
  const drop = normal.map(Math.abs).indexOf(Math.max(...normal.map(Math.abs)));
  const q = p.map(point => point.filter((_, i) => i !== drop));
  const turn = (a: number[], b: number[], c: number[]) => (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  const crosses = (a: number[], b: number[], c: number[], d: number[]) =>
    turn(a,b,c)*turn(a,b,d) < -1e-14 && turn(c,d,a)*turn(c,d,b) < -1e-14;
  const order = crosses(q[0],q[1],q[2],q[3]) ? [0,3,1,2]
    : crosses(q[1],q[2],q[3],q[0]) ? [0,1,3,2] : undefined;
  if (!order) return;
  const turns = order.map((_, i) => turn(q[order[i]],q[order[(i+1)%4]],q[order[(i+2)%4]]));
  if (turns.some(v => Math.abs(v) < 1e-10 || Math.sign(v) !== Math.sign(turn(q[0],q[1],q[2])))) return;
  return order;
}
