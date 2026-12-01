import * as THREE from 'three';

/* Scroll-timeline helpers: everything here is a pure function of progress p (0..1). */
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const clamp01 = (x) => clamp(x, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;
export const range = (p, a, b) => clamp01((p - a) / (b - a));
export const sstep = (a, b, x) => { const t = range(x, a, b); return t * t * (3 - 2 * t); };
export const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeO = (t) => 1 - Math.pow(1 - t, 3);
export const easeI = (t) => t * t;

/* Clip segments laid out over progress. Each: { c, p0, p1, t0, t1 } (scrubbed) or { c, p0, p1, rt } (real-time loop).
   Neighbours cross-fade over xf. Returns [{ c, t, w, loop, off }] with weights summing to 1. */
export function segs(p, T, list, xf = 0.025) {
  const out = []; let sum = 0;
  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    const wIn = i === 0 ? 1 : sstep(s.p0 - xf, s.p0 + xf, p);
    const wOut = i === list.length - 1 ? 1 : 1 - sstep(s.p1 - xf, s.p1 + xf, p);
    const w = Math.min(wIn, wOut);
    if (w < 0.002) continue;
    let t;
    if (s.rt !== undefined) t = T * s.rt + (s.t0 || 0);
    else { let u = range(p, s.p0, s.p1); if (s.ease) u = s.ease(u); t = lerp(s.t0, s.t1, u); }
    out.push({ c: s.c, t, w, loop: !!s.loop || s.rt !== undefined, off: s.off || null });
    sum += w;
  }
  for (const o of out) o.w /= sum || 1;
  return out;
}

/* Camera keyframes over progress, Catmull-Rom through positions and look targets. */
function cr(p0, p1, p2, p3, t, out) {
  const t2 = t * t, t3 = t2 * t;
  for (const k of ['x', 'y', 'z']) {
    out[k] = 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
  }
  return out;
}
export class CamPath {
  constructor(keys) { this.k = keys.map(([p, a, b, f]) => ({ p, pos: new THREE.Vector3(...a), look: new THREE.Vector3(...b), fov: f })); }
  at(p, pos, look) {
    const k = this.k, n = k.length;
    if (n === 1 || p <= k[0].p) { pos.copy(k[0].pos); look.copy(k[0].look); return k[0].fov; }
    if (p >= k[n - 1].p) { pos.copy(k[n - 1].pos); look.copy(k[n - 1].look); return k[n - 1].fov; }
    let i = 0; while (i < n - 2 && p > k[i + 1].p) i++;
    const u = (p - k[i].p) / (k[i + 1].p - k[i].p);
    const a = k[Math.max(0, i - 1)], b = k[i], c = k[i + 1], d = k[Math.min(n - 1, i + 2)];
    cr(a.pos, b.pos, c.pos, d.pos, u, pos); cr(a.look, b.look, c.look, d.look, u, look);
    return lerp(b.fov, c.fov, u * u * (3 - 2 * u));
  }
}

/* Captions: [[p0, p1, html], ...] */
export function captionAt(list, p) { for (const [a, b, h] of list) if (p >= a && p < b) return h; return ''; }

/* Deterministic pseudo random */
export function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

/* Flying bills: an instanced swarm whose state is a pure function of time-since-launch,
   so it can be scrubbed backwards. mode 'burst' throws them up from an origin,
   mode 'rain' drops them from a ceiling in an endless loop. */
export class Bills {
  constructor(parent, tex, n, o = {}) {
    this.o = Object.assign({ origin: new THREE.Vector3(), spread: 1, up: 4, side: 2, g: 6.5, floor: 0, size: 1, top: 3, area: [3, 3], speed: 0.6 }, o);
    const g = new THREE.PlaneGeometry(0.34 * this.o.size, 0.146 * this.o.size);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), n);
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
    const r = rng(o.seed || 3);
    this.P = [];
    for (let i = 0; i < n; i++) {
      this.P.push({
        d: r() * (o.stagger || 0.25),
        v: new THREE.Vector3((r() - 0.5) * this.o.side, this.o.up * (0.6 + r() * 0.6), (r() - 0.5) * this.o.side),
        w: new THREE.Vector3((r() - 0.5) * 9, (r() - 0.5) * 9, (r() - 0.5) * 9),
        x: (r() - 0.5) * this.o.area[0], z: (r() - 0.5) * this.o.area[1], ph: r(), sw: 0.5 + r(),
      });
    }
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3();
    this.set(-1);
  }
  set(t, amount = 1) {
    const { origin, g, floor, top, speed } = this.o;
    const n = this.P.length, shown = Math.round(n * amount);
    for (let i = 0; i < n; i++) {
      const P = this.P[i];
      let vis = i < shown;
      if (this.o.mode === 'rain') {
        if (t < 0) vis = false;
        const h = top - floor + 0.4;
        const y = top - ((P.ph * h + t * speed * P.sw) % h);
        this.v.set(origin.x + P.x + Math.sin(t * 1.7 * P.sw + P.ph * 6) * 0.25, y, origin.z + P.z + Math.cos(t * 1.3 * P.sw + P.ph * 5) * 0.25);
        this.e.set(t * P.w.x * 0.25 + P.ph * 6, t * P.w.y * 0.25, Math.sin(t * 2 * P.sw) * 0.8);
      } else {
        const ti = t - P.d;
        if (ti < 0) vis = false;
        const tt = Math.max(0, ti);
        const drag = 1 - Math.exp(-tt * 1.3);
        this.v.set(origin.x + P.v.x * drag / 1.3, origin.y + P.v.y * tt - 0.5 * g * tt * tt, origin.z + P.v.z * drag / 1.3);
        const land = this.v.y <= floor;
        if (land) this.v.y = floor + 0.01;
        const spin = land ? 0 : 1;
        this.e.set(P.w.x * tt * spin + (land ? Math.PI / 2 : 0), P.w.y * tt, P.w.z * tt * spin);
        // after landing they stop flipping and lie flat
      }
      this.q.setFromEuler(this.e); this.s.setScalar(vis ? 1 : 0);
      this.m4.compose(this.v, this.q, this.s); this.mesh.setMatrixAt(i, this.m4);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/* Cue points: fire sfx when progress crosses p going forward. */
export function crossed(prev, cur, at) { return prev < at && cur >= at; }
