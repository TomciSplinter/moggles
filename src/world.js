import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeSky, canvasTex, blob, softDot } from './fx.js';
import { Don } from './character.js';

const lam = (o) => new THREE.MeshLambertMaterial(o);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function rep(tex, rx, ry) { const t = tex.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true; return t; }
function rng(seed) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
function box(w, h, d, mat, x, y, z, parent) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; }
function plane(w, h, mat, parent) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); parent.add(m); return m; }
function proxy(parent, w, h, d, pos, kind, extra = {}) {
  const p = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ visible: false }));
  p.position.copy(pos); p.userData = { kind, ...extra }; parent.add(p); return p;
}

export function buildWorld(A) {
  const T = A.tex;
  for (const k of Object.keys(T)) { T[k].colorSpace = THREE.SRGBColorSpace; T[k].anisotropy = 4; }
  const blobT = A.blobTex;
  const DOT = softDot();

  function don(parent, opts, pos, ry = 0, scale = 1.0) {
    const d = new Don(A.don, { scale, ...opts });
    d.root.position.copy(pos); d.root.rotation.y = ry; parent.add(d.root);
    return d;
  }
  function shadow(parent, x, z, w = 1.2, d = 1.0, y = 0.012) { const b = blob(blobT, w, d); b.position.set(x, y, z); parent.add(b); return b; }
  const hasSit = !!A.don.clips.sit;
  const SIT = hasSit ? 'sit' : 'idle';

  function palms(scene, spots, seed = 7) {
    const trunkGeos = [], frondGeos = [];
    const barkT = canvasTex(64, 256, (g) => {
      g.fillStyle = '#8a6a48'; g.fillRect(0, 0, 64, 256);
      for (let y = 0; y < 256; y += 16) { g.fillStyle = '#5f4630'; g.fillRect(0, y, 64, 5); g.fillStyle = '#a88a62'; g.fillRect(0, y + 6, 64, 2); }
    }, { repeat: true });
    barkT.repeat.set(1, 4);
    const frondBase = new THREE.PlaneGeometry(1.7, 4.4, 1, 6); frondBase.translate(0, 2.2, 0);
    { const p = frondBase.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, -0.12 * y * y); } }
    const r = rng(seed);
    for (const [x, z] of spots) {
      const hgt = 8.5 + r() * 3.5, lean = (r() - 0.5) * 0.9;
      const curve = new THREE.QuadraticBezierCurve3(V(x, 0, z), V(x + lean * 0.6, hgt * 0.55, z), V(x + lean, hgt, z + (r() - 0.5) * 0.6));
      trunkGeos.push(new THREE.TubeGeometry(curve, 8, 0.21, 6, false));
      const top = curve.getPoint(1);
      for (let i = 0; i < 9; i++) {
        const f = frondBase.clone(); f.rotateX(-(0.35 + r() * 0.5)); f.rotateY((i / 9) * Math.PI * 2 + r() * 0.4); f.translate(top.x, top.y - 0.1, top.z); frondGeos.push(f);
      }
    }
    scene.add(new THREE.Mesh(mergeGeometries(trunkGeos), lam({ map: barkT })));
    scene.add(new THREE.Mesh(mergeGeometries(frondGeos), lam({ map: T.palm, alphaTest: 0.45, side: THREE.DoubleSide })));
  }

  /* =========================================================
     CH 01 · THE BLOCK — sunny street, the crew in the lowrider
     ========================================================= */
  function street() {
    const s = new THREE.Scene(); const FOG = 0xc4dcf6;
    s.background = new THREE.Color(FOG); s.fog = new THREE.Fog(FOG, 45, 160);
    const sky = makeSky(T.sky_day, FOG, { repeat: 2, bright: 1.0 }); s.add(sky);
    s.add(new THREE.HemisphereLight(0xe4f0ff, 0xb8a090, 1.6));
    const sun = new THREE.DirectionalLight(0xfff1da, 2.9); sun.position.set(-25, 50, 35); s.add(sun);
    const road = plane(300, 10, lam({ map: rep(T.asphalt, 300 / 7, 10 / 7) }), s); road.rotation.x = -Math.PI / 2;
    const marks = canvasTex(256, 320, (g) => { g.clearRect(0, 0, 256, 320); g.fillStyle = '#f2c230'; g.fillRect(0, 153, 256, 4); g.fillRect(0, 163, 256, 4); g.fillStyle = '#ececec'; g.fillRect(0, 78, 120, 4); g.fillRect(0, 238, 120, 4); });
    marks.wrapS = THREE.RepeatWrapping; marks.repeat.set(300 / 8, 1);
    const mk = plane(300, 10, new THREE.MeshLambertMaterial({ map: marks, transparent: true, depthWrite: false }), s); mk.rotation.x = -Math.PI / 2; mk.position.y = 0.012;
    for (const z of [-7, 7]) {
      const mats = [lam({ color: 0xa4a4ae }), lam({ color: 0xa4a4ae }), lam({ map: rep(T.sidewalk, 300 / 2.4, 4 / 2.4) }), lam({ color: 0x777777 }), lam({ color: 0xbababf }), lam({ color: 0xbababf })];
      box(300, 0.18, 4, mats, 0, 0.09, z, s);
    }
    const under = plane(700, 700, lam({ color: 0x9a8c84 }), s); under.rotation.x = -Math.PI / 2; under.position.y = -0.02;
    const roofMat = lam({ color: 0xb7a3ad }), ledgeMat = lam({ color: 0xf6ece0 });
    function facade(x0, x1, h, tex, tint, z, dir) {
      const w = x1 - x0;
      const f = plane(w, h, lam({ map: tex, color: tint }), s); f.position.set((x0 + x1) / 2, h / 2, z); if (dir < 0) f.rotation.y = Math.PI;
      const depth = 16, zc = z - dir * depth / 2;
      const roof = plane(w, depth, roofMat, s); roof.rotation.x = -Math.PI / 2; roof.position.set((x0 + x1) / 2, h, zc);
      box(w + 0.3, 0.45, 0.5, ledgeMat, (x0 + x1) / 2, h + 0.22, z + dir * 0.05, s);
      const st = lam({ map: rep(T.stucco, depth / 4, h / 4), color: tint });
      for (const [x, ry] of [[x0, -Math.PI / 2], [x1, Math.PI / 2]]) { const p = plane(depth, h, st, s); p.position.set(x, h / 2, zc); p.rotation.y = ry; }
    }
    const N = [[-80, -62, 'facade_pink', 0xd8c8ff, 13.5], [-62, -48, 'facade_pawn', 0xffe2d4, 10.5], [-48, -30, 'facade_pink', 0xbff3ff, 13.5], [-30, -16, 'facade_pawn', 0xffffff, 10.5], [-16, 2, 'facade_pink', 0xffffff, 13.5], [2, 16, 'facade_pink', 0xd2fff0, 10.5], [16, 34, 'facade_pink', 0xffd2ea, 13.5], [34, 48, 'facade_pawn', 0xe0ffe0, 10.5], [48, 66, 'facade_pink', 0xfff0b8, 13.5], [66, 84, 'facade_pink', 0xd8e4ff, 13.5]];
    for (const [a, b, tx, tint, h] of N) facade(a, b, h, T[tx], tint, -9, 1);
    for (const [a, b, tx, tint, h] of N) facade(a + 6, b + 6, h * 0.9, T[tx], tint, 9, -1);
    const spots = []; for (let x = -75; x <= 80; x += 10) spots.push([x + 2, -7.3]); for (let x = -70; x <= 80; x += 12) spots.push([x, 7.3]);
    palms(s, spots, 11);

    // car + crew
    const car = new THREE.Group(); const body = new THREE.Group(); car.add(body);
    if (A.car) {
      const m = A.car.scene;
      m.traverse((o) => { if (o.isMesh) { const mp = T.car_tex || o.material.map; o.material = lam({ map: mp, emissive: 0xffffff, emissiveMap: mp, emissiveIntensity: 0.1 }); } });
      m.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(m), sz = b.getSize(V(0, 0, 0)), c = b.getCenter(V(0, 0, 0));
      m.position.sub(V(c.x, b.min.y, c.z));
      const holder = new THREE.Group(); holder.add(m);
      if (sz.z > sz.x) holder.rotation.y = Math.PI / 2;
      holder.scale.setScalar(5.4 / Math.max(sz.x, sz.z));
      body.add(holder);
    }
    shadow(car, 0, 0, 6.4, 3.0, 0.02);
    const seatY = 0.5;
    const crew = [
      don(body, { anim: SIT }, V(-0.2, seatY, 0.42), -Math.PI / 2),
      don(body, { anim: SIT }, V(-0.2, seatY, -0.42), -Math.PI / 2),
      don(body, { anim: SIT }, V(1.05, seatY, 0.05), -Math.PI / 2),
    ];
    car.position.set(0, 0, -2.3); s.add(car);
    const hits = [proxy(s, 5.6, 2.2, 2.4, V(0, 1.1, -2.3), 'car')];
    let hop = 0, auto = 4;
    function update(t, dt) {
      for (const d of crew) d.update(dt, t);
      auto -= dt; if (auto < 0) { hop = 1.6; auto = 7 + Math.random() * 4; }
      if (hop > 0) {
        hop = Math.max(0, hop - dt); const k = 1.6 - hop;
        body.position.y = Math.max(0, Math.sin(k * 9) * 0.5 * Math.exp(-k * 1.6));
        body.rotation.z = Math.sin(k * 9 + 0.6) * 0.07 * Math.exp(-k * 1.6);
      } else { body.position.y = 0.015 * Math.sin(t * 2.2); body.rotation.z = 0; }
    }
    return {
      id: 'home', name: 'THE BLOCK', scene: s, sky, dons: crew, hits, update,
      tap: () => { hop = 1.6; auto = 8; return 'hydraulic'; },
      cam: { pos: V(-4.3, 1.25, 2.7), look: V(-1.4, 1.0, -3.2), fov: 50 },
      pcam: { pos: V(-6.6, 2.3, 4.6), look: V(-0.3, -0.1, -2.1), fov: 50 },
      arrival: { pos: V(-3.5, 17, 7.5), look: V(0, 0, -2.3) },
    };
  }

  /* =========================================================
     CH 02 · BEDROOM — passed out, two of him in the doorway
     ========================================================= */
  function bedroom() {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x15121c);
    s.add(new THREE.HemisphereLight(0xd6d0ff, 0x3a2c44, 1.0));
    const win = new THREE.DirectionalLight(0xffd8ee, 1.7); win.position.set(4, 3.2, -1); s.add(win);
    const hall = new THREE.PointLight(0xffc27a, 7, 7, 1.5); hall.position.set(-0.45, 2.0, -3.0); s.add(hall);
    const wallT = canvasTex(512, 512, (g) => {
      g.fillStyle = '#97a3c2'; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 2200; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.04})`; g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2); }
      g.fillStyle = '#7f8bab'; g.fillRect(0, 330, 512, 182);
      g.fillStyle = '#e8e8ef'; g.fillRect(0, 322, 512, 12);
      g.strokeStyle = '#6c7898'; g.lineWidth = 6; for (let x = 16; x < 512; x += 128) g.strokeRect(x, 352, 96, 140);
      g.fillStyle = '#e8e8ef'; g.fillRect(0, 496, 512, 16);
    }, { repeat: true });
    const W = lam({ map: rep(wallT, 2, 1) });
    const X0 = -2.2, X1 = 2.2, Z0 = -2.0, Z1 = 2.6, H = 2.7;
    const fl = plane(X1 - X0, Z1 - Z0, lam({ map: rep(T.wood_floor, 2.5, 2.5) }), s); fl.rotation.x = -Math.PI / 2; fl.position.set(0, 0, (Z0 + Z1) / 2);
    const ce = plane(X1 - X0, Z1 - Z0, lam({ color: 0xd9d9e2 }), s); ce.rotation.x = Math.PI / 2; ce.position.set(0, H, (Z0 + Z1) / 2);
    const dx0 = -1.0, dx1 = -0.05, dh = 2.1;
    const bw = (a, b, y0, y1) => { const p = plane(b - a, y1 - y0, W, s); p.position.set((a + b) / 2, (y0 + y1) / 2, Z0); return p; };
    bw(X0, dx0, 0, H); bw(dx1, X1, 0, H); bw(dx0, dx1, dh, H);
    const trim = lam({ color: 0xf0f0f4 });
    box(0.08, dh, 0.1, trim, dx0 - 0.04, dh / 2, Z0, s); box(0.08, dh, 0.1, trim, dx1 + 0.04, dh / 2, Z0, s); box(dx1 - dx0 + 0.16, 0.08, 0.1, trim, (dx0 + dx1) / 2, dh + 0.04, Z0, s);
    const hinge = new THREE.Group(); hinge.position.set(dx0, 0, Z0); hinge.rotation.y = -1.35; s.add(hinge);
    box(dx1 - dx0 - 0.02, dh - 0.02, 0.045, lam({ color: 0xd4a46a }), (dx1 - dx0) / 2, dh / 2, 0, hinge);
    const hz0 = Z0, hz1 = Z0 - 2.0;
    const hf = plane(2.4, 2.0, lam({ color: 0x8a6a4a }), s); hf.rotation.x = -Math.PI / 2; hf.position.set(-0.5, 0.002, (hz0 + hz1) / 2);
    const hw = plane(2.4, H, lam({ color: 0xd9b27c }), s); hw.position.set(-0.5, H / 2, hz1);
    const hl = plane(2.0, H, lam({ color: 0xd9b27c }), s); hl.rotation.y = Math.PI / 2; hl.position.set(-1.7, H / 2, (hz0 + hz1) / 2);
    const hr = plane(2.0, H, lam({ color: 0xd9b27c }), s); hr.rotation.y = -Math.PI / 2; hr.position.set(0.7, H / 2, (hz0 + hz1) / 2);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.5), new THREE.MeshBasicMaterial({ color: 0xffe2b0 })); lamp.material.color.multiplyScalar(2); lamp.position.set(-0.5, H - 0.02, -3.0); s.add(lamp);
    const lw = plane(Z1 - Z0, H, W, s); lw.rotation.y = Math.PI / 2; lw.position.set(X0, H / 2, (Z0 + Z1) / 2);
    const wz0 = -1.75, wz1 = -0.45, wy0 = 1.0, wy1 = 2.25;
    const rw = (a, b, y0, y1) => { const p = plane(b - a, y1 - y0, W, s); p.rotation.y = -Math.PI / 2; p.position.set(X1, (y0 + y1) / 2, (a + b) / 2); };
    rw(Z0, wz0, 0, H); rw(wz1, Z1, 0, H); rw(wz0, wz1, 0, wy0); rw(wz0, wz1, wy1, H);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(wz1 - wz0, wy1 - wy0), new THREE.MeshBasicMaterial({ color: 0xffeaf2 })); glass.material.color.multiplyScalar(1.9);
    glass.rotation.y = -Math.PI / 2; glass.position.set(X1 + 0.02, (wy0 + wy1) / 2, (wz0 + wz1) / 2); s.add(glass);
    box(0.06, wy1 - wy0, 0.05, trim, X1 - 0.02, (wy0 + wy1) / 2, (wz0 + wz1) / 2, s); box(0.06, 0.05, wz1 - wz0, trim, X1 - 0.02, (wy0 + wy1) / 2, (wz0 + wz1) / 2, s);
    box(0.08, 0.06, wz1 - wz0 + 0.2, trim, X1 - 0.04, wy0 - 0.03, (wz0 + wz1) / 2, s);
    const bx0 = 0.5, bx1 = 2.15, bz0 = -1.95, bz1 = 0.35;
    const frame = lam({ color: 0x5a3a24 });
    box(bx1 - bx0, 0.3, bz1 - bz0, frame, (bx0 + bx1) / 2, 0.15, (bz0 + bz1) / 2, s);
    box(bx1 - bx0, 1.05, 0.08, frame, (bx0 + bx1) / 2, 0.52, bz0 - 0.02, s);
    const sheet = lam({ map: rep(T.sheet, 1.4, 1.8), color: 0xffffff });
    const mat = new THREE.Mesh(new THREE.BoxGeometry(bx1 - bx0 + 0.04, 0.26, bz1 - bz0 + 0.04, 6, 2, 8), sheet);
    { const p = mat.geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.12) p.setY(i, p.getY(i) + Math.sin(p.getX(i) * 7 + p.getZ(i) * 3) * 0.015); mat.geometry.computeVertexNormals(); }
    mat.position.set((bx0 + bx1) / 2, 0.43, (bz0 + bz1) / 2); s.add(mat);
    box(0.75, 0.14, 0.42, lam({ color: 0xf2f0f6 }), (bx0 + bx1) / 2 + 0.25, 0.62, bz0 + 0.3, s);
    // lying on his side across the bed, face toward the camera, head to the right
    const along = V(0.833, 0, -0.552), facing = V(0.552, 0.15, 0.833).normalize();
    const sleeper = don(s, { anim: SIT }, V(1.05, 0.84, -0.95), 0, 1.0);
    sleeper.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(along, facing).normalize(), along, facing));
    if (sleeper.cur) sleeper.cur.timeScale = 0.5;
    const d2 = don(s, { anim: 'idle' }, V(-0.42, 0, -2.3), 0.56);
    const d3 = don(s, { anim: 'idle' }, V(-0.78, 0, -2.95), 0.5);
    shadow(s, -0.42, -2.3); shadow(s, -0.78, -2.95);
    const zT = canvasTex(128, 128, (g) => { g.fillStyle = '#fff'; g.font = '400 110px Anton, Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Z', 64, 70); });
    const zs = [];
    for (let i = 0; i < 6; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: zT, transparent: true, opacity: 0, depthWrite: false })); s.add(sp); zs.push({ sp, t: i / 6 }); }
    let zBoost = 0;
    const hits = [proxy(s, 1.5, 0.9, 1.2, V(1.5, 0.95, -1.25), 'zzz'), proxy(s, 0.9, 1.6, 0.8, V(-0.42, 0.8, -2.3), 'don', { d: d2 }), proxy(s, 0.9, 1.6, 0.8, V(-0.78, 0.8, -2.95), 'don', { d: d3 })];
    const head = V(1.9, 1.35, -1.5);
    function update(t, dt) {
      for (const d of [sleeper, d2, d3]) d.update(dt, t);
      zBoost = Math.max(0, zBoost - dt);
      const rate = zBoost > 0 ? 1.3 : 0.28;
      zs.forEach((z, i) => {
        z.t += dt * rate; if (z.t > 1) z.t -= 1;
        const u = z.t;
        z.sp.position.set(head.x + Math.sin(u * 5 + i) * 0.12, head.y + u * 0.9, head.z - u * 0.25);
        z.sp.scale.setScalar(0.08 + u * 0.16);
        z.sp.material.opacity = Math.sin(u * Math.PI) * (zBoost > 0 ? 1 : 0.75);
      });
    }
    return {
      id: 'lore', name: 'BEDROOM', scene: s, dons: [sleeper, d2, d3], hits, update,
      tap: (h) => { if (h.userData.kind === 'zzz') { zBoost = 2.5; return 'snore'; } h.userData.d.play('dance', { once: true }); return 'pop'; },
      cam: { pos: V(1.9, 1.05, 1.5), look: V(-0.4, 0.85, -2.2), fov: 56 },
      pcam: { pos: V(1.7, 1.2, 1.9), look: V(-0.1, 0.45, -1.6), fov: 56 },
    };
  }

  /* =========================================================
     CH 03 · THE BACKROOMS — peeking from behind a pillar
     ========================================================= */
  function backrooms() {
    const s = new THREE.Scene(); const FOG = 0xb09a4c;
    s.background = new THREE.Color(FOG); s.fog = new THREE.FogExp2(FOG, 0.042);
    s.add(new THREE.HemisphereLight(0xfff4c0, 0x6d5a22, 1.45));
    const near = new THREE.PointLight(0xfff0c0, 3.5, 7, 1.5); near.position.set(0.6, 2.6, 0.6); s.add(near);
    const H = 3.0;
    const carpet = plane(48, 48, lam({ map: rep(T.carpet, 16, 16), color: 0xd8c08a }), s); carpet.rotation.x = -Math.PI / 2; carpet.position.z = -10;
    const ceilT = canvasTex(128, 128, (g) => { g.fillStyle = '#d8cf9c'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#9e9468'; g.lineWidth = 5; g.strokeRect(0, 0, 128, 128); }, { repeat: true });
    const ceil = plane(48, 48, lam({ map: rep(ceilT, 40, 40) }), s); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, -10);
    const panelM = new THREE.MeshBasicMaterial({ color: 0xfff6d0 }); panelM.color.multiplyScalar(1.7);
    const panels = new THREE.InstancedMesh(new THREE.BoxGeometry(1.15, 0.04, 0.58), panelM, 400);
    const m4 = new THREE.Matrix4(); let n = 0;
    for (let x = -22.8; x <= 22.8; x += 2.4) for (let z = 3.6; z >= -32; z -= 2.4) { if (n >= 400) break; m4.makeTranslation(x, H - 0.02, z); panels.setMatrixAt(n++, m4); }
    panels.count = n; s.add(panels);
    const wallM = lam({ map: rep(T.wall_yellow, 1, 1.25), color: 0xfff0b8 });
    const pillars = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, H, 1.0), wallM, 64); n = 0;
    for (let x = -14.4; x <= 14.4; x += 4.8) for (let z = -5.2; z >= -28; z -= 5.2) { if (Math.abs(x - 2.4) < 1 && z > -7) continue; m4.makeTranslation(x, H / 2, z); pillars.setMatrixAt(n++, m4); }
    pillars.count = n; s.add(pillars);
    const back = plane(48, H, lam({ map: rep(T.wall_yellow, 16, 1.25), color: 0xfff0b8 }), s); back.position.set(0, H / 2, -30);
    const winM = new THREE.MeshBasicMaterial({ color: 0xfff3c4 }); winM.color.multiplyScalar(1.8);
    for (let x = -15; x <= 15; x += 5) { if (Math.abs(x - 5) < 1) continue; const w = plane(1.6, 1.5, winM, s); w.position.set(x, 1.55, -29.97); }
    const door = plane(1.5, 2.3, new THREE.MeshBasicMaterial({ color: 0x1b2230 }), s); door.position.set(5, 1.15, -29.96);
    box(2.4, H, 1.1, wallM, 3.6, H / 2, -1.05, s);
    box(2.42, 0.12, 1.14, lam({ color: 0xc8b070 }), 3.6, 0.06, -1.05, s);
    const peeker = don(s, { anim: 'idle' }, V(2.45, 0, -2.3), -0.55, 1.05);
    const far = don(s, { anim: 'idle' }, V(5, 0, -29.4), 0, 1.0);
    shadow(s, 2.45, -2.3);
    const hits = [proxy(s, 1.0, 1.8, 1.0, V(2.4, 0.9, -2.0), 'peek')];
    let hide = 0;
    function update(t, dt) {
      peeker.update(dt, t); far.update(dt, t);
      if (hide > 0) hide = Math.max(0, hide - dt);
      const k = hide > 1.4 ? (1.8 - hide) / 0.4 : hide > 0.4 ? 1 : hide / 0.4;
      peeker.root.position.x = 2.45 + Math.min(1, k) * 0.9;
    }
    return {
      id: 'memes', name: 'THE BACKROOMS', scene: s, dons: [peeker, far], hits, update,
      tap: () => { if (hide === 0) hide = 1.8; return 'pop'; },
      cam: { pos: V(0.35, 1.5, 1.7), look: V(1.6, 1.3, -4.5), fov: 56 },
      pcam: { pos: V(0.9, 1.45, 1.0), look: V(2.1, 0.45, -3.2), fov: 56 },
    };
  }

  /* =========================================================
     CH 04 · THE TRENCH — the crew reading maps under a blue sky
     ========================================================= */
  function trench() {
    const s = new THREE.Scene(); const FOG = 0xcfe0f4;
    s.background = new THREE.Color(FOG); s.fog = new THREE.Fog(FOG, 22, 95);
    const sky = makeSky(T.sky_day, FOG, { repeat: 2, bright: 1.0 }); s.add(sky);
    s.add(new THREE.HemisphereLight(0xe6f0ff, 0x6a553a, 1.55));
    const sun = new THREE.DirectionalLight(0xfff2da, 2.6); sun.position.set(10, 32, 12); s.add(sun);
    const W = 1.35, D = 2.05, zA = 8, zB = -40, L = zA - zB;
    const fl = plane(W * 2, L, lam({ map: rep(T.mud, 1.4, L / 2) }), s); fl.rotation.x = -Math.PI / 2; fl.position.z = (zA + zB) / 2;
    const planks = lam({ map: rep(T.planks, L / 2.2, 1) });
    for (const sgn of [-1, 1]) { const w = plane(L, D, planks, s); w.rotation.y = -sgn * Math.PI / 2; w.position.set(sgn * W, D / 2, (zA + zB) / 2); }
    const top = lam({ map: rep(T.mud, 20, 30), color: 0xb7a27a });
    for (const sgn of [-1, 1]) { const p = plane(60, L, top, s); p.rotation.x = -Math.PI / 2; p.position.set(sgn * (W + 30), D, (zA + zB) / 2); }
    const postM = lam({ color: 0x4a3524 });
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, D, 0.12), postM, 80); let n = 0; const m4 = new THREE.Matrix4();
    for (let z = zA; z > zB; z -= 1.8) for (const sgn of [-1, 1]) { if (n >= 80) break; m4.makeTranslation(sgn * (W - 0.06), D / 2, z); posts.setMatrixAt(n++, m4); }
    posts.count = n; s.add(posts);
    const bagM = lam({ map: rep(T.burlap, 1, 1), color: 0xe8dcc0 });
    const bagG = new THREE.SphereGeometry(0.5, 10, 6); bagG.scale(0.62, 0.24, 0.36);
    const bags = new THREE.InstancedMesh(bagG, bagM, 600); n = 0;
    const r = rng(5), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = V(1, 1, 1);
    for (const sgn of [-1, 1]) for (let row = 0; row < 3; row++) for (let z = zA; z > zB; z -= 0.6) {
      if (n >= 600) break;
      e.set((r() - 0.5) * 0.15, Math.PI / 2 + (r() - 0.5) * 0.3, (r() - 0.5) * 0.15); q.setFromEuler(e);
      m4.compose(V(sgn * (W + 0.25 + row * 0.08), D + 0.1 + row * 0.2, z + (row % 2) * 0.3), q, sc); bags.setMatrixAt(n++, m4);
    }
    bags.count = n; s.add(bags);
    const slat = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.05, 0.11), lam({ color: 0x8a6a46 }), 200); n = 0;
    for (let z = zA; z > zB && n < 200; z -= 0.26) { m4.makeTranslation(0, 0.06, z); slat.setMatrixAt(n++, m4); }
    slat.count = n; s.add(slat);
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(0.9, 20), new THREE.MeshPhongMaterial({ color: 0x3a5a8a, shininess: 90, specular: 0xffffff })); puddle.rotation.x = -Math.PI / 2; puddle.scale.set(1, 1.8, 1); puddle.position.set(-0.4, 0.09, -4.6); s.add(puddle);
    const wireM = lam({ color: 0x55504a });
    for (let z = 4; z > -30; z -= 2.6) {
      box(0.08, 1.4, 0.08, postM, 3.2, D + 0.7, z, s);
      const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40; pts.push(V(3.2 + Math.cos(u * Math.PI * 8) * 0.18, D + 0.55 + Math.sin(u * Math.PI * 8) * 0.18 - Math.sin(u * Math.PI) * 0.15, z - u * 2.6)); }
      s.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.012, 4, false), wireM));
    }
    for (const [x, z, ry] of [[2.6, 1.2, 0.5], [-3.1, -6, -0.3]]) {
      const g = new THREE.Group(); g.position.set(x, D + 0.6, z); g.rotation.y = ry; s.add(g);
      box(0.1, 1.6, 0.1, postM, 0, 0, 0, g).rotation.z = 0.8; box(0.1, 1.6, 0.1, postM, 0, 0, 0, g).rotation.z = -0.8;
    }
    const crateM = lam({ map: rep(T.planks, 1, 0.5), color: 0xcaa878 });
    for (const [x, z] of [[-0.95, -1.1], [-0.95, -3.5], [0.95, -2.7], [0.0, -8.5]]) box(0.62, 0.42, 0.44, crateM, x, 0.21, z, s);
    box(0.7, 0.32, 0.4, lam({ color: 0x6a6a52 }), 0.15, 0.2, -5.6, s);
    const cy = 0.42;
    const crew = [
      don(s, { anim: SIT, helmet: true, map: T.map }, V(-0.95, cy, -1.1), Math.PI / 2),
      don(s, { anim: SIT, helmet: true, map: T.map }, V(-0.95, cy, -3.5), Math.PI / 2),
      don(s, { anim: SIT, helmet: true, map: T.map }, V(0.95, cy, -2.7), -Math.PI / 2),
      don(s, { anim: 'idle', helmet: true }, V(0.25, 0, -7.0), 0.1),
      don(s, { anim: 'idle', helmet: true }, V(1.0, 0, 1.15), -0.75, 1.05),
    ];
    for (const [x, z] of [[0.25, -7.0], [1.0, 1.15]]) shadow(s, x, z);
    const hits = crew.map((d) => proxy(s, 0.9, 1.4, 0.9, V(d.root.position.x, 0.7, d.root.position.z), 'don', { d }));
    function update(t, dt) { for (const d of crew) d.update(dt, t); }
    return {
      id: 'plan', name: 'THE TRENCH', scene: s, sky, dons: crew, hits, update,
      tap: (h) => { const d = h.userData.d; d.play(A.don.clips.dance ? 'dance' : 'wave', { once: true, then: d.curName === 'sit' ? 'sit' : 'idle' }); return 'whistle'; },
      cam: { pos: V(-0.75, 1.05, 3.6), look: V(0.55, 0.95, -5.0), fov: 54 },
      pcam: { pos: V(0.35, 1.45, 4.4), look: V(-0.15, 0.25, -4.2), fov: 54 },
    };
  }

  /* =========================================================
     CH 05 · 3 AM — chart check, face lit green
     ========================================================= */
  function lateNight() {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x070a18);
    s.add(new THREE.HemisphereLight(0x2c3a7a, 0x0a0a14, 0.7));
    const moon = new THREE.DirectionalLight(0x5868b8, 0.5); moon.position.set(-3, 4, 2); s.add(moon);
    const green = new THREE.PointLight(0x3dff7a, 3.4, 3, 1.4); green.position.set(0.5, 1.12, 0.05); s.add(green);
    const wall = lam({ color: 0x1e2852 });
    const bw = plane(8, 4, wall, s); bw.position.set(0, 2, -1.6);
    const lw = plane(6, 4, wall, s); lw.rotation.y = Math.PI / 2; lw.position.set(-1.9, 2, 1);
    const curtT = canvasTex(256, 64, (g) => { const gr = g.createLinearGradient(0, 0, 256, 0); for (let i = 0; i <= 8; i++) gr.addColorStop(i / 8, i % 2 ? '#22306a' : '#141c44'); g.fillStyle = gr; g.fillRect(0, 0, 256, 64); }, { repeat: true });
    const curt = plane(2.4, 3.2, lam({ map: rep(curtT, 2, 1) }), s); curt.position.set(-0.6, 1.6, -1.55);
    const floor = plane(8, 8, lam({ color: 0x15182c }), s); floor.rotation.x = -Math.PI / 2;
    const deskM = lam({ color: 0x3a2a22 });
    box(1.2, 0.05, 1.2, deskM, 0.85, 0.74, 0, s);
    for (const [x, z] of [[0.3, -0.55], [1.4, -0.55], [0.3, 0.55], [1.4, 0.55]]) box(0.05, 0.74, 0.05, deskM, x, 0.37, z, s);
    const lap = new THREE.Group(); lap.position.set(0.72, 0.765, 0.0); lap.rotation.y = -Math.PI / 2; s.add(lap);
    const shell = lam({ color: 0x8c8f99 });
    box(0.38, 0.02, 0.27, shell, 0, 0.01, 0, lap);
    const scr = new THREE.Group(); scr.position.set(0, 0.02, -0.135); scr.rotation.x = -0.28; lap.add(scr);
    box(0.38, 0.26, 0.012, shell, 0, 0.13, -0.006, scr);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 340; const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace;
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.235), new THREE.MeshBasicMaterial({ map: ct })); sm.material.color.setScalar(1.35); sm.position.set(0, 0.13, 0.001); scr.add(sm);
    let pump = 0, lastDraw = -1;
    const candles = []; { let v = 0.55; const rr = rng(9); for (let i = 0; i < 26; i++) { const o = v; v = Math.max(0.15, Math.min(0.9, v + (rr() - 0.42) * 0.12)); candles.push([o, v]); } }
    const ticker = A.ticker || '$MOGGLES';
    function drawChart(t) {
      const g = cv.getContext('2d');
      g.fillStyle = '#04110a'; g.fillRect(0, 0, 512, 340);
      g.strokeStyle = 'rgba(80,255,140,0.12)'; g.lineWidth = 1; for (let y = 60; y < 340; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); }
      g.fillStyle = '#7dff9a'; g.font = '400 40px VT323, monospace'; g.fillText(ticker, 16, 40);
      g.fillStyle = pump > 0 ? '#ffffff' : '#3dff7a'; g.textAlign = 'right'; g.fillText(pump > 0 ? '+1,000,000%' : '+' + (420 + (Math.floor(t * 7) % 80)) + '%', 496, 40); g.textAlign = 'left';
      const n2 = candles.length, w = 480 / n2;
      candles.forEach(([o, c], i) => {
        let cc = c; if (pump > 0 && i > n2 - 6) cc = Math.min(0.97, c + (i - (n2 - 6)) * 0.08 * Math.min(1, (2.2 - pump) * 2));
        const up = cc >= o, x = 16 + i * w, y0 = 330 - o * 260, y1 = 330 - cc * 260;
        g.fillStyle = up ? '#3dff7a' : '#ff4d6d'; g.fillRect(x + 2, Math.min(y0, y1), w - 5, Math.max(3, Math.abs(y1 - y0)));
        g.fillRect(x + w / 2 - 1, Math.min(y0, y1) - 8, 2, Math.abs(y1 - y0) + 16);
      });
      ct.needsUpdate = true;
    }
    drawChart(0);
    const mug = new THREE.Group(); mug.position.set(0.38, 0.765, 0.42); s.add(mug);
    const mugM = lam({ color: 0xf2f2f6 });
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.11, 16), mugM); cyl.position.y = 0.055; mug.add(cyl);
    const hdl = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.009, 6, 12), mugM); hdl.position.set(0.05, 0.06, 0); mug.add(hdl);
    const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.042, 16), lam({ color: 0x2a160a })); coffee.rotation.x = -Math.PI / 2; coffee.position.y = 0.1; mug.add(coffee);
    const steam = [];
    for (let i = 0; i < 6; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: DOT, color: 0xbfc8ff, transparent: true, opacity: 0, depthWrite: false })); s.add(sp); steam.push({ sp, t: i / 6 }); }
    const chairM = lam({ color: 0x23232c });
    box(0.5, 0.06, 0.5, chairM, -0.05, 0.45, 0, s); box(0.06, 0.6, 0.5, chairM, -0.31, 0.78, 0, s);
    const d = don(s, { anim: SIT }, V(-0.02, 0.45, 0.0), Math.PI / 2);
    const hits = [proxy(s, 1.0, 1.4, 1.0, V(0.1, 1.0, 0), 'pump'), proxy(s, 0.4, 0.3, 0.4, V(0.72, 0.9, 0), 'pump')];
    function update(t, dt) {
      d.update(dt, t);
      pump = Math.max(0, pump - dt);
      green.intensity = 3.4 + Math.sin(t * 9) * 0.25 + (pump > 0 ? 2.5 : 0);
      if (Math.floor(t * 6) !== lastDraw) { lastDraw = Math.floor(t * 6); drawChart(t); }
      steam.forEach((st, i) => {
        st.t += dt * 0.35; if (st.t > 1) st.t -= 1; const u = st.t;
        st.sp.position.set(0.38 + Math.sin(u * 6 + i) * 0.02, 0.88 + u * 0.32, 0.42); st.sp.scale.setScalar(0.03 + u * 0.08); st.sp.material.opacity = Math.sin(u * Math.PI) * 0.3;
      });
    }
    return {
      id: 'chart', name: '3 AM', scene: s, dons: [d], hits, update,
      tap: () => { pump = 2.2; return 'cash'; },
      cam: { pos: V(1.15, 1.28, 1.15), look: V(-0.1, 1.08, -0.15), fov: 46 },
      pcam: { pos: V(-0.35, 1.45, 1.75), look: V(0.25, 0.7, -0.05), fov: 50 },
    };
  }

  const stations = [street(), bedroom(), backrooms(), trench(), lateNight()];
  return { stations };
}
